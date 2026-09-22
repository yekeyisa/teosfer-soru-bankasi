-- TEOSFER Security Hardening B-P0
-- Production-applied on 2026-09-17 and synchronized back into repository history.
-- Scope: close the legacy submit_exam_attempt answer-key bypass surface.
-- No data mutation, no DROP, no function body change.
-- The legacy function is hardened when present and safely skipped on fresh installs
-- where that historical function does not exist.

DO $hardening$
BEGIN
  IF to_regprocedure('public.submit_exam_attempt(text,uuid[],jsonb,text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.submit_exam_attempt(text, uuid[], jsonb, text)
      FROM PUBLIC, anon, authenticated;

    GRANT EXECUTE ON FUNCTION public.submit_exam_attempt(text, uuid[], jsonb, text)
      TO service_role;
  END IF;
END
$hardening$;
