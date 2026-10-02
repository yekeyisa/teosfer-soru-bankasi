BEGIN;

CREATE OR REPLACE FUNCTION public.catalog_snapshot(
  p_scope TEXT,
  p_exam_type TEXT,
  p_subject_slug TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID;
  v_scope TEXT;
  v_exam_type TEXT;

  v_is_admin BOOLEAN := FALSE;

  v_subject_id UUID;
  v_subject_name TEXT;
  v_subject_slug TEXT;

  v_subject JSONB := NULL;
  v_subjects JSONB := '[]'::JSONB;
  v_categories JSONB := '[]'::JSONB;
  v_tests JSONB := '[]'::JSONB;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.';
  END IF;

  v_scope :=
    LOWER(
      BTRIM(
        COALESCE(
          p_scope,
          ''
        )
      )
    );

  IF v_scope NOT IN (
    'branch_test',
    'branch_exam',
    'general_exam'
  ) THEN
    RAISE EXCEPTION 'Geçersiz katalog kapsamı.';
  END IF;

  v_exam_type :=
    LOWER(
      BTRIM(
        COALESCE(
          p_exam_type,
          ''
        )
      )
    );

  IF v_exam_type NOT IN (
    'dkab',
    'dhbt',
    'mbsts'
  ) THEN
    RAISE EXCEPTION 'Geçersiz sınav türü.';
  END IF;

  SELECT
    LOWER(
      BTRIM(
        COALESCE(
          p.role::TEXT,
          ''
        )
      )
    ) = 'admin'
  INTO v_is_admin
  FROM public.profiles p
  WHERE p.id = v_user_id;

  IF NOT COALESCE(
    v_is_admin,
    FALSE
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = v_user_id
      AND LOWER(
        BTRIM(
          COALESCE(
            p.exam_type,
            ''
          )
        )
      ) = v_exam_type
  )
  THEN
    RAISE EXCEPTION
      'Seçili sınav türü kullanıcı profiliyle eşleşmiyor.';
  END IF;

  /*
   * Branş alt route'larında subject slug verilir.
   * Branş ana katalog ekranında NULL bırakılabilir.
   */
  IF v_scope IN (
    'branch_test',
    'branch_exam'
  )
  AND NULLIF(
    BTRIM(
      COALESCE(
        p_subject_slug,
        ''
      )
    ),
    ''
  ) IS NOT NULL
  THEN
    SELECT
      s.id,
      s.name,
      s.slug
    INTO
      v_subject_id,
      v_subject_name,
      v_subject_slug
    FROM public.subjects s
    WHERE s.slug =
      BTRIM(p_subject_slug)
      AND s.is_active = TRUE
    LIMIT 1;

    IF v_subject_id IS NULL THEN
      RAISE EXCEPTION 'Branş bulunamadı.';
    END IF;

    v_subject :=
      JSONB_BUILD_OBJECT(
        'id', v_subject_id,
        'name', v_subject_name,
        'slug', v_subject_slug
      );
  END IF;

  /*
   * Kategoriler.
   */
  SELECT COALESCE(
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'id', c.id,
        'name', c.name,
        'slug', c.slug,
        'scope', c.scope,
        'exam_type', c.exam_type,
        'subject_id', c.subject_id,
        'parent_category_id',
          c.parent_category_id,
        'is_active', c.is_active,
        'sort_order', c.sort_order,
        'selection_mode',
          c.selection_mode,
        'difficulty', c.difficulty,
        'required_tags',
          c.required_tags,
        'easy_percentage',
          c.easy_percentage,
        'medium_percentage',
          c.medium_percentage,
        'hard_percentage',
          c.hard_percentage
      )
      ORDER BY
        c.sort_order ASC,
        c.name ASC
    ),
    '[]'::JSONB
  )
  INTO v_categories
  FROM public.test_categories c
  WHERE c.scope = v_scope
    AND c.is_active = TRUE
    AND (
      c.exam_type IS NULL
      OR LOWER(
        BTRIM(
          c.exam_type
        )
      ) = v_exam_type
    )
    AND (
      v_scope <> 'branch_test'
      OR (
        v_subject_id IS NOT NULL
        AND c.subject_id =
          v_subject_id
      )
    );

  /*
   * Testler.
   *
   * branch_test / branch_exam:
   * mevcut shared_branch_test_ids eligibility
   * şartları subject-scope uygulanır.
   *
   * general_exam:
   * mevcut frontend davranışı korunarak
   * aktif blueprint testleri alınır.
   */
  SELECT COALESCE(
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'id', t.id,
        'test_no', t.test_no,
        'title', t.title,
        'is_active', t.is_active,
        'is_free', t.is_free,
        'credit_cost', t.credit_cost,
        'test_type', t.test_type,
        'exam_type', t.exam_type,
        'subject_id', t.subject_id,
        'category_id', t.category_id,

        'is_unlocked',
          (
            u.exam_test_id
            IS NOT NULL
          ),

        'is_completed',
          CASE
            WHEN v_scope =
              'branch_exam'
            THEN EXISTS (
              SELECT 1
              FROM public.test_sessions ts
              WHERE ts.user_id =
                v_user_id
                AND ts.exam_test_id =
                  t.id
                AND ts.session_type =
                  'branch_exam'
                AND ts.status =
                  'completed'
            )

            WHEN v_scope =
              'general_exam'
            THEN EXISTS (
              SELECT 1
              FROM public.test_sessions ts
              WHERE ts.user_id =
                v_user_id
                AND ts.exam_test_id =
                  t.id
                AND ts.session_type =
                  'exam'
                AND ts.status =
                  'completed'
            )

            ELSE FALSE
          END
      )
      ORDER BY
        c.sort_order ASC,
        t.test_no ASC
    ),
    '[]'::JSONB
  )
  INTO v_tests
  FROM public.exam_tests t

  JOIN public.test_categories c
    ON c.id = t.category_id

  LEFT JOIN
    public.current_catalog_test_unlocks u
    ON u.exam_test_id = t.id
   AND u.user_id = v_user_id

  WHERE
    c.scope = v_scope
    AND c.is_active = TRUE

    AND (
      c.exam_type IS NULL
      OR LOWER(
        BTRIM(
          c.exam_type
        )
      ) = v_exam_type
    )

    AND (
      (
        v_scope IN (
          'branch_test',
          'branch_exam'
        )

        AND t.test_type =
          'branch'

        AND t.is_active = TRUE

        AND (
          v_subject_id IS NULL
          OR t.subject_id =
            v_subject_id
        )

        AND EXISTS (
          SELECT 1
          FROM public.exam_test_questions link
          WHERE link.exam_test_id =
            t.id
        )

        AND NOT EXISTS (
          SELECT 1
          FROM public.exam_test_questions link

          LEFT JOIN public.questions q
            ON q.id =
              link.question_id

          WHERE link.exam_test_id =
            t.id

            AND (
              q.id IS NULL

              OR q.is_active
                IS NOT TRUE

              OR NOT EXISTS (
                SELECT 1
                FROM public.question_exam_eligibility eligibility
                WHERE eligibility.question_id =
                  link.question_id
                  AND LOWER(
                    BTRIM(
                      eligibility.exam_type
                    )
                  ) = v_exam_type
              )
            )
        )
      )

      OR

      (
        v_scope =
          'general_exam'

        AND t.test_type =
          'blueprint'

        AND t.is_active = TRUE

        AND LOWER(
          BTRIM(
            COALESCE(
              t.exam_type,
              ''
            )
          )
        ) = v_exam_type
      )
    );

  /*
   * Branş ana katalog ekranı için,
   * yukarıdaki uygun testlerden subject listesi.
   *
   * JSON test sonucundan türetildiği için
   * eligibility sorgusu ikinci kez çalıştırılmaz.
   */
  IF v_scope IN (
    'branch_test',
    'branch_exam'
  )
  THEN
    SELECT COALESCE(
      JSONB_AGG(
        JSONB_BUILD_OBJECT(
          'id', s.id,
          'name', s.name,
          'slug', s.slug
        )
        ORDER BY s.name ASC
      ),
      '[]'::JSONB
    )
    INTO v_subjects
    FROM public.subjects s
    WHERE s.is_active = TRUE
      AND s.id IN (
        SELECT DISTINCT
          (
            item ->> 'subject_id'
          )::UUID
        FROM JSONB_ARRAY_ELEMENTS(
          v_tests
        ) item
        WHERE item ->> 'subject_id'
          IS NOT NULL
      );
  END IF;

  RETURN JSONB_BUILD_OBJECT(
    'scope',
      v_scope,

    'exam_type',
      v_exam_type,

    'subject',
      v_subject,

    'subjects',
      v_subjects,

    'categories',
      v_categories,

    'tests',
      v_tests
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.catalog_snapshot(
  TEXT,
  TEXT,
  TEXT
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.catalog_snapshot(
  TEXT,
  TEXT,
  TEXT
)
TO authenticated, service_role;

COMMIT;
