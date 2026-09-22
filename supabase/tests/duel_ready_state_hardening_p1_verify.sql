-- TEOSFER Duel Ready-State Hardening P1 verification.
-- This verifier is data-independent and suitable for a fresh replay database.

DO $verify$
DECLARE
  v_activate text;
  v_prepare text;
BEGIN
  SELECT lower(pg_get_functiondef(p.oid))
  INTO v_activate
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.oid = to_regprocedure('public.activate_matched_duel(uuid)');

  IF v_activate IS NULL THEN
    RAISE EXCEPTION 'activate_matched_duel(uuid) missing';
  END IF;

  IF v_activate NOT LIKE '%for update%' THEN
    RAISE EXCEPTION 'activate_matched_duel must serialize readiness with FOR UPDATE';
  END IF;

  IF v_activate NOT LIKE '%player_one_last_seen_at >= v_ready_cutoff%'
     OR v_activate NOT LIKE '%player_two_last_seen_at >= v_ready_cutoff%' THEN
    RAISE EXCEPTION 'human duel activation is missing two-sided fresh readiness checks';
  END IF;

  IF v_activate NOT LIKE '%opponent_type = ''system''%'
     OR v_activate NOT LIKE '%opponent_type = ''human''%' THEN
    RAISE EXCEPTION 'system/human readiness branches missing';
  END IF;

  IF v_activate LIKE '%v_duel.player_one_id is not null and v_duel.player_two_id is not null%' THEN
    RAISE EXCEPTION 'legacy player-id-only activation condition still present';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.activate_matched_duel(uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.activate_matched_duel(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'activate_matched_duel ACL mismatch';
  END IF;

  SELECT lower(pg_get_functiondef(p.oid))
  INTO v_prepare
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.oid = to_regprocedure('public.prepare_duel_timestamps()');

  IF v_prepare IS NULL THEN
    RAISE EXCEPTION 'prepare_duel_timestamps() missing';
  END IF;

  IF v_prepare NOT LIKE '%new.player_one_last_seen_at := null%'
     OR v_prepare NOT LIKE '%new.player_two_last_seen_at := null%' THEN
    RAISE EXCEPTION 'matched transition does not clear inherited readiness';
  END IF;

  IF v_prepare LIKE '%if new.player_one_last_seen_at is null then%'
     OR v_prepare LIKE '%if new.player_two_id is not null and new.player_two_last_seen_at is null then%' THEN
    RAISE EXCEPTION 'active transition still fabricates presence timestamps';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_prepare_duel_timestamps'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'trg_prepare_duel_timestamps missing';
  END IF;
END
$verify$;
