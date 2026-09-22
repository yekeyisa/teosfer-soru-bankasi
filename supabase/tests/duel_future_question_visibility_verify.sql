DO $verify$
DECLARE
  v_definition text;
BEGIN
  SELECT lower(pg_get_functiondef(p.oid))
  INTO v_definition
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname='public'
    AND p.oid = to_regprocedure('public.get_duel_questions(uuid)');

  IF v_definition IS NULL THEN
    RAISE EXCEPTION 'get_duel_questions(uuid) missing';
  END IF;

  IF v_definition NOT LIKE '%v_status in (''waiting'', ''matched'', ''cancelled'')%' THEN
    RAISE EXCEPTION 'pre-active/cancelled duel question suppression missing';
  END IF;

  IF v_definition NOT LIKE '%dq.order_no <= greatest(coalesce(v_current_question, 1), 1)%' THEN
    RAISE EXCEPTION 'future-question visibility bound missing';
  END IF;

  IF v_definition NOT LIKE '%v_status = ''finished''%' THEN
    RAISE EXCEPTION 'finished duel full-review branch missing';
  END IF;

  IF has_function_privilege('anon','public.get_duel_questions(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute get_duel_questions';
  END IF;

  IF NOT has_function_privilege('authenticated','public.get_duel_questions(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must execute get_duel_questions';
  END IF;
END
$verify$;

SELECT 'DUEL_FUTURE_QUESTION_VISIBILITY_VERIFY' AS check_name, TRUE AS passed;
