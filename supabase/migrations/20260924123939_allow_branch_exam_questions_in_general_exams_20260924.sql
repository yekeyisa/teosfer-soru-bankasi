-- Permit questions to be shared between active branch exams and general exams only.
-- Existing exam rows, questions, categories, templates and prices are unchanged.
CREATE OR REPLACE FUNCTION public.guard_active_exam_question()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('teosfer:active-exam-question', 0));
  IF EXISTS (
    SELECT 1 FROM public.exam_tests target_test
    WHERE target_test.id = NEW.exam_test_id AND target_test.is_active = true
      AND (
        public.question_in_active_template(NEW.question_id)
        OR EXISTS (
          SELECT 1 FROM public.exam_test_questions link
          JOIN public.exam_tests other_test ON other_test.id = link.exam_test_id AND other_test.is_active = true
          WHERE link.question_id = NEW.question_id
            AND link.id IS DISTINCT FROM NEW.id
            AND NOT ((target_test.test_type = 'blueprint' AND EXISTS (SELECT 1 FROM public.test_categories target_category WHERE target_category.id = target_test.category_id AND target_category.scope = 'general_exam') AND other_test.test_type = 'branch' AND EXISTS (SELECT 1 FROM public.test_categories other_category WHERE other_category.id = other_test.category_id AND other_category.scope = 'branch_exam')) OR (target_test.test_type = 'branch' AND EXISTS (SELECT 1 FROM public.test_categories target_category WHERE target_category.id = target_test.category_id AND target_category.scope = 'branch_exam') AND other_test.test_type = 'blueprint' AND EXISTS (SELECT 1 FROM public.test_categories other_category WHERE other_category.id = other_test.category_id AND other_category.scope = 'general_exam')))
        )
      )
  ) THEN RAISE EXCEPTION 'Soru başka bir aktif test veya denemede kullanılıyor.'; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.guard_exam_reactivation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF OLD.is_active IS NOT TRUE AND NEW.is_active = true THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('teosfer:active-exam-question', 0));
    IF EXISTS (
      SELECT 1 FROM public.exam_test_questions own
      WHERE own.exam_test_id = NEW.id
        AND (
          public.question_in_active_template(own.question_id)
          OR EXISTS (
            SELECT 1 FROM public.exam_test_questions other
            JOIN public.exam_tests other_test ON other_test.id = other.exam_test_id AND other_test.is_active = true
            WHERE other.question_id = own.question_id
              AND other.exam_test_id <> NEW.id
              AND NOT ((NEW.test_type = 'blueprint' AND EXISTS (SELECT 1 FROM public.test_categories target_category WHERE target_category.id = NEW.category_id AND target_category.scope = 'general_exam') AND other_test.test_type = 'branch' AND EXISTS (SELECT 1 FROM public.test_categories other_category WHERE other_category.id = other_test.category_id AND other_category.scope = 'branch_exam')) OR (NEW.test_type = 'branch' AND EXISTS (SELECT 1 FROM public.test_categories target_category WHERE target_category.id = NEW.category_id AND target_category.scope = 'branch_exam') AND other_test.test_type = 'blueprint' AND EXISTS (SELECT 1 FROM public.test_categories other_category WHERE other_category.id = other_test.category_id AND other_category.scope = 'general_exam')))
          )
        )
    ) THEN RAISE EXCEPTION 'Deneme tekrar yayımlanamaz: içindeki sorular başka aktif testte.'; END IF;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.branch_question_capacity(p_subject_id uuid, p_exam_type text, p_category_id uuid, p_test_count integer DEFAULT 1)
 RETURNS TABLE(difficulty text, needed integer, available integer, missing integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c public.test_categories%ROWTYPE;
  exam text := lower(trim(p_exam_type));
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin'
  ) THEN RAISE EXCEPTION 'Admin yetkisi gerekiyor'; END IF;
  IF exam NOT IN ('dhbt','dkab','mbsts') OR p_test_count IS NULL OR p_test_count NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Sınav türü veya test sayısı geçersiz';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.subjects s WHERE s.id=p_subject_id AND s.is_active=true) THEN
    RAISE EXCEPTION 'Aktif branş bulunamadı';
  END IF;
  SELECT * INTO c FROM public.test_categories tc WHERE tc.id=p_category_id AND tc.is_active=true
    AND tc.scope IN ('branch_exam','branch_test')
    AND (tc.exam_type IS NULL OR lower(trim(tc.exam_type))=exam);
  IF NOT FOUND THEN RAISE EXCEPTION 'Uygun branş kategorisi bulunamadı'; END IF;
  IF c.selection_mode IN ('difficulty','difficulty_and_tags')
    AND lower(trim(coalesce(c.difficulty,''))) NOT IN ('easy','medium','hard') THEN
    RAISE EXCEPTION 'Kategori zorluk kuralı geçersiz';
  END IF;
  IF c.selection_mode IN ('tags','difficulty_and_tags')
    AND coalesce(cardinality(c.required_tags),0)=0 THEN RAISE EXCEPTION 'Kategori etiketi eksik'; END IF;
  IF c.selection_mode='mixed' AND (
    c.easy_percentage IS NULL OR c.medium_percentage IS NULL OR c.hard_percentage IS NULL
    OR least(c.easy_percentage,c.medium_percentage,c.hard_percentage)<0
    OR c.easy_percentage+c.medium_percentage+c.hard_percentage<>100
  ) THEN RAISE EXCEPTION 'Karma kategori yüzdeleri geçersiz'; END IF;
  IF c.selection_mode NOT IN ('difficulty','tags','difficulty_and_tags','mixed') THEN
    RAISE EXCEPTION 'Desteklenmeyen kategori modu'; END IF;
  IF c.selection_mode='mixed' THEN
    RETURN QUERY
    WITH mix AS (
      SELECT v.kind, v.ordinal, v.percent,
        floor(25*v.percent/100.0)::integer base,
        25*v.percent/100.0-floor(25*v.percent/100.0) frac
      FROM (VALUES ('easy'::text,1,c.easy_percentage),
        ('medium'::text,2,c.medium_percentage),
        ('hard'::text,3,c.hard_percentage)) v(kind,ordinal,percent)
    ), quotas AS (
      SELECT m.kind,
        (m.base+CASE WHEN row_number() OVER (ORDER BY m.frac DESC,m.ordinal)
          <= 25-sum(m.base) OVER () THEN 1 ELSE 0 END)::integer * p_test_count AS required
      FROM mix m
    )
    SELECT quota.kind,quota.required,
      count(q.id)::integer,
      greatest(quota.required-count(q.id)::integer,0)
    FROM quotas quota
    LEFT JOIN public.questions q ON q.subject_id=p_subject_id AND q.is_active=true
      AND lower(trim(q.difficulty))=quota.kind
      AND EXISTS (SELECT 1 FROM public.question_exam_eligibility qe WHERE qe.question_id=q.id
        AND lower(trim(qe.exam_type))=exam)
      AND NOT EXISTS (SELECT 1 FROM public.exam_test_questions link JOIN public.exam_tests et
        ON et.id=link.exam_test_id WHERE link.question_id=q.id AND et.is_active=true AND NOT (c.scope='branch_exam' AND et.test_type='blueprint' AND EXISTS (SELECT 1 FROM public.test_categories permitted_category WHERE permitted_category.id=et.category_id AND permitted_category.scope='general_exam')))
      AND NOT public.question_in_active_template(q.id)
    GROUP BY quota.kind,quota.required
    ORDER BY quota.kind;
  ELSE
    RETURN QUERY
    SELECT coalesce(c.name,'Kategori')::text,25*p_test_count,count(q.id)::integer,
      greatest(25*p_test_count-count(q.id)::integer,0)
    FROM (SELECT 1) anchor
    LEFT JOIN public.questions q ON q.subject_id=p_subject_id AND q.is_active=true
      AND EXISTS (SELECT 1 FROM public.question_exam_eligibility qe WHERE qe.question_id=q.id
        AND lower(trim(qe.exam_type))=exam)
      AND (
        (c.selection_mode='difficulty' AND lower(trim(q.difficulty))=lower(trim(c.difficulty)))
        OR (c.selection_mode='tags' AND coalesce(q.tags,array[]::text[]) @> c.required_tags)
        OR (c.selection_mode='difficulty_and_tags' AND lower(trim(q.difficulty))=lower(trim(c.difficulty))
          AND coalesce(q.tags,array[]::text[]) @> c.required_tags)
      )
      AND NOT EXISTS (SELECT 1 FROM public.exam_test_questions link JOIN public.exam_tests et
        ON et.id=link.exam_test_id WHERE link.question_id=q.id AND et.is_active=true AND NOT (c.scope='branch_exam' AND et.test_type='blueprint' AND EXISTS (SELECT 1 FROM public.test_categories permitted_category WHERE permitted_category.id=et.category_id AND permitted_category.scope='general_exam')))
      AND NOT public.question_in_active_template(q.id);
  END IF;
END $function$
;

CREATE OR REPLACE FUNCTION public.general_exam_question_capacity(p_blueprint_id uuid, p_category_id uuid, p_test_count integer DEFAULT 1)
 RETURNS TABLE(section_name text, topic_name text, mapped_subjects text, percentage integer, per_test integer, needed integer, available integer, missing integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_exam_type text;
  v_category public.test_categories%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Admin yetkisi gerekiyor';
  END IF;
  IF p_test_count IS NULL OR p_test_count NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Deneme sayısı 1–100 olmalı';
  END IF;
  SELECT lower(trim(eb.exam_type)) INTO v_exam_type
  FROM public.exam_blueprints eb
  WHERE eb.id = p_blueprint_id AND eb.is_active = true;
  IF v_exam_type IS NULL THEN RAISE EXCEPTION 'Aktif blueprint bulunamadı'; END IF;
  SELECT * INTO v_category FROM public.test_categories tc
  WHERE tc.id = p_category_id AND tc.is_active = true
    AND tc.scope = 'general_exam'
    AND (tc.exam_type IS NULL OR lower(trim(tc.exam_type)) = v_exam_type);
  IF NOT FOUND OR v_category.selection_mode NOT IN ('difficulty', 'tags', 'difficulty_and_tags') THEN
    RAISE EXCEPTION 'Genel deneme kategorisi geçersiz';
  END IF;
  IF v_category.selection_mode IN ('difficulty','difficulty_and_tags')
     AND lower(trim(coalesce(v_category.difficulty,''))) NOT IN ('easy','medium','hard') THEN
    RAISE EXCEPTION 'Kategori zorluk kuralı geçersiz';
  END IF;
  IF v_category.selection_mode IN ('tags','difficulty_and_tags')
     AND coalesce(cardinality(v_category.required_tags),0) = 0 THEN
    RAISE EXCEPTION 'Kategori etiketi eksik';
  END IF;

  RETURN QUERY
  WITH raw AS (
    SELECT bs.id section_id, bs.section_name::text section_label,
      bs.sort_order, bs.question_count section_total,
      bt.id topic_id, bt.topic_name::text topic_label, bt.percentage topic_percentage,
      floor(bs.question_count * bt.percentage / 100.0)::integer base,
      (bs.question_count * bt.percentage / 100.0)
        - floor(bs.question_count * bt.percentage / 100.0) fraction
    FROM public.blueprint_sections bs
    JOIN public.blueprint_topics bt ON bt.section_id = bs.id
    WHERE bs.blueprint_id = p_blueprint_id
  ), allocation AS (
    SELECT raw.*,
      (base + CASE WHEN
        row_number() OVER (PARTITION BY section_id ORDER BY fraction DESC, topic_id)
        <= section_total - sum(base) OVER (PARTITION BY section_id)
      THEN 1 ELSE 0 END)::integer allocation_count
    FROM raw
  ), pool AS (
    SELECT a.section_id,a.section_label,a.sort_order,a.topic_id,a.topic_label,
      a.topic_percentage,a.allocation_count,
      string_agg(DISTINCT subj.name, ', ' ORDER BY subj.name)::text subject_labels,
      count(DISTINCT q.id)::integer count_available
    FROM allocation a
    LEFT JOIN public.topic_subject_mappings tsm ON tsm.blueprint_topic_id = a.topic_id
    LEFT JOIN public.subjects subj ON subj.id = tsm.subject_id
    LEFT JOIN public.questions q ON q.subject_id = tsm.subject_id
      AND q.is_active = true
      AND (a.topic_label <> 'islam-ibadet-esaslari'
        OR subj.slug = 'islam-ibadet-esaslari')
      AND EXISTS (
        SELECT 1 FROM public.question_exam_eligibility qe
        WHERE qe.question_id = q.id AND lower(trim(qe.exam_type)) = v_exam_type
      )
      AND (
        (v_category.selection_mode = 'difficulty'
          AND lower(trim(q.difficulty)) = lower(trim(v_category.difficulty)))
        OR (v_category.selection_mode = 'tags'
          AND coalesce(q.tags,ARRAY[]::text[]) @> v_category.required_tags)
        OR (v_category.selection_mode = 'difficulty_and_tags'
          AND lower(trim(q.difficulty)) = lower(trim(v_category.difficulty))
          AND coalesce(q.tags,ARRAY[]::text[]) @> v_category.required_tags)
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.exam_test_questions prior_link
        JOIN public.exam_tests prior_test ON prior_test.id = prior_link.exam_test_id
        WHERE prior_link.question_id = q.id
          AND prior_test.is_active = true AND NOT (prior_test.test_type = 'branch' AND EXISTS (SELECT 1 FROM public.test_categories permitted_category WHERE permitted_category.id = prior_test.category_id AND permitted_category.scope = 'branch_exam'))
      )
      AND NOT public.question_in_active_template(q.id)
    GROUP BY a.section_id,a.section_label,a.sort_order,a.topic_id,
      a.topic_label,a.topic_percentage,a.allocation_count
  )
  SELECT pool.section_label,pool.topic_label,coalesce(pool.subject_labels,'Eşleşen ders yok'),
    pool.topic_percentage,pool.allocation_count,
    pool.allocation_count * p_test_count,pool.count_available,
    greatest(pool.allocation_count * p_test_count - pool.count_available,0)
  FROM pool
  ORDER BY pool.sort_order,pool.topic_id;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.generate_branch_tests(p_subject_id uuid, p_exam_type text, p_test_count integer DEFAULT 10, p_question_count integer DEFAULT 25, p_title text DEFAULT NULL::text, p_is_free boolean DEFAULT false, p_credit_cost integer DEFAULT 5, p_category_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(exam_test_id uuid, test_no integer, title text, question_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_test_no integer;
    v_test_id uuid;
    v_title text;

    v_exam_type text;
    v_available_questions integer;
    v_inserted_count integer;

    v_category record;
    v_mix record;
    v_mix_available integer;
    v_mix_selected integer;
    v_order_no integer;

    -- TEOSFER ürün kuralı:
    -- Branş Testi ve Branş Denemesi daima 25 soru.
    v_question_count CONSTANT integer := 25;

BEGIN

    -- ==========================================================
    -- 0. ADMIN KONTROLÜ
    -- ==========================================================

    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Oturum açmanız gerekiyor.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Bu işlemi yalnızca admin yapabilir.';
    END IF;


    -- ==========================================================
    -- 1. SINAV TÜRÜ
    -- ==========================================================

    v_exam_type := lower(trim(p_exam_type));

    IF v_exam_type NOT IN ('dhbt', 'mbsts', 'dkab') THEN
        RAISE EXCEPTION
            'Geçersiz sınav türü: %',
            p_exam_type;
    END IF;


    -- ==========================================================
    -- 2. PARAMETRE KONTROLLERİ
    -- ==========================================================

    IF p_subject_id IS NULL THEN
        RAISE EXCEPTION 'Branş seçilmelidir.';
    END IF;

    IF p_category_id IS NULL THEN
        RAISE EXCEPTION
            'Branş Testi veya Branş Denemesi kategorisi seçilmelidir.';
    END IF;

    IF p_test_count IS NULL
       OR p_test_count < 1
       OR p_test_count > 100 THEN
        RAISE EXCEPTION
            'Test/deneme sayısı 1 ile 100 arasında olmalıdır.';
    END IF;

    IF p_credit_cost IS NULL
       OR p_credit_cost < 0 THEN
        RAISE EXCEPTION
            'Kredi maliyeti negatif olamaz.';
    END IF;

    -- Eski istemciler farklı değer gönderse bile
    -- backend her zaman 25 soru uygular.
    PERFORM p_question_count;


    -- ==========================================================
    -- 3. AKTİF BRANŞ KONTROLÜ
    -- ==========================================================

    IF NOT EXISTS (
        SELECT 1
        FROM public.subjects s
        WHERE s.id = p_subject_id
          AND s.is_active = true
    ) THEN
        RAISE EXCEPTION
            'Seçilen aktif branş bulunamadı.';
    END IF;


    -- ==========================================================
    -- 4. KATEGORİ KONTROLÜ
    -- ==========================================================

    SELECT
        tc.id,
        tc.name,
        tc.slug,
        tc.scope,
        tc.exam_type,
        tc.is_active,
        tc.selection_mode,
        tc.difficulty,
        tc.required_tags,
        tc.easy_percentage,
        tc.medium_percentage,
        tc.hard_percentage
    INTO v_category
    FROM public.test_categories tc
    WHERE tc.id = p_category_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Seçilen kategori bulunamadı.';
    END IF;

    IF v_category.is_active IS NOT TRUE THEN
        RAISE EXCEPTION
            'Seçilen kategori aktif değil.';
    END IF;

    IF v_category.scope NOT IN (
        'branch_exam',
        'branch_test'
    ) THEN
        RAISE EXCEPTION
            'Seçilen kategori branş denemesi veya branş testi kategorisi değildir.';
    END IF;

    IF v_category.exam_type IS NOT NULL
       AND lower(trim(v_category.exam_type)) <> v_exam_type THEN
        RAISE EXCEPTION
            'Seçilen kategori % sınavı için kullanılamaz.',
            upper(v_exam_type);
    END IF;


    -- ==========================================================
    -- 4A. KATEGORİ SEÇİM KURALI
    -- ==========================================================

    IF v_category.selection_mode = 'difficulty' THEN

        IF v_category.difficulty IS NULL
           OR lower(trim(v_category.difficulty))
              NOT IN ('easy', 'medium', 'hard') THEN
            RAISE EXCEPTION
                'Kategori zorluk kuralı geçersiz.';
        END IF;


    ELSIF v_category.selection_mode = 'tags' THEN

        IF v_category.required_tags IS NULL
           OR cardinality(v_category.required_tags) = 0 THEN
            RAISE EXCEPTION
                'Kategori için gerekli etiket tanımlanmamış.';
        END IF;


    ELSIF v_category.selection_mode = 'difficulty_and_tags' THEN

        IF v_category.difficulty IS NULL
           OR lower(trim(v_category.difficulty))
              NOT IN ('easy', 'medium', 'hard') THEN
            RAISE EXCEPTION
                'Kategori zorluk kuralı geçersiz.';
        END IF;

        IF v_category.required_tags IS NULL
           OR cardinality(v_category.required_tags) = 0 THEN
            RAISE EXCEPTION
                'Kategori için gerekli etiket tanımlanmamış.';
        END IF;


    ELSIF v_category.selection_mode = 'mixed' THEN

        IF v_category.easy_percentage IS NULL
           OR v_category.medium_percentage IS NULL
           OR v_category.hard_percentage IS NULL THEN
            RAISE EXCEPTION
                'Karma kategori yüzdeleri eksik.';
        END IF;

        IF v_category.easy_percentage < 0
           OR v_category.medium_percentage < 0
           OR v_category.hard_percentage < 0 THEN
            RAISE EXCEPTION
                'Karma kategori yüzdeleri negatif olamaz.';
        END IF;

        IF (
            v_category.easy_percentage
            + v_category.medium_percentage
            + v_category.hard_percentage
        ) <> 100 THEN
            RAISE EXCEPTION
                'Karma kategori zorluk yüzdeleri toplamı 100 olmalıdır.';
        END IF;

    ELSE
        RAISE EXCEPTION
            'Desteklenmeyen kategori seçim modu: %',
            v_category.selection_mode;
    END IF;


    -- ==========================================================
    -- 5. RACE CONDITION KORUMASI
    -- ==========================================================

    PERFORM pg_advisory_xact_lock(
        hashtextextended(
            v_exam_type
            || ':'
            || p_subject_id::text
            || ':'
            || p_category_id::text,
            0
        )
    );


    -- ==========================================================
    PERFORM pg_advisory_xact_lock(hashtextextended('teosfer:active-exam-question', 0));

    -- 6. HAVUZ YETERLİLİK KONTROLÜ
    -- ==========================================================

    IF v_category.selection_mode <> 'mixed' THEN

        SELECT count(*)::integer
        INTO v_available_questions
        FROM public.questions q
        WHERE q.is_active = true
          AND q.subject_id = p_subject_id

          AND EXISTS (
              SELECT 1
              FROM public.question_exam_eligibility qee
              WHERE qee.question_id = q.id
                AND lower(trim(qee.exam_type))
                    = v_exam_type
          )
          AND NOT EXISTS (
            SELECT 1 FROM public.exam_test_questions prior
            JOIN public.exam_tests active_test ON active_test.id = prior.exam_test_id
            WHERE prior.question_id = q.id AND active_test.is_active = true AND NOT (v_category.scope = 'branch_exam' AND active_test.test_type = 'blueprint' AND EXISTS (SELECT 1 FROM public.test_categories permitted_category WHERE permitted_category.id = active_test.category_id AND permitted_category.scope = 'general_exam'))
          )
                  AND NOT public.question_in_active_template(q.id)

          AND (
              (
                  v_category.selection_mode = 'difficulty'
                  AND lower(trim(q.difficulty))
                      = lower(trim(v_category.difficulty))
              )

              OR

              (
                  v_category.selection_mode = 'tags'
                  AND COALESCE(
                      q.tags,
                      ARRAY[]::text[]
                  ) @> v_category.required_tags
              )

              OR

              (
                  v_category.selection_mode = 'difficulty_and_tags'

                  AND lower(trim(q.difficulty))
                      = lower(trim(v_category.difficulty))

                  AND COALESCE(
                      q.tags,
                      ARRAY[]::text[]
                  ) @> v_category.required_tags
              )
          );

        IF v_available_questions < v_question_count * p_test_count THEN
            RAISE EXCEPTION
                '% branşı için % sınavında seçilen kategoriye uygun yalnızca % aktif soru var. Branş Testi/Branş Denemesi için gerekli sayı: %.',
                p_subject_id,
                upper(v_exam_type),
                v_available_questions,
                v_question_count * p_test_count;
        END IF;


    ELSE

        -- Karma kategoride her zorluk diliminin
        -- gerekli soru sayısı ayrı kontrol edilir.

        FOR v_mix IN

            WITH raw AS (
                SELECT
                    x.difficulty,
                    x.sort_order,
                    x.percentage,
                    (
                        v_question_count::numeric
                        * x.percentage::numeric
                        / 100.0
                    ) AS raw_count
                FROM (
                    VALUES
                        (
                            'easy'::text,
                            1,
                            v_category.easy_percentage
                        ),
                        (
                            'medium'::text,
                            2,
                            v_category.medium_percentage
                        ),
                        (
                            'hard'::text,
                            3,
                            v_category.hard_percentage
                        )
                ) AS x(
                    difficulty,
                    sort_order,
                    percentage
                )
            ),

            calc AS (
                SELECT
                    difficulty,
                    sort_order,
                    floor(raw_count)::integer
                        AS base_count,
                    raw_count - floor(raw_count)
                        AS remainder
                FROM raw
            ),

            ranked AS (
                SELECT
                    difficulty,
                    sort_order,
                    base_count,
                    remainder,
                    row_number() OVER (
                        ORDER BY
                            remainder DESC,
                            sort_order ASC
                    )::integer AS remainder_rank
                FROM calc
            ),

            remaining AS (
                SELECT
                    v_question_count
                    - COALESCE(
                        sum(base_count),
                        0
                    )::integer AS count
                FROM calc
            )

            SELECT
                r.difficulty,

                r.base_count
                + CASE
                    WHEN r.remainder_rank <= rem.count
                        THEN 1
                    ELSE 0
                  END AS requested_count

            FROM ranked r
            CROSS JOIN remaining rem
            ORDER BY r.sort_order

        LOOP

            IF v_mix.requested_count <= 0 THEN
                CONTINUE;
            END IF;

            SELECT count(*)::integer
            INTO v_mix_available
            FROM public.questions q
            WHERE q.is_active = true
              AND q.subject_id = p_subject_id

              AND lower(trim(q.difficulty))
                  = v_mix.difficulty

              AND EXISTS (
                  SELECT 1
                  FROM public.question_exam_eligibility qee
                  WHERE qee.question_id = q.id
                    AND lower(trim(qee.exam_type))
                        = v_exam_type
              )
              AND NOT EXISTS (
                SELECT 1 FROM public.exam_test_questions prior
                JOIN public.exam_tests active_test ON active_test.id = prior.exam_test_id
                WHERE prior.question_id = q.id AND active_test.is_active = true AND NOT (v_category.scope = 'branch_exam' AND active_test.test_type = 'blueprint' AND EXISTS (SELECT 1 FROM public.test_categories permitted_category WHERE permitted_category.id = active_test.category_id AND permitted_category.scope = 'general_exam'))
              )
                  AND NOT public.question_in_active_template(q.id);

            IF v_mix_available < v_mix.requested_count * p_test_count THEN
                RAISE EXCEPTION
                    'Karma test/deneme oluşturulamaz. "%" seviyesinde % soru gerekli, uygun aktif soru sayısı %.',
                    v_mix.difficulty,
                    v_mix.requested_count * p_test_count,
                    v_mix_available;
            END IF;

        END LOOP;

    END IF;


    -- ==========================================================
    -- 7. TEST NUMARASI
    -- exam_type + subject + category bazında ilerler
    -- ==========================================================

    SELECT COALESCE(max(et.test_no), 0)
    INTO v_test_no
    FROM public.exam_tests et
    WHERE et.test_type = 'branch'
      AND lower(trim(et.exam_type)) = v_exam_type
      AND et.subject_id = p_subject_id
      AND et.category_id = p_category_id;


    -- ==========================================================
    -- 8. TEST / DENEMELERİ OLUŞTUR
    -- ==========================================================

    FOR i IN 1..p_test_count LOOP

        v_test_no := v_test_no + 1;

        v_title :=
            COALESCE(
                NULLIF(trim(p_title), ''),
                (
                    SELECT s.name
                    FROM public.subjects s
                    WHERE s.id = p_subject_id
                )
            )
            ||
            CASE
                WHEN v_category.scope = 'branch_exam'
                    THEN ' - Deneme '
                ELSE ' - Test '
            END
            || v_test_no;


        INSERT INTO public.exam_tests (
            blueprint_id,
            test_no,
            title,
            is_active,
            is_free,
            credit_cost,
            test_type,
            exam_type,
            subject_id,
            category_id
        )
        VALUES (
            NULL,
            v_test_no,
            v_title,
            true,
            p_is_free,
            CASE
                WHEN p_is_free THEN 0
                ELSE p_credit_cost
            END,
            'branch',
            v_exam_type,
            p_subject_id,
            p_category_id
        )
        RETURNING id
        INTO v_test_id;


        -- ======================================================
        -- 8A. NORMAL KATEGORİLER
        --
        -- YENİ KURAL:
        -- 1. Önce aynı sınav + branş + kategoride
        --    hiç kullanılmamış sorular.
        -- 2. Kullanılmamış havuz yetmezse daha önce
        --    kullanılmış uygun sorular.
        -- ======================================================

        IF v_category.selection_mode <> 'mixed' THEN

            INSERT INTO public.exam_test_questions (
                exam_test_id,
                question_id,
                order_no
            )

            SELECT
                v_test_id,
                selected.id,
                row_number() OVER (
                    ORDER BY random()
                )::integer

            FROM (

                SELECT q.id

                FROM public.questions q

                WHERE q.is_active = true

                  AND q.subject_id = p_subject_id

                  AND EXISTS (
                      SELECT 1
                      FROM public.question_exam_eligibility qee
                      WHERE qee.question_id = q.id
                        AND lower(trim(qee.exam_type))
                            = v_exam_type
                  )
                  AND NOT EXISTS (
                    SELECT 1 FROM public.exam_test_questions prior
                    JOIN public.exam_tests active_test ON active_test.id = prior.exam_test_id
                    WHERE prior.question_id = q.id AND active_test.is_active = true AND NOT (v_category.scope = 'branch_exam' AND active_test.test_type = 'blueprint' AND EXISTS (SELECT 1 FROM public.test_categories permitted_category WHERE permitted_category.id = active_test.category_id AND permitted_category.scope = 'general_exam'))
                  )
                  AND NOT public.question_in_active_template(q.id)

                  AND (
                      (
                          v_category.selection_mode = 'difficulty'

                          AND lower(trim(q.difficulty))
                              = lower(trim(v_category.difficulty))
                      )

                      OR

                      (
                          v_category.selection_mode = 'tags'

                          AND COALESCE(
                              q.tags,
                              ARRAY[]::text[]
                          ) @> v_category.required_tags
                      )

                      OR

                      (
                          v_category.selection_mode
                              = 'difficulty_and_tags'

                          AND lower(trim(q.difficulty))
                              = lower(trim(v_category.difficulty))

                          AND COALESCE(
                              q.tags,
                              ARRAY[]::text[]
                          ) @> v_category.required_tags
                      )
                  )

                ORDER BY random()
                LIMIT v_question_count

            ) AS selected;


        -- ======================================================
        -- 8B. KARMA KATEGORİ
        --
        -- Aynı tekrar azaltma kuralı easy / medium / hard
        -- dilimlerinin her birinde ayrı uygulanır.
        -- ======================================================

        ELSE

            v_order_no := 1;

            FOR v_mix IN

                WITH raw AS (
                    SELECT
                        x.difficulty,
                        x.sort_order,
                        x.percentage,
                        (
                            v_question_count::numeric
                            * x.percentage::numeric
                            / 100.0
                        ) AS raw_count

                    FROM (
                        VALUES
                            (
                                'easy'::text,
                                1,
                                v_category.easy_percentage
                            ),
                            (
                                'medium'::text,
                                2,
                                v_category.medium_percentage
                            ),
                            (
                                'hard'::text,
                                3,
                                v_category.hard_percentage
                            )
                    ) AS x(
                        difficulty,
                        sort_order,
                        percentage
                    )
                ),

                calc AS (
                    SELECT
                        difficulty,
                        sort_order,
                        floor(raw_count)::integer
                            AS base_count,
                        raw_count - floor(raw_count)
                            AS remainder
                    FROM raw
                ),

                ranked AS (
                    SELECT
                        difficulty,
                        sort_order,
                        base_count,
                        remainder,
                        row_number() OVER (
                            ORDER BY
                                remainder DESC,
                                sort_order ASC
                        )::integer AS remainder_rank
                    FROM calc
                ),

                remaining AS (
                    SELECT
                        v_question_count
                        - COALESCE(
                            sum(base_count),
                            0
                        )::integer AS count
                    FROM calc
                )

                SELECT
                    r.difficulty,

                    r.base_count
                    + CASE
                        WHEN r.remainder_rank <= rem.count
                            THEN 1
                        ELSE 0
                      END AS requested_count

                FROM ranked r
                CROSS JOIN remaining rem
                ORDER BY r.sort_order

            LOOP

                IF v_mix.requested_count <= 0 THEN
                    CONTINUE;
                END IF;


                INSERT INTO public.exam_test_questions (
                    exam_test_id,
                    question_id,
                    order_no
                )

                SELECT
                    v_test_id,
                    selected.id,
                    v_order_no
                    + row_number() OVER (
                        ORDER BY random()
                    )::integer
                    - 1

                FROM (

                    SELECT q.id

                    FROM public.questions q

                    WHERE q.is_active = true

                      AND q.subject_id = p_subject_id

                      AND lower(trim(q.difficulty))
                          = v_mix.difficulty

                      AND EXISTS (
                          SELECT 1
                          FROM public.question_exam_eligibility qee
                          WHERE qee.question_id = q.id
                            AND lower(trim(qee.exam_type))
                                = v_exam_type
                      )
                      AND NOT EXISTS (
                        SELECT 1 FROM public.exam_test_questions prior
                        JOIN public.exam_tests active_test ON active_test.id = prior.exam_test_id
                        WHERE prior.question_id = q.id AND active_test.is_active = true AND NOT (v_category.scope = 'branch_exam' AND active_test.test_type = 'blueprint' AND EXISTS (SELECT 1 FROM public.test_categories permitted_category WHERE permitted_category.id = active_test.category_id AND permitted_category.scope = 'general_exam'))
                      )
                  AND NOT public.question_in_active_template(q.id)

                    ORDER BY random()
                    LIMIT v_mix.requested_count

                ) AS selected;


                SELECT count(*)::integer
                INTO v_mix_selected
                FROM public.exam_test_questions etq
                WHERE etq.exam_test_id = v_test_id
                  AND etq.order_no >= v_order_no
                  AND etq.order_no
                      < v_order_no + v_mix.requested_count;


                IF v_mix_selected <> v_mix.requested_count THEN
                    RAISE EXCEPTION
                        'Karma test/deneme oluşturulamadı. "%" seviyesinde gerekli % soru yerine % soru eklendi. İşlem tamamen iptal edildi.',
                        v_mix.difficulty,
                        v_mix.requested_count,
                        v_mix_selected;
                END IF;


                v_order_no :=
                    v_order_no
                    + v_mix.requested_count;

            END LOOP;

        END IF;


        -- ======================================================
        -- 9. KESİN 25 SORU KONTROLÜ
        -- ======================================================

        SELECT count(*)::integer
        INTO v_inserted_count
        FROM public.exam_test_questions etq
        WHERE etq.exam_test_id = v_test_id;


        IF v_inserted_count <> v_question_count THEN
            RAISE EXCEPTION
                '% % oluşturulurken % soru yerine % soru eklendi. İşlem iptal edildi.',
                CASE
                    WHEN v_category.scope = 'branch_exam'
                        THEN 'Branş denemesi'
                    ELSE 'Branş testi'
                END,
                v_test_no,
                v_question_count,
                v_inserted_count;
        END IF;


        -- ======================================================
        -- 10. SONUÇ
        -- ======================================================

        exam_test_id := v_test_id;
        test_no := v_test_no;
        title := v_title;
        question_count := v_inserted_count;

        RETURN NEXT;

    END LOOP;

END;
$function$
;

CREATE OR REPLACE FUNCTION public.generate_exam_tests(p_blueprint_id uuid, p_test_count integer DEFAULT 1, p_is_free boolean DEFAULT false, p_credit_cost integer DEFAULT 20, p_category_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(exam_test_id uuid, test_no integer, title text, question_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

declare
  v_user_id uuid;

  v_blueprint record;
  v_category record;
  v_section record;
  v_topic record;

  v_test_id uuid;
  v_test_no integer;
  v_existing_test_count integer;

  v_requested integer;
  v_selected integer;
  v_order_no integer;

  v_section_topic_total integer;
  v_section_remaining integer;

  v_exam_type text;

begin

  -- ==========================================================
  -- 0. ADMIN KONTROLÜ
  -- ==========================================================

  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Oturum açmanız gerekiyor.';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_user_id
      and p.role = 'admin'
  ) then
    raise exception 'Bu işlem için admin yetkisi gerekiyor.';
  end if;


  -- ==========================================================
  -- 1. PARAMETRE KONTROLLERİ
  -- ==========================================================

  if p_test_count is null
     or p_test_count < 1
     or p_test_count > 100 then
    raise exception
      'Deneme sayısı 1 ile 100 arasında olmalıdır.';
  end if;

  if p_credit_cost is null
     or p_credit_cost < 0 then
    raise exception
      'Kredi maliyeti negatif olamaz.';
  end if;


  -- ==========================================================
  -- 2. BLUEPRINT

  if p_category_id is null then
    raise exception 'Genel Deneme kategorisi seçilmelidir.';
  end if;
  -- ==========================================================

  select
    eb.id,
    eb.exam_type,
    eb.year,
    eb.name,
    eb.total_questions,
    eb.is_active
  into v_blueprint
  from public.exam_blueprints eb
  where eb.id = p_blueprint_id;

  if not found then
    raise exception 'Blueprint bulunamadı.';
  end if;

  if v_blueprint.is_active is not true then
    raise exception 'Seçilen blueprint aktif değil.';
  end if;

  if v_blueprint.total_questions is null
     or v_blueprint.total_questions <= 0 then
    raise exception
      'Blueprint toplam soru sayısı geçersiz.';
  end if;

  v_exam_type := lower(trim(v_blueprint.exam_type));

  if v_exam_type not in ('dhbt', 'mbsts', 'dkab') then
    raise exception
      'Blueprint sınav türü geçersiz: %',
      v_blueprint.exam_type;
  end if;


  -- ==========================================================
  -- 3. KATEGORİ
  --
  -- p_category_id NULL ise eski davranış korunur.
  -- Yeni katalog üretiminde kategori gönderilecektir.
  -- ==========================================================

  if p_category_id is not null then

    select
      tc.id,
      tc.name,
      tc.slug,
      tc.scope,
      tc.exam_type,
      tc.is_active,
      tc.selection_mode,
      tc.difficulty,
      tc.required_tags,
      tc.easy_percentage,
      tc.medium_percentage,
      tc.hard_percentage
    into v_category
    from public.test_categories tc
    where tc.id = p_category_id;

    if not found then
      raise exception 'Seçilen kategori bulunamadı.';
    end if;

    if v_category.is_active is not true then
      raise exception 'Seçilen kategori aktif değil.';
    end if;

    if v_category.scope <> 'general_exam' then
      raise exception
        'Seçilen kategori genel deneme kategorisi değildir.';
    end if;

    if v_category.exam_type is not null
       and lower(trim(v_category.exam_type)) <> v_exam_type then
      raise exception
        'Seçilen kategori % sınavı için kullanılamaz.',
        upper(v_exam_type);
    end if;


    -- --------------------------------------------------------
    -- KATEGORİ KURAL BÜTÜNLÜĞÜ
    -- --------------------------------------------------------

    if v_category.selection_mode = 'difficulty' then

      if v_category.difficulty is null
         or lower(trim(v_category.difficulty))
            not in ('easy', 'medium', 'hard') then
        raise exception
          'Kategori zorluk kuralı geçersiz.';
      end if;


    elsif v_category.selection_mode = 'tags' then

      if v_category.required_tags is null
         or cardinality(v_category.required_tags) = 0 then
        raise exception
          'Kategori için gerekli etiket tanımlanmamış.';
      end if;


    elsif v_category.selection_mode = 'difficulty_and_tags' then

      if v_category.difficulty is null
         or lower(trim(v_category.difficulty))
            not in ('easy', 'medium', 'hard') then
        raise exception
          'Kategori zorluk kuralı geçersiz.';
      end if;

      if v_category.required_tags is null
         or cardinality(v_category.required_tags) = 0 then
        raise exception
          'Kategori için gerekli etiket tanımlanmamış.';
      end if;


    elsif v_category.selection_mode = 'mixed' then

      raise exception
        'Karma kategori genel deneme üretiminde henüz kullanılamaz.';


    else

      raise exception
        'Desteklenmeyen kategori seçim modu: %',
        v_category.selection_mode;

    end if;

  end if;


  -- ==========================================================
  -- 4. RACE CONDITION KORUMASI
  -- ==========================================================

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_blueprint_id::text
      || ':'
      || coalesce(p_category_id::text, 'no-category'),
      0
    )
  );


  -- ==========================================================
  perform pg_advisory_xact_lock(hashtextextended('teosfer:active-exam-question', 0));

  -- 5. SECTION TOPLAMI
  -- ==========================================================

  select
    coalesce(sum(bs.question_count), 0)::integer
  into v_section_topic_total
  from public.blueprint_sections bs
  where bs.blueprint_id = p_blueprint_id;

  if v_section_topic_total <> v_blueprint.total_questions then
    raise exception
      'Blueprint section toplamı (%) ile blueprint toplam soru sayısı (%) eşleşmiyor.',
      v_section_topic_total,
      v_blueprint.total_questions;
  end if;


  -- ==========================================================
  -- 6. TEMP TABLOLAR
  -- ==========================================================

  create temporary table if not exists tmp_topic_calc (
    blueprint_topic_id uuid primary key,
    section_id uuid not null,
    topic_name text not null,
    section_question_count integer not null,
    percentage integer not null,
    raw_count numeric not null,
    base_count integer not null,
    remainder numeric not null,
    extra_rank integer not null
  ) on commit drop;

  truncate tmp_topic_calc;


  create temporary table if not exists tmp_topic_allocations (
    blueprint_topic_id uuid primary key,
    section_id uuid not null,
    topic_name text not null,
    requested_count integer not null
  ) on commit drop;

  truncate tmp_topic_allocations;


  create temporary table if not exists tmp_used_questions (
    question_id uuid primary key
  ) on commit drop;

  truncate tmp_used_questions;


  create temporary table if not exists tmp_selected_questions (
    question_id uuid primary key,
    order_no integer not null
  ) on commit drop;

  truncate tmp_selected_questions;


  -- ==========================================================
  -- 7. SECTION + TOPIC YÜZDE KONTROLÜ
  -- ==========================================================

  for v_section in

    select
      bs.id,
      bs.section_name,
      bs.question_count,
      bs.sort_order
    from public.blueprint_sections bs
    where bs.blueprint_id = p_blueprint_id
    order by
      bs.sort_order asc,
      bs.id asc

  loop

    select
      coalesce(sum(bt.percentage), 0)::integer
    into v_section_topic_total
    from public.blueprint_topics bt
    where bt.section_id = v_section.id;

    if v_section_topic_total <> 100 then
      raise exception
        'Section "%" konu yüzdeleri toplamı % değil, %.',
        v_section.section_name,
        100,
        v_section_topic_total;
    end if;


    if not exists (
      select 1
      from public.blueprint_topics bt
      where bt.section_id = v_section.id
    ) then
      raise exception
        'Section "%" için blueprint topic bulunamadı.',
        v_section.section_name;
    end if;


    if exists (
      select 1
      from public.blueprint_topics bt
      where bt.section_id = v_section.id
        and (
          bt.percentage is null
          or bt.percentage < 0
          or bt.percentage > 100
        )
    ) then
      raise exception
        'Section "%" içinde geçersiz topic yüzdesi bulundu.',
        v_section.section_name;
    end if;

  end loop;


  -- ==========================================================
  -- 8. LARGEST REMAINDER HESABI
  -- ==========================================================

  for v_section in

    select
      bs.id,
      bs.section_name,
      bs.question_count,
      bs.sort_order
    from public.blueprint_sections bs
    where bs.blueprint_id = p_blueprint_id
    order by
      bs.sort_order asc,
      bs.id asc

  loop

    insert into tmp_topic_calc (
      blueprint_topic_id,
      section_id,
      topic_name,
      section_question_count,
      percentage,
      raw_count,
      base_count,
      remainder,
      extra_rank
    )
    select
      calc.blueprint_topic_id,
      calc.section_id,
      calc.topic_name,
      calc.section_question_count,
      calc.percentage,
      calc.raw_count,
      calc.base_count,
      calc.remainder,

      row_number() over (
        partition by calc.section_id
        order by
          calc.remainder desc,
          calc.blueprint_topic_id
      )::integer

    from (

      select
        bt.id as blueprint_topic_id,
        bt.section_id,
        bt.topic_name,
        v_section.question_count
          as section_question_count,
        bt.percentage,

        (
          v_section.question_count::numeric
          * bt.percentage::numeric
          / 100.0
        ) as raw_count,

        floor(
          v_section.question_count::numeric
          * bt.percentage::numeric
          / 100.0
        )::integer as base_count,

        (
          (
            v_section.question_count::numeric
            * bt.percentage::numeric
            / 100.0
          )
          -
          floor(
            v_section.question_count::numeric
            * bt.percentage::numeric
            / 100.0
          )
        ) as remainder

      from public.blueprint_topics bt
      where bt.section_id = v_section.id

    ) calc;

  end loop;


  -- ==========================================================
  -- 9. KALAN SORULARI DAĞIT
  -- ==========================================================

  for v_section in

    select
      bs.id,
      bs.question_count
    from public.blueprint_sections bs
    where bs.blueprint_id = p_blueprint_id
    order by
      bs.sort_order asc,
      bs.id asc

  loop

    select
      v_section.question_count
      -
      coalesce(sum(ttc.base_count), 0)::integer
    into v_section_remaining
    from tmp_topic_calc ttc
    where ttc.section_id = v_section.id;


    if v_section_remaining < 0 then
      raise exception
        'Section için hesaplanan topic soru sayısı section toplamını aşıyor.';
    end if;


    insert into tmp_topic_allocations (
      blueprint_topic_id,
      section_id,
      topic_name,
      requested_count
    )
    select
      ttc.blueprint_topic_id,
      ttc.section_id,
      ttc.topic_name,

      ttc.base_count
      +
      case
        when ttc.extra_rank <= v_section_remaining
          then 1
        else 0
      end

    from tmp_topic_calc ttc
    where ttc.section_id = v_section.id;

  end loop;


  -- ==========================================================
  -- 10. MEVCUT TEST NUMARASI
  --
  -- ARTIK BLUEPRINT + KATEGORİ BAZLI
  -- ==========================================================

  select
    coalesce(max(et.test_no), 0)
  into v_existing_test_count
  from public.exam_tests et
  where et.blueprint_id = p_blueprint_id
    and et.category_id is not distinct from p_category_id;


  -- ==========================================================
  -- 11. DENEMELERİ OLUŞTUR
  -- ==========================================================

  for v_test_no in

    select generate_series(
      v_existing_test_count + 1,
      v_existing_test_count + p_test_count
    )

  loop

    truncate tmp_used_questions;
    truncate tmp_selected_questions;


    -- --------------------------------------------------------
    -- TEST KAYDI
    -- --------------------------------------------------------

    insert into public.exam_tests (
      blueprint_id,
      test_no,
      title,
      is_active,
      is_free,
      credit_cost,
      test_type,
      exam_type,
      category_id
    )
    values (
      p_blueprint_id,
      v_test_no,

      upper(v_exam_type)
      || ' Türkiye Geneli Deneme '
      || lpad(v_test_no::text, 2, '0'),

      true,

      p_is_free,

      case
        when p_is_free then 0
        else p_credit_cost
      end,

      'blueprint',
      v_exam_type,
      p_category_id
    )
    returning id into v_test_id;


    v_order_no := 1;


    -- ========================================================
    -- 12. SECTION → TOPIC → SORU
    -- ========================================================

    for v_topic in

      select
        ta.blueprint_topic_id,
        ta.section_id,
        ta.topic_name,
        ta.requested_count,
        bs.sort_order
      from tmp_topic_allocations ta
      inner join public.blueprint_sections bs
        on bs.id = ta.section_id
      where ta.requested_count > 0
      order by
        bs.sort_order asc,
        ta.blueprint_topic_id asc

    loop

      v_requested := v_topic.requested_count;


      -- ------------------------------------------------------
      -- TOPIC İÇİN SORU SEÇ
      --
      -- Mevcut blueprint filtresine kategori filtresi eklenir.
      -- ------------------------------------------------------

      insert into tmp_selected_questions (
        question_id,
        order_no
      )
      select
        picked.question_id,

        v_order_no
        +
        row_number() over (
          order by
            picked.random_key,
            picked.question_id
        )::integer
        - 1

      from (

        select
          q.id as question_id,

          min(
            -ln(
              greatest(
                random(),
                0.000000000001
              )
            )
            /
            greatest(
              coalesce(tsm.weight, 1.0),
              0.000001
            )
          ) as random_key

        from public.questions q

        inner join public.topic_subject_mappings tsm
          on tsm.subject_id = q.subject_id
         and tsm.blueprint_topic_id =
             v_topic.blueprint_topic_id

        inner join public.question_exam_eligibility qe
          on qe.question_id = q.id
         and lower(trim(qe.exam_type)) =
             v_exam_type

        where q.is_active = true
          and (
            v_topic.topic_name <> 'islam-ibadet-esaslari'
            or exists (
              select 1 from public.subjects worship_subject
              where worship_subject.id = q.subject_id
                and worship_subject.slug = 'islam-ibadet-esaslari'
            )
          )
          and not exists (
            select 1
            from public.exam_test_questions prior_link
            join public.exam_tests prior_test on prior_test.id = prior_link.exam_test_id
            where prior_link.question_id = q.id
              and prior_test.is_active = true AND NOT (prior_test.test_type = 'branch' AND EXISTS (SELECT 1 FROM public.test_categories permitted_category WHERE permitted_category.id = prior_test.category_id AND permitted_category.scope = 'branch_exam'))
          )
          and not public.question_in_active_template(q.id)

          and not exists (
            select 1
            from tmp_used_questions tuq
            where tuq.question_id = q.id
          )

          and (
            p_category_id is null

            or (

              v_category.selection_mode = 'difficulty'

              and lower(trim(q.difficulty))
                  = lower(trim(v_category.difficulty))

            )

            or (

              v_category.selection_mode = 'tags'

              and coalesce(
                    q.tags,
                    array[]::text[]
                  )
                  @>
                  v_category.required_tags

            )

            or (

              v_category.selection_mode =
                'difficulty_and_tags'

              and lower(trim(q.difficulty))
                  = lower(trim(v_category.difficulty))

              and coalesce(
                    q.tags,
                    array[]::text[]
                  )
                  @>
                  v_category.required_tags

            )
          )

        group by q.id

        order by
          case
            when exists (
              select 1
              from public.exam_tests old_et
              inner join public.exam_test_questions old_etq
                on old_etq.exam_test_id = old_et.id
              where old_et.id <> v_test_id
                and old_et.test_type = 'blueprint'
                and old_et.blueprint_id = p_blueprint_id
                and old_et.category_id = p_category_id
                and old_etq.question_id = q.id
            ) then 1
            else 0
          end,
          random_key,
          q.id

        limit v_requested

      ) picked;


      -- ------------------------------------------------------
      -- TOPIC SORU SAYISI KONTROLÜ
      -- ------------------------------------------------------

      select count(*)
      into v_selected
      from tmp_selected_questions;


      if v_selected <> v_requested then

        raise exception
          'Deneme % oluşturulamadı. "%" konusu için gerekli % soru yerine % uygun soru bulundu. İşlem tamamen iptal edildi.',
          v_test_no,
          v_topic.topic_name,
          v_requested,
          v_selected;

      end if;


      -- ------------------------------------------------------
      -- TEST SORULARINI KAYDET
      -- ------------------------------------------------------

      insert into public.exam_test_questions (
        exam_test_id,
        question_id,
        order_no
      )
      select
        v_test_id,
        tsq.question_id,
        tsq.order_no
      from tmp_selected_questions tsq
      order by tsq.order_no;


      -- ------------------------------------------------------
      -- KULLANILAN SORULAR
      -- ------------------------------------------------------

      insert into tmp_used_questions (
        question_id
      )
      select
        tsq.question_id
      from tmp_selected_questions tsq
      on conflict (question_id) do nothing;


      v_order_no :=
        v_order_no + v_selected;


      truncate tmp_selected_questions;

    end loop;


    -- ========================================================
    -- 13. TEST SON KONTROL
    -- ========================================================

    select count(*)
    into v_selected
    from public.exam_test_questions etq
    where etq.exam_test_id = v_test_id;


    if v_selected <> v_blueprint.total_questions then

      raise exception
        'Deneme % için soru sayısı hatalı. Beklenen: %, oluşturulan: %. İşlem tamamen iptal edildi.',
        v_test_no,
        v_blueprint.total_questions,
        v_selected;

    end if;


    -- ========================================================
    -- 14. RPC SONUCU
    -- ========================================================

    exam_test_id := v_test_id;
    test_no := v_test_no;

    title :=
      upper(v_exam_type)
      || ' Türkiye Geneli Deneme '
      || lpad(v_test_no::text, 2, '0');

    question_count := v_selected;

    return next;

  end loop;

end;

$function$
;
