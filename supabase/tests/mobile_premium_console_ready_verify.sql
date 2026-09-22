-- TEOSFER mobile Premium / Console-ready runtime verification
-- Run only AFTER:
--   20260915150000_mobile_premium_console_ready.sql
--
-- Every mutation test runs inside a deliberate PL/pgSQL exception
-- subtransaction and rolls itself back. Only this TEMP result table remains for
-- the SQL Editor session.

CREATE TEMP TABLE mobile_premium_console_ready_results (
  test_name TEXT NOT NULL,
  status TEXT NOT NULL,
  detail TEXT NOT NULL
) ON COMMIT PRESERVE ROWS;

-- ---------------------------------------------------------------------------
-- 1) New normalization RPC and entitlement/subscription ledgers stay client-closed.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_bad_execute INTEGER := 0;
  v_bad_table_write INTEGER := 0;
BEGIN
  SELECT COUNT(*)
  INTO v_bad_execute
  FROM information_schema.role_routine_grants
  WHERE specific_schema = 'public'
    AND routine_name = 'apply_revenuecat_subscription_event_v2'
    AND grantee IN ('PUBLIC', 'anon', 'authenticated');

  SELECT COUNT(*)
  INTO v_bad_table_write
  FROM information_schema.role_table_grants
  WHERE table_schema = 'public'
    AND table_name IN (
      'premium_entitlements',
      'premium_subscriptions',
      'premium_credit_grants'
    )
    AND grantee IN ('PUBLIC', 'anon', 'authenticated')
    AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE');

  INSERT INTO mobile_premium_console_ready_results(test_name, status, detail)
  VALUES (
    'mobile_authority_grants',
    CASE WHEN v_bad_execute = 0 AND v_bad_table_write = 0
      THEN 'PASS' ELSE 'FAIL' END,
    format(
      'bad_v2_execute=%s, bad_client_table_writes=%s',
      v_bad_execute,
      v_bad_table_write
    )
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 2) Monthly auto-renew: each RevenueCat billing transaction becomes one shared
--    subscription period. Initial + renewal = exactly 2 x 150 credits. Duplicate
--    webhook IDs never create another row or another grant.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_user UUID;
  v_original_tx TEXT := 'console-ready-original-' || gen_random_uuid()::TEXT;
  v_tx1 TEXT := 'console-ready-monthly-tx1-' || gen_random_uuid()::TEXT;
  v_tx2 TEXT := 'console-ready-monthly-tx2-' || gen_random_uuid()::TEXT;
  v_product TEXT := 'console-ready-monthly-product-' || gen_random_uuid()::TEXT;
  v_event1 TEXT := 'console-ready-initial-' || gen_random_uuid()::TEXT;
  v_event2 TEXT := 'console-ready-renewal-' || gen_random_uuid()::TEXT;
  v_period1_start TIMESTAMPTZ := NOW() - INTERVAL '1 month';
  v_period2_start TIMESTAMPTZ := NOW();
  v_before INTEGER;
  v_after_initial INTEGER;
  v_after_duplicate INTEGER;
  v_after_renewal INTEGER;
  v_after_renewal_duplicate INTEGER;
  v_sub_count INTEGER;
  v_grant_count INTEGER;
  v_grant_total INTEGER;
  v_entitlement_plan TEXT;
  v_entitlement_monthly INTEGER;
  v_entitlement_pct INTEGER;
  v_bad_snapshot_count INTEGER;
  v_ok BOOLEAN := FALSE;
  v_detail TEXT := '';
BEGIN
  SELECT p.id
  INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_user IS NULL THEN
    INSERT INTO mobile_premium_console_ready_results VALUES (
      'revenuecat_monthly_renewal', 'SKIP', 'No profile/auth.users pair available'
    );
    RETURN;
  END IF;

  BEGIN
    SELECT credits INTO v_before FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_subscription_event_v2(
      v_event1,
      v_user,
      'INITIAL_PURCHASE',
      v_product,
      'premium_monthly',
      'premium',
      v_original_tx,
      v_tx1,
      v_period1_start + INTERVAL '1 month',
      v_period1_start,
      v_period1_start
    );

    SELECT credits INTO v_after_initial FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_subscription_event_v2(
      v_event1,
      v_user,
      'INITIAL_PURCHASE',
      v_product,
      'premium_monthly',
      'premium',
      v_original_tx,
      v_tx1,
      v_period1_start + INTERVAL '1 month',
      v_period1_start,
      v_period1_start
    );
    SELECT credits INTO v_after_duplicate FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_subscription_event_v2(
      v_event2,
      v_user,
      'RENEWAL',
      v_product,
      'premium_monthly',
      'premium',
      v_original_tx,
      v_tx2,
      v_period2_start + INTERVAL '1 month',
      v_period2_start,
      v_period2_start
    );
    SELECT credits INTO v_after_renewal FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_subscription_event_v2(
      v_event2,
      v_user,
      'RENEWAL',
      v_product,
      'premium_monthly',
      'premium',
      v_original_tx,
      v_tx2,
      v_period2_start + INTERVAL '1 month',
      v_period2_start,
      v_period2_start
    );
    SELECT credits INTO v_after_renewal_duplicate
    FROM public.profiles WHERE id = v_user;

    SELECT
      plan_id,
      monthly_bonus_credits_snapshot,
      credit_bonus_percentage_snapshot
    INTO
      v_entitlement_plan,
      v_entitlement_monthly,
      v_entitlement_pct
    FROM public.premium_entitlements
    WHERE provider = 'revenuecat'
      AND original_transaction_id = v_original_tx;

    SELECT COUNT(*)
    INTO v_sub_count
    FROM public.premium_subscriptions
    WHERE payment_provider = 'revenuecat'
      AND provider_original_transaction_id = v_original_tx;

    SELECT COUNT(*)
    INTO v_bad_snapshot_count
    FROM public.premium_subscriptions
    WHERE payment_provider = 'revenuecat'
      AND provider_original_transaction_id = v_original_tx
      AND (
        plan_id <> 'premium_monthly'
        OR monthly_bonus_credits_snapshot <> 150
        OR credit_bonus_percentage_snapshot <> 15
        OR duration_months_snapshot <> 1
      );

    SELECT COUNT(*), COALESCE(SUM(pcg.credits), 0)
    INTO v_grant_count, v_grant_total
    FROM public.premium_credit_grants pcg
    JOIN public.premium_subscriptions ps ON ps.id = pcg.subscription_id
    WHERE ps.payment_provider = 'revenuecat'
      AND ps.provider_original_transaction_id = v_original_tx;

    v_ok :=
      v_after_initial - v_before = 150
      AND v_after_duplicate = v_after_initial
      AND v_after_renewal - v_after_initial = 150
      AND v_after_renewal_duplicate = v_after_renewal
      AND v_entitlement_plan = 'premium_monthly'
      AND v_entitlement_monthly = 150
      AND v_entitlement_pct = 15
      AND v_sub_count = 2
      AND v_bad_snapshot_count = 0
      AND v_grant_count = 2
      AND v_grant_total = 300;

    v_detail := format(
      'initial_delta=%s, renewal_delta=%s, duplicate_initial_unchanged=%s, duplicate_renewal_unchanged=%s, billing_period_rows=%s, grants=%s, grant_total=%s',
      v_after_initial - v_before,
      v_after_renewal - v_after_initial,
      (v_after_duplicate = v_after_initial),
      (v_after_renewal_duplicate = v_after_renewal),
      v_sub_count,
      v_grant_count,
      v_grant_total
    );

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      INSERT INTO mobile_premium_console_ready_results VALUES (
        'revenuecat_monthly_renewal',
        CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
        v_detail
      );
    WHEN OTHERS THEN
      INSERT INTO mobile_premium_console_ready_results VALUES (
        'revenuecat_monthly_renewal', 'FAIL', 'unexpected: ' || SQLERRM
      );
  END;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3) Mobile annual purchase uses the same 12-month / 150-per-month / 15% benefit
--    snapshot and does NOT front-load 1,800 credits.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_user UUID;
  v_original_tx TEXT := 'console-ready-annual-original-' || gen_random_uuid()::TEXT;
  v_tx TEXT := 'console-ready-annual-tx-' || gen_random_uuid()::TEXT;
  v_event TEXT := 'console-ready-annual-event-' || gen_random_uuid()::TEXT;
  v_started TIMESTAMPTZ := NOW();
  v_before INTEGER;
  v_after INTEGER;
  v_duration INTEGER;
  v_monthly INTEGER;
  v_pct INTEGER;
  v_grants INTEGER;
  v_grant_total INTEGER;
  v_ok BOOLEAN := FALSE;
  v_detail TEXT := '';
BEGIN
  SELECT p.id
  INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_user IS NULL THEN
    INSERT INTO mobile_premium_console_ready_results VALUES (
      'revenuecat_annual_installments', 'SKIP', 'No profile/auth.users pair available'
    );
    RETURN;
  END IF;

  BEGIN
    SELECT credits INTO v_before FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_subscription_event_v2(
      v_event,
      v_user,
      'INITIAL_PURCHASE',
      'console-ready-annual-product',
      'premium_annual',
      'premium',
      v_original_tx,
      v_tx,
      v_started + INTERVAL '12 months',
      v_started,
      v_started
    );

    SELECT credits INTO v_after FROM public.profiles WHERE id = v_user;

    SELECT
      duration_months_snapshot,
      monthly_bonus_credits_snapshot,
      credit_bonus_percentage_snapshot
    INTO v_duration, v_monthly, v_pct
    FROM public.premium_subscriptions
    WHERE payment_provider = 'revenuecat'
      AND provider_subscription_id = v_tx;

    SELECT COUNT(*), COALESCE(SUM(pcg.credits), 0)
    INTO v_grants, v_grant_total
    FROM public.premium_credit_grants pcg
    JOIN public.premium_subscriptions ps ON ps.id = pcg.subscription_id
    WHERE ps.payment_provider = 'revenuecat'
      AND ps.provider_subscription_id = v_tx;

    v_ok :=
      v_after - v_before = 150
      AND v_duration = 12
      AND v_monthly = 150
      AND v_pct = 15
      AND v_grants = 1
      AND v_grant_total = 150;

    v_detail := format(
      'initial_delta=%s, duration=%s, monthly_snapshot=%s, pct_snapshot=%s, grant_count=%s, grant_total=%s',
      v_after - v_before,
      v_duration,
      v_monthly,
      v_pct,
      v_grants,
      v_grant_total
    );

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      INSERT INTO mobile_premium_console_ready_results VALUES (
        'revenuecat_annual_installments',
        CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
        v_detail
      );
    WHEN OTHERS THEN
      INSERT INTO mobile_premium_console_ready_results VALUES (
        'revenuecat_annual_installments', 'FAIL', 'unexpected: ' || SQLERRM
      );
  END;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4) A server product mapping cannot point at a missing/inactive Premium plan.
-- Validation happens before the underlying provider event is applied.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_user UUID;
  v_event TEXT := 'console-ready-bad-plan-' || gen_random_uuid()::TEXT;
  v_original_tx TEXT := 'console-ready-bad-plan-original-' || gen_random_uuid()::TEXT;
  v_tx TEXT := 'console-ready-bad-plan-tx-' || gen_random_uuid()::TEXT;
  v_rejected BOOLEAN := FALSE;
  v_entitlement_count INTEGER := 0;
  v_event_count INTEGER := 0;
  v_ok BOOLEAN := FALSE;
BEGIN
  SELECT p.id
  INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_user IS NULL THEN
    INSERT INTO mobile_premium_console_ready_results VALUES (
      'unknown_plan_rejected', 'SKIP', 'No profile/auth.users pair available'
    );
    RETURN;
  END IF;

  BEGIN
    BEGIN
      PERFORM public.apply_revenuecat_subscription_event_v2(
        v_event,
        v_user,
        'INITIAL_PURCHASE',
        'console-ready-unknown-product',
        '__missing_plan__',
        'premium',
        v_original_tx,
        v_tx,
        NOW() + INTERVAL '1 month',
        NOW(),
        NOW()
      );
    EXCEPTION WHEN OTHERS THEN
      v_rejected := TRUE;
    END;

    SELECT COUNT(*) INTO v_entitlement_count
    FROM public.premium_entitlements
    WHERE provider = 'revenuecat'
      AND original_transaction_id = v_original_tx;

    SELECT COUNT(*) INTO v_event_count
    FROM public.commerce_provider_events
    WHERE provider = 'revenuecat'
      AND provider_event_id = v_event;

    v_ok := v_rejected
      AND v_entitlement_count = 0
      AND v_event_count = 0;

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      INSERT INTO mobile_premium_console_ready_results VALUES (
        'unknown_plan_rejected',
        CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
        format(
          'rejected=%s, entitlement_rows=%s, provider_event_rows=%s',
          v_rejected,
          v_entitlement_count,
          v_event_count
        )
      );
    WHEN OTHERS THEN
      INSERT INTO mobile_premium_console_ready_results VALUES (
        'unknown_plan_rejected', 'FAIL', 'unexpected: ' || SQLERRM
      );
  END;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5) One RevenueCat original transaction chain cannot be claimed by another user.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_user1 UUID;
  v_user2 UUID;
  v_original_tx TEXT := 'console-ready-owner-original-' || gen_random_uuid()::TEXT;
  v_tx1 TEXT := 'console-ready-owner-tx1-' || gen_random_uuid()::TEXT;
  v_tx2 TEXT := 'console-ready-owner-tx2-' || gen_random_uuid()::TEXT;
  v_product TEXT := 'console-ready-owner-product-' || gen_random_uuid()::TEXT;
  v_rejected BOOLEAN := FALSE;
  v_owner UUID;
  v_ok BOOLEAN := FALSE;
BEGIN
  SELECT p.id
  INTO v_user1
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at, p.id
  LIMIT 1;

  SELECT p.id
  INTO v_user2
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE p.id IS DISTINCT FROM v_user1
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_user1 IS NULL OR v_user2 IS NULL THEN
    INSERT INTO mobile_premium_console_ready_results VALUES (
      'mobile_wrong_user_claim', 'SKIP', 'At least two profile/auth.users pairs are required'
    );
    RETURN;
  END IF;

  BEGIN
    PERFORM public.apply_revenuecat_subscription_event_v2(
      'console-ready-owner-event1-' || gen_random_uuid()::TEXT,
      v_user1,
      'INITIAL_PURCHASE',
      v_product,
      'premium_monthly',
      'premium',
      v_original_tx,
      v_tx1,
      NOW() + INTERVAL '1 month',
      NOW(),
      NOW()
    );

    BEGIN
      PERFORM public.apply_revenuecat_subscription_event_v2(
        'console-ready-owner-event2-' || gen_random_uuid()::TEXT,
        v_user2,
        'RENEWAL',
        v_product,
        'premium_monthly',
        'premium',
        v_original_tx,
        v_tx2,
        NOW() + INTERVAL '2 months',
        NOW() + INTERVAL '1 day',
        NOW() + INTERVAL '1 day'
      );
    EXCEPTION WHEN OTHERS THEN
      v_rejected := TRUE;
    END;

    SELECT user_id INTO v_owner
    FROM public.premium_entitlements
    WHERE provider = 'revenuecat'
      AND original_transaction_id = v_original_tx;

    v_ok := v_rejected AND v_owner = v_user1;

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      INSERT INTO mobile_premium_console_ready_results VALUES (
        'mobile_wrong_user_claim',
        CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
        format(
          'different_user_rejected=%s, owner_preserved=%s',
          v_rejected,
          (v_owner = v_user1)
        )
      );
    WHEN OTHERS THEN
      INSERT INTO mobile_premium_console_ready_results VALUES (
        'mobile_wrong_user_claim', 'FAIL', 'unexpected: ' || SQLERRM
      );
  END;
END;
$$;

SELECT test_name, status, detail
FROM mobile_premium_console_ready_results
ORDER BY test_name;
