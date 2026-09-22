-- Regression verifier for 20260918073500_test_session_first_answer_integrity_hardening
DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef('public.save_question_answer(uuid,uuid,text)'::regprocedure)
  INTO v_def;

  IF v_def NOT ILIKE '%FROM public.test_sessions ts%FOR UPDATE%' THEN
    RAISE EXCEPTION 'save_question_answer must row-lock the owning test_session';
  END IF;

  IF v_def NOT ILIKE '%FROM public.question_attempts qa%already_answered%' THEN
    RAISE EXCEPTION 'save_question_answer must preserve an existing first answer';
  END IF;

  IF v_def NOT ILIKE '%ON CONFLICT (test_session_id, question_id) DO NOTHING%' THEN
    RAISE EXCEPTION 'save_question_answer must use first-write-wins conflict handling';
  END IF;

  IF v_def ILIKE '%DO UPDATE%user_answer%' THEN
    RAISE EXCEPTION 'save_question_answer must not overwrite an existing answer';
  END IF;

  IF has_function_privilege('anon', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE')
     OR has_function_privilege('public', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/PUBLIC must not execute save_question_answer';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated/service_role must execute save_question_answer';
  END IF;
END;
$$;
