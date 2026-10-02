BEGIN;

CREATE OR REPLACE FUNCTION public.branch_test_catalog_snapshot(
  p_subject_slug TEXT,
  p_exam_type TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID;
  v_exam_type TEXT;
  v_subject public.subjects%ROWTYPE;
  v_is_admin BOOLEAN := FALSE;

  v_categories JSONB;
  v_tests JSONB;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.';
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

  IF NOT COALESCE(v_is_admin, FALSE)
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

  SELECT s.*
  INTO v_subject
  FROM public.subjects s
  WHERE s.slug = BTRIM(p_subject_slug)
    AND s.is_active = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Branş bulunamadı.';
  END IF;

  SELECT COALESCE(
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'id', c.id,
        'name', c.name,
        'slug', c.slug,
        'scope', c.scope,
        'exam_type', c.exam_type,
        'subject_id', c.subject_id,
        'parent_category_id', c.parent_category_id,
        'is_active', c.is_active,
        'sort_order', c.sort_order,
        'selection_mode', c.selection_mode,
        'difficulty', c.difficulty,
        'required_tags', c.required_tags,
        'easy_percentage', c.easy_percentage,
        'medium_percentage', c.medium_percentage,
        'hard_percentage', c.hard_percentage
      )
      ORDER BY
        c.sort_order ASC,
        c.name ASC
    ),
    '[]'::JSONB
  )
  INTO v_categories
  FROM public.test_categories c
  WHERE c.scope = 'branch_test'
    AND c.subject_id = v_subject.id
    AND c.is_active = TRUE;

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
          (u.exam_test_id IS NOT NULL)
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
  LEFT JOIN public.current_catalog_test_unlocks u
    ON u.exam_test_id = t.id
   AND u.user_id = v_user_id
  WHERE t.test_type = 'branch'
    AND t.is_active = TRUE
    AND t.subject_id = v_subject.id
    AND c.scope = 'branch_test'
    AND c.subject_id = v_subject.id
    AND c.is_active = TRUE
    AND (
      c.exam_type IS NULL
      OR LOWER(
        BTRIM(
          c.exam_type
        )
      ) = v_exam_type
    )
    AND EXISTS (
      SELECT 1
      FROM public.exam_test_questions link
      WHERE link.exam_test_id = t.id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.exam_test_questions link
      LEFT JOIN public.questions q
        ON q.id = link.question_id
      WHERE link.exam_test_id = t.id
        AND (
          q.id IS NULL
          OR q.is_active IS NOT TRUE
          OR NOT EXISTS (
            SELECT 1
            FROM public.question_exam_eligibility eligibility
            WHERE eligibility.question_id = link.question_id
              AND LOWER(
                BTRIM(
                  eligibility.exam_type
                )
              ) = v_exam_type
          )
        )
    );

  RETURN JSONB_BUILD_OBJECT(
    'subject',
      JSONB_BUILD_OBJECT(
        'id', v_subject.id,
        'name', v_subject.name,
        'slug', v_subject.slug
      ),
    'categories',
      v_categories,
    'tests',
      v_tests
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.branch_test_catalog_snapshot(
  TEXT,
  TEXT
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.branch_test_catalog_snapshot(
  TEXT,
  TEXT
)
TO authenticated, service_role;

COMMIT;
