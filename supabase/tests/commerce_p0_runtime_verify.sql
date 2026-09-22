-- TEOSFER Commerce / Premium P0 runtime verification
-- Safe live-DB verification: all mutation tests run inside PL/pgSQL exception
-- subtransactions and deliberately roll themselves back. Only a TEMP result table
-- survives for this SQL Editor session. No commerce/order/credit/subscription test
-- data is committed.
--
-- Run after:
--   20260915130000_commerce_authority_foundation.sql
--   20260915133000_commerce_authority_pass2.sql
--   20260915140000_premium_annual_value_strategy.sql

DROP TABLE IF EXISTS commerce_p0_runtime_results;
CREATE TEMP TABLE commerce_p0_runtime_results (
  test_name TEXT NOT NULL,
  status TEXT NOT NULL,
  detail TEXT NOT NULL
) ON COMMIT PRESERVE ROWS;

-- ---------------------------------------------------------------------------
-- 1) Client roles must not execute sensitive commerce RPCs or write ledgers.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_bad_exec INTEGER;
  v_bad_legacy_service INTEGER;
  v_bad_table_write INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO v_bad_exec
  FROM information_schema.role_routine_grants
  WHERE specific_schema = 'public'
    AND routine_name IN (
      'settle_iyzico_commerce_order',
      'apply_revenuecat_subscription_event',
      'grant_due_premium_credits',
      'refresh_user_premium',
      'sync_expired_premium_subscriptions',
      'spend_user_credits'
    )
    AND grantee IN ('PUBLIC', 'anon', 'authenticated');

  SELECT COUNT(*)
  INTO v_bad_legacy_service
  FROM information_schema.role_routine_grants
  WHERE specific_schema = 'public'
    AND routine_name IN ('complete_credit_purchase', 'complete_premium_purchase')
    AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role');

  SELECT COUNT(*)
  INTO v_bad_table_write
  FROM information_schema.role_table_grants
  WHERE table_schema = 'public'
    AND table_name IN (
      'commerce_orders',
      'commerce_provider_events',
      'premium_entitlements',
      'premium_credit_grants',
      'credit_transactions',
      'purchases',
      'premium_subscriptions'
    )
    AND grantee IN ('PUBLIC', 'anon', 'authenticated')
    AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE');

  INSERT INTO commerce_p0_runtime_results(test_name, status, detail)
  VALUES (
    'authority_grants',
    CASE WHEN v_bad_exec = 0 AND v_bad_legacy_service = 0 AND v_bad_table_write = 0
      THEN 'PASS' ELSE 'FAIL' END,
    format(
      'bad_sensitive_execute=%s, bad_legacy_service_execute=%s, bad_client_table_writes=%s',
      v_bad_exec, v_bad_legacy_service, v_bad_table_write
    )
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 2) Credit settlement: exact allocation, same-order idempotency, cross-order
--    payment-id replay rejection. Entire test rolls back deliberately.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_user UUID;
  v_before INTEGER;
  v_after_first INTEGER;
  v_after_duplicate INTEGER;
  v_after_cross_replay INTEGER;
  v_bonus_percentage INTEGER := 0;
  v_expected_delta INTEGER;
  v_order_id UUID := gen_random_uuid();
  v_order2_id UUID := gen_random_uuid();
  v_token TEXT := 'p0-credit-token-' || gen_random_uuid()::TEXT;
  v_token2 TEXT := 'p0-credit-token2-' || gen_random_uuid()::TEXT;
  v_payment TEXT := 'p0-credit-payment-' || gen_random_uuid()::TEXT;
  v_result_first JSONB;
  v_result_duplicate JSONB;
  v_tx_before INTEGER;
  v_tx_after INTEGER;
  v_purchase_count INTEGER;
  v_cross_rejected BOOLEAN := FALSE;
  v_cross_status TEXT;
  v_cross_payment TEXT;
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
    INSERT INTO commerce_p0_runtime_results VALUES (
      'credit_settlement_replay', 'SKIP', 'No profile/auth.users pair available'
    );
    RETURN;
  END IF;

  BEGIN
    SELECT credits INTO v_before FROM public.profiles WHERE id = v_user;
    SELECT COUNT(*) INTO v_tx_before
    FROM public.credit_transactions WHERE user_id = v_user;

    SELECT COALESCE(
      MAX(
        GREATEST(
          COALESCE(
            ps.credit_bonus_percentage_snapshot,
            pp.credit_bonus_percentage,
            0
          ),
          0
        )
      ),
      0
    )
    INTO v_bonus_percentage
    FROM public.premium_subscriptions ps
    JOIN public.premium_plans pp ON pp.id = ps.plan_id
    WHERE ps.user_id = v_user
      AND ps.ends_at IS NOT NULL
      AND ps.ends_at > NOW()
      AND LOWER(COALESCE(ps.status, 'active'))
          NOT IN ('expired', 'refunded', 'revoked', 'inactive');

    v_expected_delta := 100 + FLOOR(100 * v_bonus_percentage::NUMERIC / 100)::INTEGER;

    INSERT INTO public.commerce_orders(
      id, user_id, order_kind, product_id, amount, currency,
      provider, provider_token, status
    ) VALUES (
      v_order_id, v_user, 'credit', 'pkg_100', 49.90, 'TRY',
      'iyzico', v_token, 'initiated'
    );

    v_result_first := public.settle_iyzico_commerce_order(
      v_order_id, v_token, v_payment, 49.90, 'TRY', 'credit'
    );
    SELECT credits INTO v_after_first FROM public.profiles WHERE id = v_user;

    v_result_duplicate := public.settle_iyzico_commerce_order(
      v_order_id, v_token, v_payment, 49.90, 'TRY', 'credit'
    );
    SELECT credits INTO v_after_duplicate FROM public.profiles WHERE id = v_user;

    SELECT COUNT(*) INTO v_tx_after
    FROM public.credit_transactions WHERE user_id = v_user;

    SELECT COUNT(*) INTO v_purchase_count
    FROM public.purchases
    WHERE provider_payment_id = v_payment;

    INSERT INTO public.commerce_orders(
      id, user_id, order_kind, product_id, amount, currency,
      provider, provider_token, status
    ) VALUES (
      v_order2_id, v_user, 'credit', 'pkg_100', 49.90, 'TRY',
      'iyzico', v_token2, 'initiated'
    );

    BEGIN
      PERFORM public.settle_iyzico_commerce_order(
        v_order2_id, v_token2, v_payment, 49.90, 'TRY', 'credit'
      );
    EXCEPTION WHEN OTHERS THEN
      v_cross_rejected := TRUE;
    END;

    SELECT status, provider_payment_id
    INTO v_cross_status, v_cross_payment
    FROM public.commerce_orders
    WHERE id = v_order2_id;

    SELECT credits INTO v_after_cross_replay
    FROM public.profiles WHERE id = v_user;

    v_ok :=
      COALESCE((v_result_first ->> 'already_processed')::BOOLEAN, FALSE) = FALSE
      AND COALESCE((v_result_duplicate ->> 'already_processed')::BOOLEAN, FALSE) = TRUE
      AND v_after_first - v_before = v_expected_delta
      AND v_after_duplicate = v_after_first
      AND v_after_cross_replay = v_after_first
      AND v_tx_after - v_tx_before = 1
      AND v_purchase_count = 1
      AND v_cross_rejected
      AND v_cross_status = 'initiated'
      AND v_cross_payment IS NULL;

    v_detail := format(
      'expected_delta=%s, actual_delta=%s, bonus_pct=%s, duplicate_unchanged=%s, cross_replay_rejected=%s',
      v_expected_delta,
      v_after_first - v_before,
      v_bonus_percentage,
      (v_after_duplicate = v_after_first),
      v_cross_rejected
    );

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'credit_settlement_replay',
        CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
        v_detail
      );
    WHEN OTHERS THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'credit_settlement_replay', 'FAIL', 'unexpected: ' || SQLERRM
      );
  END;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3) Failed settlement must roll back processing/payment binding and credits.
--    We deliberately use a non-existent package so failure happens AFTER the
--    order was tentatively moved to processing inside the RPC.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_user UUID;
  v_before INTEGER;
  v_after INTEGER;
  v_order_id UUID := gen_random_uuid();
  v_token TEXT := 'p0-rollback-token-' || gen_random_uuid()::TEXT;
  v_payment TEXT := 'p0-rollback-payment-' || gen_random_uuid()::TEXT;
  v_rejected BOOLEAN := FALSE;
  v_status TEXT;
  v_bound_payment TEXT;
  v_ok BOOLEAN := FALSE;
BEGIN
  SELECT p.id INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_user IS NULL THEN
    INSERT INTO commerce_p0_runtime_results VALUES (
      'settlement_failure_rollback', 'SKIP', 'No profile/auth.users pair available'
    );
    RETURN;
  END IF;

  BEGIN
    SELECT credits INTO v_before FROM public.profiles WHERE id = v_user;

    INSERT INTO public.commerce_orders(
      id, user_id, order_kind, product_id, amount, currency,
      provider, provider_token, status
    ) VALUES (
      v_order_id, v_user, 'credit', '__p0_missing_package__', 1.23, 'TRY',
      'iyzico', v_token, 'initiated'
    );

    BEGIN
      PERFORM public.settle_iyzico_commerce_order(
        v_order_id, v_token, v_payment, 1.23, 'TRY', 'credit'
      );
    EXCEPTION WHEN OTHERS THEN
      v_rejected := TRUE;
    END;

    SELECT status, provider_payment_id
    INTO v_status, v_bound_payment
    FROM public.commerce_orders WHERE id = v_order_id;

    SELECT credits INTO v_after FROM public.profiles WHERE id = v_user;

    v_ok := v_rejected
      AND v_status = 'initiated'
      AND v_bound_payment IS NULL
      AND v_after = v_before;

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'settlement_failure_rollback',
        CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
        format(
          'rejected=%s, order_status=%s, payment_binding_is_null=%s, balance_unchanged=%s',
          v_rejected, v_status, (v_bound_payment IS NULL), (v_after = v_before)
        )
      );
    WHEN OTHERS THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'settlement_failure_rollback', 'FAIL', 'unexpected: ' || SQLERRM
      );
  END;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4) Annual Premium settlement: 12-month snapshot, only period-0 150 credits,
--    same-order replay idempotency, and grant function idempotency.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_user UUID;
  v_order_id UUID := gen_random_uuid();
  v_token TEXT := 'p0-annual-token-' || gen_random_uuid()::TEXT;
  v_payment TEXT := 'p0-annual-payment-' || gen_random_uuid()::TEXT;
  v_result_first JSONB;
  v_result_duplicate JSONB;
  v_grant_result JSONB;
  v_sub_id UUID;
  v_started TIMESTAMPTZ;
  v_ends TIMESTAMPTZ;
  v_monthly_snapshot INTEGER;
  v_pct_snapshot INTEGER;
  v_duration_snapshot INTEGER;
  v_period0_count INTEGER;
  v_period0_credits INTEGER;
  v_sub_count INTEGER;
  v_balance_after_first INTEGER;
  v_balance_after_duplicate INTEGER;
  v_profile_premium BOOLEAN;
  v_ok BOOLEAN := FALSE;
  v_detail TEXT := '';
BEGIN
  SELECT p.id INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_user IS NULL THEN
    INSERT INTO commerce_p0_runtime_results VALUES (
      'annual_premium_settlement', 'SKIP', 'No profile/auth.users pair available'
    );
    RETURN;
  END IF;

  BEGIN
    INSERT INTO public.commerce_orders(
      id, user_id, order_kind, product_id, amount, currency,
      provider, provider_token, status
    ) VALUES (
      v_order_id, v_user, 'premium', 'premium_annual', 1599.90, 'TRY',
      'iyzico', v_token, 'initiated'
    );

    v_result_first := public.settle_iyzico_commerce_order(
      v_order_id, v_token, v_payment, 1599.90, 'TRY', 'premium'
    );

    SELECT
      id, started_at, ends_at,
      monthly_bonus_credits_snapshot,
      credit_bonus_percentage_snapshot,
      duration_months_snapshot
    INTO
      v_sub_id, v_started, v_ends,
      v_monthly_snapshot, v_pct_snapshot, v_duration_snapshot
    FROM public.premium_subscriptions
    WHERE provider_payment_id = v_payment
    ORDER BY created_at DESC
    LIMIT 1;

    SELECT COUNT(*), COALESCE(MAX(credits), 0)
    INTO v_period0_count, v_period0_credits
    FROM public.premium_credit_grants
    WHERE subscription_id = v_sub_id
      AND period_index = 0;

    SELECT credits INTO v_balance_after_first
    FROM public.profiles WHERE id = v_user;

    v_result_duplicate := public.settle_iyzico_commerce_order(
      v_order_id, v_token, v_payment, 1599.90, 'TRY', 'premium'
    );

    SELECT credits INTO v_balance_after_duplicate
    FROM public.profiles WHERE id = v_user;

    v_grant_result := public.grant_due_premium_credits(v_user);

    SELECT COUNT(*) INTO v_sub_count
    FROM public.premium_subscriptions
    WHERE provider_payment_id = v_payment;

    SELECT is_premium INTO v_profile_premium
    FROM public.profiles WHERE id = v_user;

    v_ok :=
      COALESCE((v_result_first ->> 'already_processed')::BOOLEAN, FALSE) = FALSE
      AND COALESCE((v_result_duplicate ->> 'already_processed')::BOOLEAN, FALSE) = TRUE
      AND v_sub_id IS NOT NULL
      AND v_monthly_snapshot = 150
      AND v_pct_snapshot = 15
      AND v_duration_snapshot = 12
      AND v_ends = v_started + make_interval(months => 12)
      AND v_period0_count = 1
      AND v_period0_credits = 150
      AND v_sub_count = 1
      AND v_balance_after_duplicate = v_balance_after_first
      AND COALESCE((v_grant_result ->> 'grants_created')::INTEGER, -1) = 0
      AND v_profile_premium IS TRUE;

    v_detail := format(
      'duration=%s, monthly_snapshot=%s, pct_snapshot=%s, period0_count=%s, period0_credits=%s, duplicate_unchanged=%s, grant_recheck_created=%s',
      v_duration_snapshot,
      v_monthly_snapshot,
      v_pct_snapshot,
      v_period0_count,
      v_period0_credits,
      (v_balance_after_duplicate = v_balance_after_first),
      (v_grant_result ->> 'grants_created')
    );

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'annual_premium_settlement',
        CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
        v_detail
      );
    WHEN OTHERS THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'annual_premium_settlement', 'FAIL', 'unexpected: ' || SQLERRM
      );
  END;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5) RevenueCat duplicate + out-of-order event handling and cross-provider OR.
--    A temporary web subscription is created inside the rollback-only block so
--    an expired mobile entitlement must NOT clear overall Premium.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_user UUID;
  v_web_payment TEXT := 'p0-web-provider-' || gen_random_uuid()::TEXT;
  v_txn TEXT := 'p0-rc-txn-' || gen_random_uuid()::TEXT;
  v_event_initial TEXT := 'p0-rc-initial-' || gen_random_uuid()::TEXT;
  v_event_stale TEXT := 'p0-rc-stale-' || gen_random_uuid()::TEXT;
  v_event_expire TEXT := 'p0-rc-expire-' || gen_random_uuid()::TEXT;
  v_initial JSONB;
  v_duplicate JSONB;
  v_stale JSONB;
  v_expire JSONB;
  v_status TEXT;
  v_profile_premium BOOLEAN;
  v_event_count INTEGER;
  v_ok BOOLEAN := FALSE;
  v_detail TEXT := '';
BEGIN
  SELECT p.id INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_user IS NULL THEN
    INSERT INTO commerce_p0_runtime_results VALUES (
      'revenuecat_lifecycle_ordering', 'SKIP', 'No profile/auth.users pair available'
    );
    RETURN;
  END IF;

  BEGIN
    INSERT INTO public.premium_subscriptions(
      user_id, plan_id, payment_provider, provider_payment_id,
      status, started_at, ends_at, auto_renew,
      monthly_bonus_credits_snapshot,
      credit_bonus_percentage_snapshot,
      duration_months_snapshot
    ) VALUES (
      v_user, 'premium_monthly', 'iyzico', v_web_payment,
      'active', NOW(), NOW() + INTERVAL '1 month', FALSE,
      150, 15, 1
    );

    PERFORM public.refresh_user_premium(v_user);

    v_initial := public.apply_revenuecat_subscription_event(
      v_event_initial,
      v_user,
      'INITIAL_PURCHASE',
      'p0.android.monthly',
      'premium',
      v_txn,
      NOW() + INTERVAL '30 days',
      NOW() - INTERVAL '10 minutes'
    );

    v_duplicate := public.apply_revenuecat_subscription_event(
      v_event_initial,
      v_user,
      'INITIAL_PURCHASE',
      'p0.android.monthly',
      'premium',
      v_txn,
      NOW() + INTERVAL '30 days',
      NOW() - INTERVAL '10 minutes'
    );

    v_stale := public.apply_revenuecat_subscription_event(
      v_event_stale,
      v_user,
      'CANCELLATION',
      'p0.android.monthly',
      'premium',
      v_txn,
      NOW() + INTERVAL '30 days',
      NOW() - INTERVAL '20 minutes'
    );

    v_expire := public.apply_revenuecat_subscription_event(
      v_event_expire,
      v_user,
      'EXPIRATION',
      'p0.android.monthly',
      'premium',
      v_txn,
      NOW() - INTERVAL '1 second',
      NOW() + INTERVAL '1 minute'
    );

    SELECT status INTO v_status
    FROM public.premium_entitlements
    WHERE provider = 'revenuecat'
      AND original_transaction_id = v_txn;

    SELECT is_premium INTO v_profile_premium
    FROM public.profiles WHERE id = v_user;

    SELECT COUNT(*) INTO v_event_count
    FROM public.commerce_provider_events
    WHERE provider = 'revenuecat'
      AND provider_event_id IN (v_event_initial, v_event_stale, v_event_expire);

    v_ok :=
      COALESCE((v_initial ->> 'duplicate')::BOOLEAN, TRUE) = FALSE
      AND COALESCE((v_duplicate ->> 'duplicate')::BOOLEAN, FALSE) = TRUE
      AND COALESCE((v_stale ->> 'stale_event')::BOOLEAN, FALSE) = TRUE
      AND v_status = 'expired'
      AND v_profile_premium IS TRUE
      AND v_event_count = 3;

    v_detail := format(
      'duplicate=%s, stale_event=%s, final_mobile_status=%s, web_keeps_overall_premium=%s, unique_events=%s',
      (v_duplicate ->> 'duplicate'),
      (v_stale ->> 'stale_event'),
      v_status,
      v_profile_premium,
      v_event_count
    );

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'revenuecat_lifecycle_ordering',
        CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
        v_detail
      );
    WHEN OTHERS THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'revenuecat_lifecycle_ordering', 'FAIL', 'unexpected: ' || SQLERRM
      );
  END;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6) RevenueCat original transaction must not be claimable by another user.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_user1 UUID;
  v_user2 UUID;
  v_txn TEXT := 'p0-rc-owner-txn-' || gen_random_uuid()::TEXT;
  v_rejected BOOLEAN := FALSE;
  v_ok BOOLEAN := FALSE;
BEGIN
  SELECT p.id INTO v_user1
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at, p.id
  LIMIT 1;

  SELECT p.id INTO v_user2
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE p.id IS DISTINCT FROM v_user1
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_user1 IS NULL OR v_user2 IS NULL THEN
    INSERT INTO commerce_p0_runtime_results VALUES (
      'revenuecat_wrong_user_claim', 'SKIP', 'Requires at least two users'
    );
    RETURN;
  END IF;

  BEGIN
    PERFORM public.apply_revenuecat_subscription_event(
      'p0-owner-initial-' || gen_random_uuid()::TEXT,
      v_user1,
      'INITIAL_PURCHASE',
      'p0.android.annual',
      'premium',
      v_txn,
      NOW() + INTERVAL '1 year',
      NOW()
    );

    BEGIN
      PERFORM public.apply_revenuecat_subscription_event(
        'p0-owner-claim-' || gen_random_uuid()::TEXT,
        v_user2,
        'RENEWAL',
        'p0.android.annual',
        'premium',
        v_txn,
        NOW() + INTERVAL '1 year',
        NOW() + INTERVAL '1 minute'
      );
    EXCEPTION WHEN OTHERS THEN
      v_rejected := TRUE;
    END;

    v_ok := v_rejected;

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'revenuecat_wrong_user_claim',
        CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
        'different-user claim rejected=' || v_rejected::TEXT
      );
    WHEN OTHERS THEN
      INSERT INTO commerce_p0_runtime_results VALUES (
        'revenuecat_wrong_user_claim', 'FAIL', 'unexpected: ' || SQLERRM
      );
  END;
END;
$$;

SELECT test_name, status, detail
FROM commerce_p0_runtime_results
ORDER BY test_name;
