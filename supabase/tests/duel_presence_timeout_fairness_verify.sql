-- Regression verifier for 20260918070804_duel_presence_timeout_fairness_hardening
-- Intended to be executed against a disposable/test database or inside an outer rollback transaction.

DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef('public.advance_duel_timeouts(uuid)'::regprocedure)
  INTO v_def;

  IF v_def NOT ILIKE '%v_p1_stale AND v_p2_stale%' THEN
    RAISE EXCEPTION 'advance_duel_timeouts missing both-stale fairness branch';
  END IF;

  IF v_def NOT ILIKE '%player_one_last_seen_at = v_now%'
     OR v_def NOT ILIKE '%player_two_last_seen_at = v_now%' THEN
    RAISE EXCEPTION 'advance_duel_timeouts missing caller presence refresh';
  END IF;

  IF has_function_privilege('anon', 'public.advance_duel_timeouts(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute advance_duel_timeouts';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.advance_duel_timeouts(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must execute advance_duel_timeouts';
  END IF;

  IF NOT has_function_privilege('service_role', 'public.advance_duel_timeouts(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role must execute advance_duel_timeouts';
  END IF;
END;
$$;
