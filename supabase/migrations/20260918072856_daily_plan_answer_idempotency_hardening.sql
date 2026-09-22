CREATE OR REPLACE FUNCTION public.submit_practice_answer(
  p_question_id uuid,
  p_selected_option character varying,
  p_source_type character varying,
  p_client_answer_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $body$
DECLARE
  v_user_id UUID := auth.uid();
  v_correct_answer VARCHAR(10);
  v_explanation TEXT;
  v_subject VARCHAR(64);
  v_is_correct BOOLEAN;
  v_plan_id UUID;
  v_answer_exam_type VARCHAR(20);
  v_user_profile_exam VARCHAR(20);
  v_day DATE;
  v_tomorrow_start TIMESTAMPTZ;
  v_dup_qid UUID;
  v_dup_source VARCHAR;
  v_existing_correct BOOLEAN;
  v_notebook_row RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Yetkisiz erisim.';
  END IF;

  IF p_source_type NOT IN ('daily_plan', 'leitner_review') THEN
    RAISE EXCEPTION 'Gecersiz source_type: %', p_source_type;
  END IF;

  IF p_client_answer_id IS NULL THEN
    RAISE EXCEPTION 'client_answer_id zorunludur.'
      USING ERRCODE = '23502';
  END IF;

  PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
  v_day := CURRENT_DATE;
  v_tomorrow_start := ((v_day + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul');

  SELECT up.question_id, up.source_type, up.is_correct
  INTO v_dup_qid, v_dup_source, v_existing_correct
  FROM public.user_performance up
  WHERE up.user_id = v_user_id
    AND up.client_answer_id = p_client_answer_id
  LIMIT 1;

  IF FOUND THEN
    IF v_dup_qid IS DISTINCT FROM p_question_id
       OR v_dup_source IS DISTINCT FROM p_source_type THEN
      RAISE EXCEPTION 'client_answer_id already used for different question/source'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  IF p_source_type = 'daily_plan' THEN
    SELECT dp.id, UPPER(BTRIM(dp.exam_type))
    INTO v_plan_id, v_answer_exam_type
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp ON dp.id = b.plan_id
    WHERE b.user_id = v_user_id
      AND b.plan_date = v_day
      AND p_question_id = ANY(dp.question_ids)
    LIMIT 1
    FOR UPDATE OF dp;

    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'Bu soru bugunku ucretsiz AI Koc erisiminde degil.'
        USING ERRCODE = '42501';
    END IF;

    IF v_answer_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
      RAISE EXCEPTION 'Gecersiz plan sinav kapsami.'
        USING ERRCODE = '22000';
    END IF;

    SELECT up.question_id, up.source_type, up.is_correct
    INTO v_dup_qid, v_dup_source, v_existing_correct
    FROM public.user_performance up
    WHERE up.user_id = v_user_id
      AND up.client_answer_id = p_client_answer_id
    LIMIT 1;

    IF FOUND THEN
      IF v_dup_qid IS DISTINCT FROM p_question_id
         OR v_dup_source IS DISTINCT FROM p_source_type THEN
        RAISE EXCEPTION 'client_answer_id already used for different question/source'
          USING ERRCODE = '23505';
      END IF;

      SELECT q.correct_answer, q.explanation
      INTO v_correct_answer, v_explanation
      FROM public.questions q
      WHERE q.id = p_question_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Soru bulunamadi.';
      END IF;

      RETURN jsonb_build_object(
        'is_correct', v_existing_correct,
        'correct_answer', v_correct_answer,
        'explanation', v_explanation,
        'duplicate', TRUE
      );
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.daily_plans dp
      WHERE dp.id = v_plan_id
        AND p_question_id = ANY(dp.completed_ids)
    ) THEN
      SELECT up.is_correct
      INTO v_existing_correct
      FROM public.user_performance up
      WHERE up.user_id = v_user_id
        AND up.question_id = p_question_id
        AND up.source_type = 'daily_plan'
        AND up.created_at >= (v_day::TIMESTAMP AT TIME ZONE 'Europe/Istanbul')
        AND up.created_at < v_tomorrow_start
      ORDER BY up.created_at ASC, up.id ASC
      LIMIT 1;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'AI Koc tamamlanmis soru durumu cevap kaydiyla tutarsiz.'
          USING ERRCODE = '55000';
      END IF;

      SELECT q.correct_answer, q.explanation
      INTO v_correct_answer, v_explanation
      FROM public.questions q
      WHERE q.id = p_question_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Soru bulunamadi.';
      END IF;

      RETURN jsonb_build_object(
        'is_correct', v_existing_correct,
        'correct_answer', v_correct_answer,
        'explanation', v_explanation,
        'duplicate', TRUE
      );
    END IF;

  ELSE
    SELECT UPPER(BTRIM(p.exam_type))
    INTO v_user_profile_exam
    FROM public.profiles p
    WHERE p.id = v_user_id;

    IF v_user_profile_exam IS NULL
       OR v_user_profile_exam NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
      RAISE EXCEPTION 'Valid profile exam scope required for leitner review'
        USING ERRCODE = '22000';
    END IF;

    v_answer_exam_type := v_user_profile_exam;

    PERFORM pg_advisory_xact_lock(
      hashtextextended(
        v_user_id::TEXT || ':' || v_user_profile_exam || ':' || p_question_id::TEXT,
        0
      )
    );

    SELECT id, stage, consecutive_correct, next_review_at, exam_type, is_resolved
    INTO v_notebook_row
    FROM public.error_notebook
    WHERE user_id = v_user_id
      AND UPPER(BTRIM(exam_type)) = v_user_profile_exam
      AND question_id = p_question_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Question not active in error notebook'
        USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.question_exam_eligibility qee
      WHERE qee.question_id = p_question_id
        AND UPPER(BTRIM(qee.exam_type)) = v_user_profile_exam
    ) THEN
      RAISE EXCEPTION 'Cross-exam scope contamination detected'
        USING ERRCODE = '22000';
    END IF;

    SELECT up.question_id, up.source_type, up.is_correct
    INTO v_dup_qid, v_dup_source, v_existing_correct
    FROM public.user_performance up
    WHERE up.user_id = v_user_id
      AND up.client_answer_id = p_client_answer_id
    LIMIT 1;

    IF FOUND THEN
      IF v_dup_qid IS DISTINCT FROM p_question_id
         OR v_dup_source IS DISTINCT FROM p_source_type THEN
        RAISE EXCEPTION 'client_answer_id already used for different question/source'
          USING ERRCODE = '23505';
      END IF;

      SELECT q.correct_answer, q.explanation
      INTO v_correct_answer, v_explanation
      FROM public.questions q
      WHERE q.id = p_question_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Soru bulunamadi.';
      END IF;

      RETURN jsonb_build_object(
        'is_correct', v_existing_correct,
        'correct_answer', v_correct_answer,
        'explanation', v_explanation,
        'duplicate', TRUE
      );
    END IF;

    IF COALESCE(v_notebook_row.is_resolved, FALSE) THEN
      RAISE EXCEPTION 'Question is already resolved in error notebook'
        USING ERRCODE = '55000';
    END IF;

    IF v_notebook_row.next_review_at IS NULL
       OR v_notebook_row.next_review_at >= v_tomorrow_start THEN
      RAISE EXCEPTION 'Question review is not due yet'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  SELECT q.correct_answer, q.explanation, q.subject
  INTO v_correct_answer, v_explanation, v_subject
  FROM public.questions q
  WHERE q.id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Soru bulunamadi.';
  END IF;

  v_is_correct := (p_selected_option = v_correct_answer);

  INSERT INTO public.user_performance (
    user_id, question_id, is_correct, topic_name,
    source_type, client_answer_id, created_at
  ) VALUES (
    v_user_id, p_question_id, v_is_correct, v_subject,
    p_source_type, p_client_answer_id, NOW()
  );

  IF p_source_type = 'daily_plan' THEN
    IF v_is_correct THEN
      PERFORM public.transition_error_notebook_internal(
        v_user_id, v_answer_exam_type, p_question_id, 'DUE_REVIEW_CORRECT'
      );
    ELSE
      PERFORM public.transition_error_notebook_internal(
        v_user_id, v_answer_exam_type, p_question_id, 'EXTERNAL_WRONG'
      );
    END IF;
  ELSE
    IF v_is_correct THEN
      PERFORM public.transition_error_notebook_internal(
        v_user_id, v_answer_exam_type, p_question_id, 'LEITNER_CORRECT'
      );
    ELSE
      PERFORM public.transition_error_notebook_internal(
        v_user_id, v_answer_exam_type, p_question_id, 'LEITNER_WRONG'
      );
    END IF;
  END IF;

  IF p_source_type = 'daily_plan' THEN
    UPDATE public.daily_plans
    SET completed_ids = array_append(completed_ids, p_question_id),
        status = CASE
          WHEN cardinality(array_append(completed_ids, p_question_id)) >= cardinality(question_ids)
            THEN 'completed'
          ELSE 'in_progress'
        END
    WHERE id = v_plan_id
      AND p_question_id = ANY(question_ids)
      AND NOT (p_question_id = ANY(completed_ids));

    IF EXISTS (
      SELECT 1 FROM public.daily_plans
      WHERE id = v_plan_id AND status = 'completed'
    ) THEN
      UPDATE public.profiles
      SET streak_days = CASE
            WHEN last_study_date = v_day - 1 THEN streak_days + 1
            WHEN last_study_date = v_day THEN streak_days
            ELSE 1
          END,
          last_study_date = v_day
      WHERE id = v_user_id
        AND last_study_date IS DISTINCT FROM v_day;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'is_correct', v_is_correct,
    'correct_answer', v_correct_answer,
    'explanation', v_explanation,
    'duplicate', FALSE
  );
END;
$body$;

REVOKE ALL ON FUNCTION public.submit_practice_answer(uuid,character varying,character varying,uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.submit_practice_answer(uuid,character varying,character varying,uuid)
TO authenticated, service_role;
