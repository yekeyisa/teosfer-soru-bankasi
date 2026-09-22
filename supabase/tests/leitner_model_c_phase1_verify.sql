-- TEOSFER Phase 1 / Model C verification.
-- Run after 20260917151220_leitner_model_c_phase1.sql.
-- Runtime fixture mutations are wrapped in BEGIN/ROLLBACK.

BEGIN;

DO $$
DECLARE
  v_helper_def TEXT;
  v_submit_def TEXT;
  v_daily10_def TEXT;
  v_complete_def TEXT;
  v_plan_def TEXT;
  v_lock_pos INT;
  v_row_pos INT;
  v_eligibility_pos INT;
  v_pair_unique_count INT;
  v_triple_unique_count INT;
BEGIN
  IF to_regprocedure('public.transition_error_notebook_internal(uuid,character varying,uuid,character varying)') IS NULL THEN
    RAISE EXCEPTION 'transition_error_notebook_internal missing';
  END IF;

  IF to_regprocedure('public.submit_practice_answer(uuid,character varying,character varying,uuid)') IS NULL THEN
    RAISE EXCEPTION 'submit_practice_answer signature missing';
  END IF;

  IF to_regprocedure('public.daily_10_verify_answer(uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'daily_10_verify_answer signature missing';
  END IF;

  IF to_regprocedure('public.complete_test_session(uuid)') IS NULL THEN
    RAISE EXCEPTION 'complete_test_session signature missing';
  END IF;

  IF to_regprocedure('public.generate_daily_plan(character varying)') IS NULL THEN
    RAISE EXCEPTION 'generate_daily_plan signature missing';
  END IF;

  -- Canonical uniqueness is checked by constrained columns, not constraint names.
  SELECT count(*)
  INTO v_pair_unique_count
  FROM (
    SELECT array_agg(a.attname ORDER BY u.ord)::TEXT[] AS cols
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN LATERAL unnest(c.conkey) WITH ORDINALITY u(attnum, ord) ON TRUE
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = u.attnum
    WHERE n.nspname = 'public'
      AND t.relname = 'error_notebook'
      AND c.contype = 'u'
    GROUP BY c.oid
  ) x
  WHERE x.cols = ARRAY['user_id', 'question_id']::TEXT[];

  SELECT count(*)
  INTO v_triple_unique_count
  FROM (
    SELECT array_agg(a.attname ORDER BY u.ord)::TEXT[] AS cols
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN LATERAL unnest(c.conkey) WITH ORDINALITY u(attnum, ord) ON TRUE
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = u.attnum
    WHERE n.nspname = 'public'
      AND t.relname = 'error_notebook'
      AND c.contype = 'u'
    GROUP BY c.oid
  ) x
  WHERE x.cols = ARRAY['user_id', 'exam_type', 'question_id']::TEXT[];

  IF v_pair_unique_count <> 0 OR v_triple_unique_count <> 1 THEN
    RAISE EXCEPTION 'error_notebook uniqueness mismatch: pair=%, triple=%',
      v_pair_unique_count, v_triple_unique_count;
  END IF;

  -- Internal helper: invoker, safe search_path, no direct client execution.
  IF (SELECT p.prosecdef FROM pg_proc p WHERE p.oid = 'public.transition_error_notebook_internal(uuid,character varying,uuid,character varying)'::regprocedure) THEN
    RAISE EXCEPTION 'transition helper must be SECURITY INVOKER';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    WHERE p.oid = 'public.transition_error_notebook_internal(uuid,character varying,uuid,character varying)'::regprocedure
      AND 'search_path=public, pg_temp' = ANY(COALESCE(p.proconfig, ARRAY[]::TEXT[]))
  ) THEN
    RAISE EXCEPTION 'transition helper search_path is not public, pg_temp';
  END IF;

  IF has_function_privilege('anon', 'public.transition_error_notebook_internal(uuid,character varying,uuid,character varying)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.transition_error_notebook_internal(uuid,character varying,uuid,character varying)', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.transition_error_notebook_internal(uuid,character varying,uuid,character varying)', 'EXECUTE') THEN
    RAISE EXCEPTION 'transition helper must not be directly executable by API roles';
  END IF;

  v_helper_def := pg_get_functiondef(
    'public.transition_error_notebook_internal(uuid,character varying,uuid,character varying)'::regprocedure
  );

  v_lock_pos := POSITION('pg_advisory_xact_lock' IN v_helper_def);
  v_row_pos := POSITION('FOR UPDATE' IN v_helper_def);
  v_eligibility_pos := POSITION('question_exam_eligibility' IN v_helper_def);

  IF v_lock_pos = 0 OR v_row_pos = 0 OR v_eligibility_pos = 0
     OR NOT (v_lock_pos < v_row_pos AND v_row_pos < v_eligibility_pos) THEN
    RAISE EXCEPTION 'canonical helper lock order is not advisory -> row -> eligibility';
  END IF;

  IF v_helper_def NOT ILIKE '%LEITNER_CORRECT%'
     OR v_helper_def NOT ILIKE '%LEITNER_WRONG%'
     OR v_helper_def NOT ILIKE '%DUE_REVIEW_CORRECT%'
     OR v_helper_def NOT ILIKE '%EXTERNAL_WRONG%'
     OR v_helper_def NOT ILIKE '%Europe/Istanbul%' THEN
    RAISE EXCEPTION 'transition helper is missing Model C events/day semantics';
  END IF;

  v_submit_def := pg_get_functiondef(
    'public.submit_practice_answer(uuid,character varying,character varying,uuid)'::regprocedure
  );

  IF v_submit_def NOT ILIKE '%p_client_answer_id IS NULL%'
     OR v_submit_def NOT ILIKE '%v_dup_source IS DISTINCT FROM p_source_type%'
     OR v_submit_def NOT ILIKE '%daily_plan_day_bindings%'
     OR v_submit_def NOT ILIKE '%dp.id = b.plan_id%'
     OR v_submit_def NOT ILIKE '%pg_advisory_xact_lock%'
     OR v_submit_def NOT ILIKE '%FOR UPDATE%'
     OR v_submit_def NOT ILIKE '%question_exam_eligibility%'
     OR v_submit_def NOT ILIKE '%LEITNER_CORRECT%'
     OR v_submit_def NOT ILIKE '%LEITNER_WRONG%'
     OR v_submit_def NOT ILIKE '%DUE_REVIEW_CORRECT%'
     OR v_submit_def NOT ILIKE '%EXTERNAL_WRONG%' THEN
    RAISE EXCEPTION 'submit_practice_answer missing required Phase 1 authority';
  END IF;

  IF v_submit_def ILIKE '%COALESCE(%SELECT exam_type FROM public.profiles%''DHBT''%' THEN
    RAISE EXCEPTION 'submit_practice_answer still contains DHBT profile fallback';
  END IF;

  IF has_function_privilege('anon', 'public.submit_practice_answer(uuid,character varying,character varying,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute submit_practice_answer';
  END IF;

  v_daily10_def := pg_get_functiondef('public.daily_10_verify_answer(uuid,text)'::regprocedure);
  IF v_daily10_def NOT ILIKE '%EXTERNAL_WRONG%'
     OR v_daily10_def ILIKE '%UPDATE public.error_notebook%'
     OR v_daily10_def ILIKE '%INSERT INTO public.error_notebook%' THEN
    RAISE EXCEPTION 'Daily 10 notebook mutation is not Model C minimal';
  END IF;

  v_complete_def := pg_get_functiondef('public.complete_test_session(uuid)'::regprocedure);
  IF v_complete_def NOT ILIKE '%ORDER BY qa.question_id ASC%'
     OR v_complete_def NOT ILIKE '%EXTERNAL_WRONG%'
     OR v_complete_def ILIKE '%UPDATE public.error_notebook%'
     OR v_complete_def ILIKE '%INSERT INTO public.error_notebook%' THEN
    RAISE EXCEPTION 'complete_test_session notebook mutation is not deterministic Model C';
  END IF;

  IF v_complete_def NOT ILIKE '%round(%v_correct_count%v_wrong_count / 4.0%2%'
     OR v_complete_def ILIKE '%GREATEST(%v_net_score%' THEN
    RAISE EXCEPTION 'formal scoring contract changed';
  END IF;

  v_plan_def := pg_get_functiondef('public.generate_daily_plan(character varying)'::regprocedure);
  IF v_plan_def NOT ILIKE '%search_path%public%pg_temp%'
     OR v_plan_def NOT ILIKE '%v_today%Europe/Istanbul%'
     OR v_plan_def NOT ILIKE '%v_tomorrow_start%'
     OR v_plan_def NOT ILIKE '%next_review_at < v_tomorrow_start%'
     OR v_plan_def NOT ILIKE '%v_weak_limit := GREATEST(1, 25 - (6 - v_error_count))%'
     OR v_plan_def NOT ILIKE '%INTERVAL ''45 days''%'
     OR v_plan_def NOT ILIKE '%LIMIT 10%'
     OR v_plan_def NOT ILIKE '%v_free_ids := v_final_ids[1:10]%'
     OR v_plan_def NOT ILIKE '%daily_plan_locked_questions%' THEN
    RAISE EXCEPTION 'generate_daily_plan live algorithm/day patch mismatch';
  END IF;

  IF has_function_privilege('authenticated', 'public.generate_daily_plan(character varying)', 'EXECUTE') THEN
    RAISE EXCEPTION 'legacy generate_daily_plan must remain closed to authenticated';
  END IF;
END;
$$;

-- Helper transition smoke test. Uses one existing profile/user and one eligible
-- question, but every mutation is rolled back at the end of this file.
DO $$
DECLARE
  v_user_id UUID;
  v_question_id UUID;
  v_exam_type VARCHAR(20);
  v_before_stage3_due TIMESTAMPTZ;
  v_row RECORD;
BEGIN
  SELECT p.id, UPPER(BTRIM(qee.exam_type)), qee.question_id
  INTO v_user_id, v_exam_type, v_question_id
  FROM public.profiles p
  CROSS JOIN LATERAL (
    SELECT qee.exam_type, qee.question_id
    FROM public.question_exam_eligibility qee
    JOIN public.questions q ON q.id = qee.question_id
    WHERE UPPER(BTRIM(qee.exam_type)) IN ('DKAB', 'DHBT', 'MBSTS')
      AND q.is_active = TRUE
    ORDER BY qee.question_id
    LIMIT 1
  ) qee
  WHERE p.id IS NOT NULL
  LIMIT 1;

  IF v_user_id IS NULL OR v_question_id IS NULL THEN
    RAISE NOTICE 'leitner runtime smoke skipped: no profile/eligible question fixture';
    RETURN;
  END IF;

  INSERT INTO public.error_notebook (
    user_id, exam_type, question_id, stage, next_review_at,
    is_resolved, consecutive_correct, updated_at
  ) VALUES (
    v_user_id, v_exam_type, v_question_id, 1,
    NOW() - INTERVAL '1 day', FALSE, 0, NOW()
  )
  ON CONFLICT (user_id, exam_type, question_id)
  DO UPDATE SET
    stage = 1,
    next_review_at = NOW() - INTERVAL '1 day',
    is_resolved = FALSE,
    consecutive_correct = 0,
    updated_at = NOW();

  PERFORM public.transition_error_notebook_internal(
    v_user_id, v_exam_type, v_question_id, 'LEITNER_CORRECT'
  );

  SELECT stage, consecutive_correct, is_resolved
  INTO v_row
  FROM public.error_notebook
  WHERE user_id = v_user_id AND exam_type = v_exam_type AND question_id = v_question_id;

  IF v_row.stage <> 2 OR v_row.consecutive_correct <> 1 OR v_row.is_resolved THEN
    RAISE EXCEPTION 'stage1 -> stage2 transition failed';
  END IF;

  UPDATE public.error_notebook
  SET next_review_at = NOW() - INTERVAL '1 day'
  WHERE user_id = v_user_id AND exam_type = v_exam_type AND question_id = v_question_id;

  PERFORM public.transition_error_notebook_internal(
    v_user_id, v_exam_type, v_question_id, 'LEITNER_CORRECT'
  );

  UPDATE public.error_notebook
  SET next_review_at = NOW() - INTERVAL '1 day'
  WHERE user_id = v_user_id AND exam_type = v_exam_type AND question_id = v_question_id
  RETURNING next_review_at INTO v_before_stage3_due;

  PERFORM public.transition_error_notebook_internal(
    v_user_id, v_exam_type, v_question_id, 'LEITNER_CORRECT'
  );

  SELECT stage, consecutive_correct, is_resolved, next_review_at
  INTO v_row
  FROM public.error_notebook
  WHERE user_id = v_user_id AND exam_type = v_exam_type AND question_id = v_question_id;

  IF v_row.stage <> 3 OR v_row.consecutive_correct <> 3 OR NOT v_row.is_resolved
     OR v_row.next_review_at IS DISTINCT FROM v_before_stage3_due THEN
    RAISE EXCEPTION 'stage3 resolution/preserved next_review_at failed';
  END IF;

  PERFORM public.transition_error_notebook_internal(
    v_user_id, v_exam_type, v_question_id, 'EXTERNAL_WRONG'
  );

  SELECT stage, consecutive_correct, is_resolved
  INTO v_row
  FROM public.error_notebook
  WHERE user_id = v_user_id AND exam_type = v_exam_type AND question_id = v_question_id;

  IF v_row.stage <> 1 OR v_row.consecutive_correct <> 0 OR v_row.is_resolved THEN
    RAISE EXCEPTION 'EXTERNAL_WRONG reset/reopen failed';
  END IF;

  UPDATE public.error_notebook
  SET next_review_at =
    ((NOW() AT TIME ZONE 'Europe/Istanbul')::DATE + 2)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul'
  WHERE user_id = v_user_id AND exam_type = v_exam_type AND question_id = v_question_id;

  PERFORM public.transition_error_notebook_internal(
    v_user_id, v_exam_type, v_question_id, 'DUE_REVIEW_CORRECT'
  );

  SELECT stage INTO v_row
  FROM public.error_notebook
  WHERE user_id = v_user_id AND exam_type = v_exam_type AND question_id = v_question_id;

  IF v_row.stage <> 1 THEN
    RAISE EXCEPTION 'future DUE_REVIEW_CORRECT must be NOOP';
  END IF;
END;
$$;

ROLLBACK;

SELECT 'leitner_model_c_phase1_verify: PASS' AS result;
