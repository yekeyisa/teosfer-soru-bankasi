-- TEOSFER final security hardening verification.
-- Run after 20260915170000_final_security_hardening.sql.

CREATE TEMP TABLE IF NOT EXISTS final_security_hardening_results (
  test_name TEXT NOT NULL,
  status TEXT NOT NULL,
  detail TEXT NOT NULL
) ON COMMIT PRESERVE ROWS;
DELETE FROM final_security_hardening_results;

-- 1) The authority trigger must exist and explicitly protect role in addition
--    to credits/is_premium.
DO $$
DECLARE
  v_trigger_count INTEGER;
  v_definition TEXT;
  v_ok BOOLEAN;
BEGIN
  SELECT COUNT(*)
  INTO v_trigger_count
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'profiles'
    AND t.tgname = 'profiles_authority_columns_guard'
    AND NOT t.tgisinternal;

  SELECT pg_get_functiondef(p.oid)
  INTO v_definition
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'guard_profile_authority_columns'
  ORDER BY p.oid DESC
  LIMIT 1;

  v_ok := v_trigger_count = 1
    AND COALESCE(v_definition, '') ILIKE '%NEW.role IS DISTINCT FROM OLD.role%'
    AND COALESCE(v_definition, '') ILIKE '%NEW.credits IS DISTINCT FROM OLD.credits%'
    AND COALESCE(v_definition, '') ILIKE '%NEW.is_premium IS DISTINCT FROM OLD.is_premium%';

  INSERT INTO final_security_hardening_results VALUES (
    'profile_authority_trigger',
    CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
    format('trigger_count=%s, role_guard=%s', v_trigger_count,
      COALESCE(v_definition, '') ILIKE '%NEW.role IS DISTINCT FROM OLD.role%')
  );
END;
$$;

-- 2) No client role may write provider/commerce authority ledgers or execute
--    their fulfillment/settlement RPCs.
DO $$
DECLARE
  v_bad_exec INTEGER;
  v_bad_write INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_bad_exec
  FROM information_schema.role_routine_grants
  WHERE specific_schema = 'public'
    AND routine_name IN (
      'settle_iyzico_commerce_order',
      'apply_revenuecat_subscription_event',
      'apply_revenuecat_subscription_event_v2',
      'apply_revenuecat_credit_event',
      'grant_due_premium_credits',
      'refresh_user_premium',
      'sync_expired_premium_subscriptions',
      'spend_user_credits'
    )
    AND grantee IN ('PUBLIC', 'anon', 'authenticated');

  SELECT COUNT(*) INTO v_bad_write
  FROM information_schema.role_table_grants
  WHERE table_schema = 'public'
    AND table_name IN (
      'commerce_orders',
      'commerce_provider_events',
      'premium_entitlements',
      'premium_credit_grants',
      'revenuecat_credit_purchases',
      'credit_transactions',
      'purchases',
      'premium_subscriptions'
    )
    AND grantee IN ('PUBLIC', 'anon', 'authenticated')
    AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE');

  INSERT INTO final_security_hardening_results VALUES (
    'commerce_authority_grants',
    CASE WHEN v_bad_exec = 0 AND v_bad_write = 0 THEN 'PASS' ELSE 'FAIL' END,
    format('bad_client_execute=%s, bad_client_table_writes=%s', v_bad_exec, v_bad_write)
  );
END;
$$;

TABLE final_security_hardening_results;
