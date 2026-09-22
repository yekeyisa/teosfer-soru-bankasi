DO $verify$
DECLARE
  v_forfeit text;
  v_reward text;
BEGIN
  SELECT lower(pg_get_functiondef(p.oid))
  INTO v_forfeit
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.oid = to_regprocedure('public.forfeit_duel(uuid)');

  IF v_forfeit IS NULL THEN
    RAISE EXCEPTION 'forfeit_duel(uuid) missing';
  END IF;

  IF v_forfeit NOT LIKE '%v_opponent_type%'
     OR v_forfeit NOT LIKE '%v_winner_side := ''system''%'
     OR v_forfeit NOT LIKE '%winner_side = v_winner_side%'
  THEN
    RAISE EXCEPTION 'system forfeit is not persisted as winner_side=system';
  END IF;

  IF v_forfeit NOT LIKE '%for update%' THEN
    RAISE EXCEPTION 'forfeit_duel must serialize duel settlement with FOR UPDATE';
  END IF;

  IF has_function_privilege('anon', 'public.forfeit_duel(uuid)', 'EXECUTE')
     OR has_function_privilege('public', 'public.forfeit_duel(uuid)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.forfeit_duel(uuid)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.forfeit_duel(uuid)', 'EXECUTE')
  THEN
    RAISE EXCEPTION 'forfeit_duel ACL mismatch';
  END IF;

  SELECT lower(pg_get_functiondef(p.oid))
  INTO v_reward
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.oid = to_regprocedure('public.finish_duel_reward_authoritative(uuid)');

  IF v_reward IS NULL THEN
    RAISE EXCEPTION 'finish_duel_reward_authoritative(uuid) missing';
  END IF;

  IF v_reward NOT LIKE '%when ''system'' then 0.0%'
     OR v_reward NOT LIKE '%v_reward1 := 0%'
     OR v_reward NOT LIKE '%v_outcome1 := ''loss''%'
  THEN
    RAISE EXCEPTION 'system-loss reward path is incomplete';
  END IF;
END
$verify$;

SELECT 'SYSTEM_FORFEIT_REWARD_INTEGRITY_VERIFY' AS check_name, true AS passed;
