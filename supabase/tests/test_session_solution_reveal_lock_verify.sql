-- TEOSFER test-session solution reveal lock verifier.
-- Designed to run in a transaction and roll back all fixtures.
BEGIN;

DO $verify$
DECLARE
  v_save_def text;
  v_content_def text;
  v_col_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema='public'
      AND table_name='question_attempts'
      AND column_name='solution_revealed_at'
      AND data_type='timestamp with time zone'
  ) INTO v_col_exists;

  IF NOT v_col_exists THEN
    RAISE EXCEPTION 'solution_revealed_at column missing';
  END IF;

  SELECT lower(pg_get_functiondef(to_regprocedure('public.save_question_answer(uuid,uuid,text)')))
  INTO v_save_def;

  SELECT lower(pg_get_functiondef(to_regprocedure('public.get_test_session_content(uuid,uuid)')))
  INTO v_content_def;

  IF v_save_def IS NULL OR position('solution_revealed_at' in v_save_def)=0
     OR position('for update' in v_save_def)=0 THEN
    RAISE EXCEPTION 'save_question_answer solution lock missing';
  END IF;

  IF position('''is_correct''' in v_save_def) > 0
     OR position('''correct_answer''' in v_save_def) > 0 THEN
    RAISE EXCEPTION 'save_question_answer response leaks correctness';
  END IF;

  IF v_content_def IS NULL OR position('solution_revealed_at' in v_content_def)=0
     OR position('for update' in v_content_def)=0 THEN
    RAISE EXCEPTION 'get_test_session_content solution lock missing';
  END IF;

  IF has_function_privilege('anon',to_regprocedure('public.save_question_answer(uuid,uuid,text)'),'EXECUTE')
     OR has_function_privilege('public',to_regprocedure('public.save_question_answer(uuid,uuid,text)'),'EXECUTE') THEN
    RAISE EXCEPTION 'save_question_answer anon/PUBLIC execute unexpectedly enabled';
  END IF;

  IF has_function_privilege('anon',to_regprocedure('public.get_test_session_content(uuid,uuid)'),'EXECUTE')
     OR has_function_privilege('public',to_regprocedure('public.get_test_session_content(uuid,uuid)'),'EXECUTE') THEN
    RAISE EXCEPTION 'get_test_session_content anon/PUBLIC execute unexpectedly enabled';
  END IF;

  IF NOT has_function_privilege('authenticated',to_regprocedure('public.save_question_answer(uuid,uuid,text)'),'EXECUTE')
     OR NOT has_function_privilege('authenticated',to_regprocedure('public.get_test_session_content(uuid,uuid)'),'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated execute missing';
  END IF;

  RAISE NOTICE 'TEST_SESSION_SOLUTION_REVEAL_LOCK_VERIFY | passed=true';
END
$verify$;

ROLLBACK;
