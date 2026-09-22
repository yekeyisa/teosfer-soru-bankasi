-- Regression verifier for 20260918071742_test_session_answer_completion_lock_hardening
DO $$
DECLARE
  v_save_def text;
  v_complete_def text;
BEGIN
  SELECT pg_get_functiondef('public.save_question_answer(uuid,uuid,text)'::regprocedure)
  INTO v_save_def;

  SELECT pg_get_functiondef('public.complete_test_session(uuid)'::regprocedure)
  INTO v_complete_def;

  IF v_save_def NOT ILIKE '%FROM public.test_sessions ts%FOR UPDATE%' THEN
    RAISE EXCEPTION 'save_question_answer must row-lock the owning test_session';
  END IF;

  IF v_complete_def NOT ILIKE '%FROM public.test_sessions%FOR UPDATE%' THEN
    RAISE EXCEPTION 'complete_test_session must row-lock the owning test_session';
  END IF;

  IF has_function_privilege('anon', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE')
     OR has_function_privilege('public', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/PUBLIC must not execute save_question_answer';
  END IF;

  IF has_function_privilege('anon', 'public.complete_test_session(uuid)', 'EXECUTE')
     OR has_function_privilege('public', 'public.complete_test_session(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/PUBLIC must not execute complete_test_session';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated/service_role must execute save_question_answer';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.complete_test_session(uuid)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.complete_test_session(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated/service_role must execute complete_test_session';
  END IF;
END;
$$;
