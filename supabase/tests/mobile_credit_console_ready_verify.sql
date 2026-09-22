-- TEOSFER Android one-time credit purchase / RevenueCat verification.
-- Run after 20260915160000_mobile_credit_console_ready.sql.
-- Mutation checks execute inside exception subtransactions and roll back.

CREATE TEMP TABLE IF NOT EXISTS mobile_credit_console_ready_results (
  test_name TEXT NOT NULL,
  status TEXT NOT NULL,
  detail TEXT NOT NULL
) ON COMMIT PRESERVE ROWS;
DELETE FROM mobile_credit_console_ready_results;

-- 1) Client roles must not write the provider ledger or execute fulfillment.
DO $$
DECLARE
  v_bad_exec INTEGER;
  v_bad_write INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_bad_exec
  FROM information_schema.role_routine_grants
  WHERE specific_schema = 'public'
    AND routine_name = 'apply_revenuecat_credit_event'
    AND grantee IN ('PUBLIC', 'anon', 'authenticated');

  SELECT COUNT(*) INTO v_bad_write
  FROM information_schema.role_table_grants
  WHERE table_schema = 'public'
    AND table_name = 'revenuecat_credit_purchases'
    AND grantee IN ('PUBLIC', 'anon', 'authenticated')
    AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE');

  INSERT INTO mobile_credit_console_ready_results VALUES (
    'authority_grants',
    CASE WHEN v_bad_exec = 0 AND v_bad_write = 0 THEN 'PASS' ELSE 'FAIL' END,
    format('bad_client_execute=%s, bad_client_table_writes=%s', v_bad_exec, v_bad_write)
  );
END;
$$;

-- 2) Purchase grants exactly once, uses server catalog amount and active Premium
--    bonus, and a second provider event for the same original transaction cannot
--    grant a second time.
DO $$
DECLARE
  v_user UUID;
  v_package_id TEXT;
  v_base INTEGER;
  v_bonus_pct INTEGER := 0;
  v_expected INTEGER;
  v_before INTEGER;
  v_after INTEGER;
  v_after_duplicate INTEGER;
  v_tx_before INTEGER;
  v_tx_after INTEGER;
  v_original TEXT := 'rc-credit-original-' || gen_random_uuid()::TEXT;
  v_transaction TEXT := 'rc-credit-transaction-' || gen_random_uuid()::TEXT;
  v_ok BOOLEAN := FALSE;
  v_detail TEXT := '';
BEGIN
  SELECT p.id INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at NULLS LAST, p.id
  LIMIT 1;

  SELECT cp.id::TEXT, cp.credits::INTEGER
  INTO v_package_id, v_base
  FROM public.credit_packages cp
  WHERE COALESCE(cp.credits, 0) > 0
  ORDER BY cp.credits, cp.id
  LIMIT 1;

  IF v_user IS NULL OR v_package_id IS NULL THEN
    INSERT INTO mobile_credit_console_ready_results VALUES (
      'purchase_idempotency', 'SKIP', 'No profile/auth user or credit package available'
    );
    RETURN;
  END IF;

  BEGIN
    SELECT credits INTO v_before FROM public.profiles WHERE id = v_user;
    SELECT COUNT(*) INTO v_tx_before
    FROM public.credit_transactions WHERE user_id = v_user;

    SELECT COALESCE(MAX(GREATEST(COALESCE(
      ps.credit_bonus_percentage_snapshot,
      pp.credit_bonus_percentage,
      0
    ), 0)), 0)
    INTO v_bonus_pct
    FROM public.premium_subscriptions ps
    JOIN public.premium_plans pp ON pp.id = ps.plan_id
    WHERE ps.user_id = v_user
      AND ps.ends_at IS NOT NULL
      AND ps.ends_at > NOW()
      AND LOWER(COALESCE(ps.status, 'active'))
          NOT IN ('expired', 'refunded', 'revoked', 'inactive');

    v_expected := v_base + FLOOR(v_base * v_bonus_pct::NUMERIC / 100)::INTEGER;

    PERFORM public.apply_revenuecat_credit_event(
      'rc-credit-event-1-' || gen_random_uuid()::TEXT,
      v_user,
      'NON_RENEWING_PURCHASE',
      'test.play.credit.product',
      v_package_id,
      v_original,
      v_transaction,
      NOW(),
      NOW()
    );
    SELECT credits INTO v_after FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_credit_event(
      'rc-credit-event-2-' || gen_random_uuid()::TEXT,
      v_user,
      'NON_RENEWING_PURCHASE',
      'test.play.credit.product',
      v_package_id,
      v_original,
      v_transaction,
      NOW() + INTERVAL '1 second',
      NOW()
    );
    SELECT credits INTO v_after_duplicate FROM public.profiles WHERE id = v_user;
    SELECT COUNT(*) INTO v_tx_after
    FROM public.credit_transactions WHERE user_id = v_user;

    v_ok :=
      v_after - v_before = v_expected
      AND v_after_duplicate = v_after
      AND v_tx_after - v_tx_before = 1;
    v_detail := format(
      'expected_delta=%s, actual_delta=%s, duplicate_unchanged=%s, ledger_delta=%s',
      v_expected,
      v_after - v_before,
      v_after_duplicate = v_after,
      v_tx_after - v_tx_before
    );

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN
      NULL;
    WHEN OTHERS THEN
      v_ok := FALSE;
      v_detail := SQLERRM;
  END;

  INSERT INTO mobile_credit_console_ready_results VALUES (
    'purchase_idempotency',
    CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
    v_detail
  );
END;
$$;

-- 3) Original transaction ownership is immutable across users.
DO $$
DECLARE
  v_user1 UUID;
  v_user2 UUID;
  v_package_id TEXT;
  v_original TEXT := 'rc-credit-owner-' || gen_random_uuid()::TEXT;
  v_rejected BOOLEAN := FALSE;
  v_detail TEXT := '';
BEGIN
  SELECT p.id INTO v_user1
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.id
  LIMIT 1;

  SELECT p.id INTO v_user2
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE p.id IS DISTINCT FROM v_user1
  ORDER BY p.id
  LIMIT 1;

  SELECT cp.id::TEXT INTO v_package_id
  FROM public.credit_packages cp
  WHERE COALESCE(cp.credits, 0) > 0
  ORDER BY cp.credits, cp.id
  LIMIT 1;

  IF v_user1 IS NULL OR v_user2 IS NULL OR v_user1 = v_user2 OR v_package_id IS NULL THEN
    INSERT INTO mobile_credit_console_ready_results VALUES (
      'wrong_user_claim', 'SKIP', 'Two profile/auth users and a credit package are required'
    );
    RETURN;
  END IF;

  BEGIN
    PERFORM public.apply_revenuecat_credit_event(
      'rc-credit-owner-event-1-' || gen_random_uuid()::TEXT,
      v_user1, 'NON_RENEWING_PURCHASE', 'test.play.credit.owner',
      v_package_id, v_original, 'owner-tx-1-' || gen_random_uuid()::TEXT,
      NOW(), NOW()
    );

    BEGIN
      PERFORM public.apply_revenuecat_credit_event(
        'rc-credit-owner-event-2-' || gen_random_uuid()::TEXT,
        v_user2, 'NON_RENEWING_PURCHASE', 'test.play.credit.owner',
        v_package_id, v_original, 'owner-tx-2-' || gen_random_uuid()::TEXT,
        NOW() + INTERVAL '1 second', NOW()
      );
    EXCEPTION WHEN OTHERS THEN
      v_rejected := TRUE;
    END;

    v_detail := format('wrong_user_rejected=%s', v_rejected);
    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN NULL;
    WHEN OTHERS THEN
      v_rejected := FALSE;
      v_detail := SQLERRM;
  END;

  INSERT INTO mobile_credit_console_ready_results VALUES (
    'wrong_user_claim',
    CASE WHEN v_rejected THEN 'PASS' ELSE 'FAIL' END,
    v_detail
  );
END;
$$;

-- 4) Refund/cancellation reverses at most the still-available granted amount and
--    duplicate refund events cannot create a second reversal.
DO $$
DECLARE
  v_user UUID;
  v_package_id TEXT;
  v_before INTEGER;
  v_after_purchase INTEGER;
  v_after_refund INTEGER;
  v_after_duplicate INTEGER;
  v_original TEXT := 'rc-credit-refund-' || gen_random_uuid()::TEXT;
  v_ok BOOLEAN := FALSE;
  v_detail TEXT := '';
BEGIN
  SELECT p.id INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at NULLS LAST, p.id
  LIMIT 1;

  SELECT cp.id::TEXT INTO v_package_id
  FROM public.credit_packages cp
  WHERE COALESCE(cp.credits, 0) > 0
  ORDER BY cp.credits, cp.id
  LIMIT 1;

  IF v_user IS NULL OR v_package_id IS NULL THEN
    INSERT INTO mobile_credit_console_ready_results VALUES (
      'refund_idempotency', 'SKIP', 'No profile/auth user or credit package available'
    );
    RETURN;
  END IF;

  BEGIN
    SELECT credits INTO v_before FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_credit_event(
      'rc-credit-refund-buy-' || gen_random_uuid()::TEXT,
      v_user, 'NON_RENEWING_PURCHASE', 'test.play.credit.refund',
      v_package_id, v_original, 'refund-buy-tx-' || gen_random_uuid()::TEXT,
      NOW(), NOW()
    );
    SELECT credits INTO v_after_purchase FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_credit_event(
      'rc-credit-refund-1-' || gen_random_uuid()::TEXT,
      v_user, 'CANCELLATION', 'test.play.credit.refund',
      v_package_id, v_original, 'refund-tx-1-' || gen_random_uuid()::TEXT,
      NOW() + INTERVAL '1 second', NOW()
    );
    SELECT credits INTO v_after_refund FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_credit_event(
      'rc-credit-refund-2-' || gen_random_uuid()::TEXT,
      v_user, 'CANCELLATION', 'test.play.credit.refund',
      v_package_id, v_original, 'refund-tx-2-' || gen_random_uuid()::TEXT,
      NOW() + INTERVAL '2 seconds', NOW()
    );
    SELECT credits INTO v_after_duplicate FROM public.profiles WHERE id = v_user;

    v_ok := v_after_purchase > v_before
      AND v_after_refund = v_before
      AND v_after_duplicate = v_after_refund;
    v_detail := format(
      'before=%s, after_purchase=%s, after_refund=%s, duplicate_unchanged=%s',
      v_before, v_after_purchase, v_after_refund,
      v_after_duplicate = v_after_refund
    );

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN NULL;
    WHEN OTHERS THEN
      v_ok := FALSE;
      v_detail := SQLERRM;
  END;

  INSERT INTO mobile_credit_console_ready_results VALUES (
    'refund_idempotency',
    CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
    v_detail
  );
END;
$$;

-- 5) A refund/cancellation arriving before the purchase creates a tombstone; an
--    out-of-order purchase for that original transaction must never grant credits.
DO $$
DECLARE
  v_user UUID;
  v_package_id TEXT;
  v_before INTEGER;
  v_after INTEGER;
  v_original TEXT := 'rc-credit-ooo-' || gen_random_uuid()::TEXT;
  v_ok BOOLEAN := FALSE;
  v_detail TEXT := '';
BEGIN
  SELECT p.id INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at NULLS LAST, p.id
  LIMIT 1;

  SELECT cp.id::TEXT INTO v_package_id
  FROM public.credit_packages cp
  WHERE COALESCE(cp.credits, 0) > 0
  ORDER BY cp.credits, cp.id
  LIMIT 1;

  IF v_user IS NULL OR v_package_id IS NULL THEN
    INSERT INTO mobile_credit_console_ready_results VALUES (
      'refund_before_purchase', 'SKIP', 'No profile/auth user or credit package available'
    );
    RETURN;
  END IF;

  BEGIN
    SELECT credits INTO v_before FROM public.profiles WHERE id = v_user;

    PERFORM public.apply_revenuecat_credit_event(
      'rc-credit-ooo-refund-' || gen_random_uuid()::TEXT,
      v_user, 'REFUND', 'test.play.credit.ooo',
      v_package_id, v_original, 'ooo-refund-tx-' || gen_random_uuid()::TEXT,
      NOW(), NOW()
    );

    PERFORM public.apply_revenuecat_credit_event(
      'rc-credit-ooo-buy-' || gen_random_uuid()::TEXT,
      v_user, 'NON_RENEWING_PURCHASE', 'test.play.credit.ooo',
      v_package_id, v_original, 'ooo-buy-tx-' || gen_random_uuid()::TEXT,
      NOW() - INTERVAL '1 second', NOW() - INTERVAL '1 second'
    );

    SELECT credits INTO v_after FROM public.profiles WHERE id = v_user;
    v_ok := v_after = v_before;
    v_detail := format('balance_unchanged=%s', v_ok);

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = '__ROLLBACK_TEST__';
  EXCEPTION
    WHEN SQLSTATE 'ZX001' THEN NULL;
    WHEN OTHERS THEN
      v_ok := FALSE;
      v_detail := SQLERRM;
  END;

  INSERT INTO mobile_credit_console_ready_results VALUES (
    'refund_before_purchase',
    CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
    v_detail
  );
END;
$$;

SELECT * FROM mobile_credit_console_ready_results ORDER BY test_name;
