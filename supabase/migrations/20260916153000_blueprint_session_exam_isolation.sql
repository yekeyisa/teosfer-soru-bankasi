-- TEOSFER 3B-1
-- Blueprint availability + student exam session hardening.
--
-- Goals:
-- 1) Count/select only questions eligible for the blueprint exam_type.
-- 2) Prevent the same question from being selected twice in one session when
--    multiple blueprint topics map to the same subject.
-- 3) Preserve existing function signatures and session semantics.
-- 4) Keep the whole RPC call atomic: any raised exception rolls back the
--    session and all selected questions.

CREATE OR REPLACE FUNCTION public.check_blueprint_question_availability(
  p_blueprint_id uuid
)
RETURNS TABLE(
  section_name text,
  topic_name text,
  required_questions integer,
  available_questions bigint,
  is_sufficient boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH blueprint AS (
    SELECT
      eb.id,
      lower(trim(eb.exam_type)) AS exam_type
    FROM public.exam_blueprints eb
    WHERE eb.id = p_blueprint_id
  ),

  topic_requirements AS (
    SELECT
      bs.section_name,
      bs.question_count AS section_question_count,
      bt.id AS blueprint_topic_id,
      bt.topic_name,
      bt.percentage,
      bp.exam_type,
      floor(
        bs.question_count * bt.percentage / 100.0
      )::integer AS base_count,
      (
        bs.question_count * bt.percentage / 100.0
        - floor(
            bs.question_count * bt.percentage / 100.0
          )
      ) AS remainder
    FROM blueprint bp
    JOIN public.blueprint_sections bs
      ON bs.blueprint_id = bp.id
    JOIN public.blueprint_topics bt
      ON bt.section_id = bs.id
  ),

  allocated AS (
    SELECT
      *,
      sum(base_count) OVER (
        PARTITION BY section_name
      ) AS base_total,
      row_number() OVER (
        PARTITION BY section_name
        ORDER BY remainder DESC, blueprint_topic_id
      ) AS remainder_rank
    FROM topic_requirements
  ),

  final_requirements AS (
    SELECT
      *,
      (
        base_count
        + CASE
            WHEN remainder_rank <= (
              section_question_count - base_total
            )
            THEN 1
            ELSE 0
          END
      )::integer AS required_questions
    FROM allocated
  ),

  available AS (
    SELECT
      fr.section_name,
      fr.topic_name,
      fr.required_questions,
      count(DISTINCT q.id) FILTER (
        WHERE q.is_active = true
          AND qee.question_id IS NOT NULL
      ) AS available_questions
    FROM final_requirements fr

    LEFT JOIN public.topic_subject_mappings tsm
      ON tsm.blueprint_topic_id = fr.blueprint_topic_id

    LEFT JOIN public.questions q
      ON q.subject_id = tsm.subject_id

    LEFT JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND lower(trim(qee.exam_type)) = fr.exam_type

    GROUP BY
      fr.section_name,
      fr.topic_name,
      fr.required_questions
  )

  SELECT
    section_name,
    topic_name,
    required_questions,
    available_questions,
    available_questions >= required_questions AS is_sufficient
  FROM available
  ORDER BY
    section_name,
    topic_name;
$function$;


CREATE OR REPLACE FUNCTION public.generate_test_session(
  p_user_id uuid,
  p_blueprint_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_auth_user_id uuid;
  v_blueprint record;
  v_exam_type text;
  v_session_id uuid;
  v_total_required integer;
  v_total_selected integer;
  v_topic record;
  v_topic_selected integer;
  v_order_no integer := 1;
BEGIN
  -- ==================================================
  -- 0. GERÇEK OTURUM KULLANICISI
  -- ==================================================

  v_auth_user_id := auth.uid();

  IF v_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.';
  END IF;

  IF p_user_id IS NULL
     OR p_user_id <> v_auth_user_id THEN
    RAISE EXCEPTION 'Kullanıcı doğrulaması başarısız.';
  END IF;


  -- ==================================================
  -- 1. BLUEPRINT KONTROLÜ
  -- ==================================================

  SELECT
    eb.id,
    eb.exam_type,
    eb.total_questions
  INTO v_blueprint
  FROM public.exam_blueprints eb
  WHERE eb.id = p_blueprint_id
    AND eb.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aktif blueprint bulunamadı.';
  END IF;

  v_exam_type := lower(trim(v_blueprint.exam_type));

  IF v_exam_type NOT IN ('dhbt', 'mbsts', 'dkab') THEN
    RAISE EXCEPTION
      'Blueprint sınav türü geçersiz: %',
      v_blueprint.exam_type;
  END IF;


  -- ==================================================
  -- 2. BLUEPRINT SORU SAYISI
  -- ==================================================

  SELECT coalesce(sum(required_questions), 0)
  INTO v_total_required
  FROM public.check_blueprint_question_availability(
    p_blueprint_id
  );

  IF v_total_required <> v_blueprint.total_questions THEN
    RAISE EXCEPTION
      'Blueprint soru dağılımı hatalı. Beklenen: %, hesaplanan: %.',
      v_blueprint.total_questions,
      v_total_required;
  END IF;


  -- ==================================================
  -- 3. SESSION OLUŞTUR
  --
  -- Bu fonksiyon çağrısı tek PostgreSQL statement/transaction içinde
  -- çalışır. Aşağıdaki herhangi bir RAISE EXCEPTION, session dahil tüm
  -- değişiklikleri geri alır.
  -- ==================================================

  INSERT INTO public.test_sessions (
    user_id,
    blueprint_id,
    exam_type,
    session_type,
    status
  )
  VALUES (
    v_auth_user_id,
    p_blueprint_id,
    upper(v_exam_type),
    'exam',
    'in_progress'
  )
  RETURNING id INTO v_session_id;


  -- ==================================================
  -- 4. TOPIC → SORU SEÇİMİ
  --
  -- Topic'ler sırayla işlenir. Böylece önceki topic'lerde aynı session'a
  -- yazılmış question_id'ler sonraki topic'lerin aday havuzundan kesin
  -- olarak çıkarılabilir. Bu, aynı subject'in birden fazla blueprint
  -- topic'ine bağlandığı durumları güvenli hale getirir.
  -- ==================================================

  FOR v_topic IN
    WITH topic_requirements AS (
      SELECT
        bs.id AS section_id,
        bs.section_name,
        bs.sort_order AS section_sort_order,
        bs.question_count AS section_question_count,
        bt.id AS blueprint_topic_id,
        bt.topic_name,
        bt.percentage,
        floor(
          bs.question_count * bt.percentage / 100.0
        )::integer AS base_count,
        (
          bs.question_count * bt.percentage / 100.0
          - floor(
              bs.question_count * bt.percentage / 100.0
            )
        ) AS remainder
      FROM public.blueprint_sections bs
      JOIN public.blueprint_topics bt
        ON bt.section_id = bs.id
      WHERE bs.blueprint_id = p_blueprint_id
    ),

    allocated AS (
      SELECT
        *,
        sum(base_count) OVER (
          PARTITION BY section_id
        ) AS base_total,
        row_number() OVER (
          PARTITION BY section_id
          ORDER BY remainder DESC, blueprint_topic_id
        ) AS remainder_rank
      FROM topic_requirements
    ),

    final_requirements AS (
      SELECT
        *,
        (
          base_count
          + CASE
              WHEN remainder_rank <= (
                section_question_count - base_total
              )
              THEN 1
              ELSE 0
            END
        )::integer AS required_questions
      FROM allocated
    )

    SELECT
      fr.section_id,
      fr.section_name,
      fr.section_sort_order,
      fr.blueprint_topic_id,
      fr.topic_name,
      fr.required_questions
    FROM final_requirements fr
    WHERE fr.required_questions > 0
    ORDER BY
      fr.section_sort_order ASC,
      fr.blueprint_topic_id ASC
  LOOP
    INSERT INTO public.test_session_questions (
      session_id,
      question_id,
      order_no
    )
    SELECT
      v_session_id,
      picked.question_id,
      v_order_no
        + row_number() OVER (
            ORDER BY picked.random_key, picked.question_id
          )::integer
        - 1
    FROM (
      SELECT
        q.id AS question_id,
        random() AS random_key
      FROM public.topic_subject_mappings tsm
      JOIN public.questions q
        ON q.subject_id = tsm.subject_id
       AND q.is_active = true
      JOIN public.question_exam_eligibility qee
        ON qee.question_id = q.id
       AND lower(trim(qee.exam_type)) = v_exam_type
      WHERE tsm.blueprint_topic_id = v_topic.blueprint_topic_id
        AND NOT EXISTS (
          SELECT 1
          FROM public.test_session_questions existing
          WHERE existing.session_id = v_session_id
            AND existing.question_id = q.id
        )
      ORDER BY random()
      LIMIT v_topic.required_questions
    ) AS picked;

    GET DIAGNOSTICS v_topic_selected = ROW_COUNT;

    IF v_topic_selected <> v_topic.required_questions THEN
      RAISE EXCEPTION
        'Sınav oluşturulamadı. "%" konusu için gerekli % benzersiz ve % sınavına uygun soru yerine % soru seçilebildi.',
        v_topic.topic_name,
        v_topic.required_questions,
        upper(v_exam_type),
        v_topic_selected;
    END IF;

    v_order_no := v_order_no + v_topic_selected;
  END LOOP;


  -- ==================================================
  -- 5. SON KONTROL
  -- ==================================================

  SELECT count(*)
  INTO v_total_selected
  FROM public.test_session_questions tsq
  WHERE tsq.session_id = v_session_id;

  IF v_total_selected <> v_blueprint.total_questions THEN
    RAISE EXCEPTION
      'Sınav oluşturulamadı. Beklenen % soru, seçilen % soru.',
      v_blueprint.total_questions,
      v_total_selected;
  END IF;


  -- ==================================================
  -- 6. SESSION ID
  -- ==================================================

  RETURN v_session_id;
END;
$function$;
