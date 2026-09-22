-- Security Hardening B-Legacy
-- Scope: remove client EXECUTE from unused legacy SECURITY DEFINER RPCs when they exist.
-- No function body changes, no data mutation, no destructive schema operation, no policy/table changes.

DO $hardening$
BEGIN
  IF to_regprocedure('public.admin_delete_exam_test(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.admin_delete_exam_test(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.admin_delete_exam_test(uuid) TO service_role;
  END IF;

  IF to_regprocedure('public.admin_set_exam_test_status(uuid,boolean)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.admin_set_exam_test_status(uuid, boolean) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.admin_set_exam_test_status(uuid, boolean) TO service_role;
  END IF;

  IF to_regprocedure('public.create_admin_question(text,uuid,text,text,jsonb,character varying,text,text,text[])') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.create_admin_question(text, uuid, text, text, jsonb, character varying, text, text, text[]) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.create_admin_question(text, uuid, text, text, jsonb, character varying, text, text, text[]) TO service_role;
  END IF;

  IF to_regprocedure('public.finish_duel_reward(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.finish_duel_reward(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.finish_duel_reward(uuid) TO service_role;
  END IF;

  IF to_regprocedure('public.get_active_session_questions(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.get_active_session_questions(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.get_active_session_questions(uuid) TO service_role;
  END IF;

  IF to_regprocedure('public.get_duel_state(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.get_duel_state(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.get_duel_state(uuid) TO service_role;
  END IF;

  IF to_regprocedure('public.require_active_premium()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.require_active_premium() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.require_active_premium() TO service_role;
  END IF;
END
$hardening$;
