-- TEOSFER Security Hardening A
-- Production-applied on 2026-09-17 and synchronized back into repository history.
-- Scope: ACL tightening + immutable function search_path only.
-- No data mutation, no DROP/TRUNCATE, no table/policy change.
-- Legacy-only functions are hardened when present and safely skipped on fresh installs
-- where those historical functions do not exist.

DO $hardening$
BEGIN
  -- 1) Remove anonymous/public EXECUTE from RPCs that require a signed-in caller.
  IF to_regprocedure('public.activate_matched_duel(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.activate_matched_duel(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.activate_matched_duel(uuid) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.admin_bulk_import_questions(jsonb)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.admin_bulk_import_questions(jsonb) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.admin_bulk_import_questions(jsonb) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.cancel_waiting_duel(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.cancel_waiting_duel(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.cancel_waiting_duel(uuid) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.complete_duel_rewarded_ad(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.complete_duel_rewarded_ad(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.complete_duel_rewarded_ad(uuid) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.create_admin_question(text,uuid,text,text,jsonb,character varying,text,text,text[])') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.create_admin_question(text, uuid, text, text, jsonb, character varying, text, text, text[]) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.create_admin_question(text, uuid, text, text, jsonb, character varying, text, text, text[]) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.forfeit_duel(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.forfeit_duel(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.forfeit_duel(uuid) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.get_duel_leaderboard(integer)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.get_duel_leaderboard(integer) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_duel_leaderboard(integer) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.start_duel_rewarded_ad()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.start_duel_rewarded_ad() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.start_duel_rewarded_ad() TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.submit_exam_attempt(text,uuid[],jsonb,text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.submit_exam_attempt(text, uuid[], jsonb, text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.submit_exam_attempt(text, uuid[], jsonb, text) TO authenticated, service_role;
  END IF;

  -- 2) Internal/read-only blueprint helper: no direct client execution.
  IF to_regprocedure('public.check_blueprint_question_availability(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.check_blueprint_question_availability(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.check_blueprint_question_availability(uuid) TO service_role;
  END IF;

  -- 3) Pin search_path on functions reported by Security Advisor.
  IF to_regprocedure('public.handle_new_user()') IS NOT NULL THEN
    ALTER FUNCTION public.handle_new_user() SET search_path = public, pg_temp;
  END IF;
  IF to_regprocedure('public.normalize_question_text(text)') IS NOT NULL THEN
    ALTER FUNCTION public.normalize_question_text(text) SET search_path = public, pg_temp;
  END IF;
  IF to_regprocedure('public.questions_set_normalized_text()') IS NOT NULL THEN
    ALTER FUNCTION public.questions_set_normalized_text() SET search_path = public, pg_temp;
  END IF;
  IF to_regprocedure('public.set_exam_tests_updated_at()') IS NOT NULL THEN
    ALTER FUNCTION public.set_exam_tests_updated_at() SET search_path = public, pg_temp;
  END IF;
  IF to_regprocedure('public.add_user_credits(uuid,integer,text)') IS NOT NULL THEN
    ALTER FUNCTION public.add_user_credits(uuid, integer, text) SET search_path = public, pg_temp;
  END IF;
  IF to_regprocedure('public.add_user_credits(uuid,integer,text,text)') IS NOT NULL THEN
    ALTER FUNCTION public.add_user_credits(uuid, integer, text, text) SET search_path = public, pg_temp;
  END IF;
END
$hardening$;
