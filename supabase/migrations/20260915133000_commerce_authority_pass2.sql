BEGIN;

-- ---------------------------------------------------------------------------
-- TEOSFER commerce authority P0 / pass 2
-- Additive / non-destructive migration.
-- Goals:
--   * Iyzico allocation + ledger + entitlement + order settlement in ONE tx.
--   * Old purchase-completion RPCs no longer callable by service_role.
--   * Premium expiry sync respects BOTH web and RevenueCat entitlements.
--   * RevenueCat webhook state is monotonic under duplicate/out-of-order events.
--   * Existing user-facing tables remain readable, but sensitive writes are denied.
-- ---------------------------------------------------------------------------

ALTER TABLE public.premium_plans
  ADD COLUMN IF NOT EXISTS duration_months INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public.premium_entitlements
  ADD COLUMN IF NOT EXISTS last_event_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_event_rank INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_event_id TEXT;

ALTER TABLE public.commerce_provider_events
  ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ;

-- Existing app pages may SELECT these tables directly. Keep SELECT behavior intact,
-- but remove direct client write authority from financial/entitlement ledgers.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.credit_transactions
  FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.purchases
  FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.premium_subscriptions
  FROM PUBLIC, anon, authenticated;

-- Central Premium cache. A provider can never turn Premium off while another
-- provider still has a valid entitlement.
CREATE OR REPLACE FUNCTION public.refresh_user_premium(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_mobile_active BOOLEAN := FALSE;
  v_web_active BOOLEAN := FALSE;
  v_is_premium BOOLEAN := FALSE;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'user_id zorunludur';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.premium_entitlements pe
    WHERE pe.user_id = p_user_id
      AND pe.status IN ('active', 'cancelled', 'grace_period', 'billing_issue')
      AND pe.revoked_at IS NULL
      AND pe.expires_at IS NOT NULL
      AND pe.expires_at > NOW()
  ) INTO v_mobile_active;

  SELECT EXISTS (
    SELECT 1
    FROM public.premium_subscriptions ps
    WHERE ps.user_id = p_user_id
      AND ps.ends_at IS NOT NULL
      AND ps.ends_at > NOW()
      AND LOWER(COALESCE(ps.status, 'active'))
          NOT IN ('expired', 'refunded', 'revoked', 'inactive')
  ) INTO v_web_active;

  v_is_premium := v_mobile_active OR v_web_active;

  UPDATE public.profiles
  SET is_premium = v_is_premium,
      updated_at = NOW()
  WHERE id = p_user_id
    AND is_premium IS DISTINCT FROM v_is_premium;

  RETURN v_is_premium;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_user_premium(UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_user_premium(UUID) TO service_role;

-- RevenueCat events are at-least-once and may arrive out of order. Persist the
-- event id first for idempotency, then update an entitlement only if this event
-- is newer (or has at least equal precedence at the same timestamp).
CREATE OR REPLACE FUNCTION public.apply_revenuecat_subscription_event(
  p_event_id TEXT,
  p_user_id UUID,
  p_event_type TEXT,
  p_product_id TEXT,
  p_entitlement_key TEXT,
  p_original_transaction_id TEXT,
  p_expires_at TIMESTAMPTZ,
  p_occurred_at TIMESTAMPTZ DEFAULT NOW()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_event_type TEXT := UPPER(COALESCE(p_event_type, ''));
  v_status TEXT;
  v_event_rank INTEGER;
  v_revoked_at TIMESTAMPTZ := NULL;
  v_existing_user UUID;
  v_existing_event_at TIMESTAMPTZ;
  v_existing_event_rank INTEGER := 0;
  v_inserted_event UUID;
  v_is_premium BOOLEAN;
  v_occurred_at TIMESTAMPTZ := COALESCE(p_occurred_at, NOW());
BEGIN
  IF COALESCE(TRIM(p_event_id), '') = ''
     OR p_user_id IS NULL
     OR COALESCE(TRIM(p_product_id), '') = ''
     OR COALESCE(TRIM(p_entitlement_key), '') = ''
     OR COALESCE(TRIM(p_original_transaction_id), '') = '' THEN
    RAISE EXCEPTION 'Eksik RevenueCat event alanı';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'RevenueCat kullanıcı eşlemesi bulunamadı';
  END IF;

  CASE v_event_type
    WHEN 'INITIAL_PURCHASE' THEN
      v_status := 'active';
      v_event_rank := 70;
    WHEN 'RENEWAL' THEN
      v_status := 'active';
      v_event_rank := 80;
    WHEN 'UNCANCELLATION' THEN
      v_status := 'active';
      v_event_rank := 80;
    WHEN 'PRODUCT_CHANGE' THEN
      v_status := 'active';
      v_event_rank := 65;
    WHEN 'SUBSCRIPTION_EXTENDED' THEN
      v_status := 'active';
      v_event_rank := 75;
    WHEN 'REFUND_REVERSED' THEN
      v_status := 'active';
      v_event_rank := 85;
    WHEN 'CANCELLATION' THEN
      -- Cancellation is not immediate expiry. Access lasts through expires_at.
      v_status := 'cancelled';
      v_event_rank := 50;
    WHEN 'SUBSCRIPTION_PAUSED' THEN
      -- Android pause is effective at the period end; EXPIRATION closes access.
      v_status := 'cancelled';
      v_event_rank := 50;
    WHEN 'BILLING_ISSUE' THEN
      -- Billing issue/grace does not revoke before the authoritative expiry.
      v_status := 'billing_issue';
      v_event_rank := 55;
    WHEN 'EXPIRATION' THEN
      v_status := 'expired';
      v_event_rank := 90;
    WHEN 'REFUND' THEN
      v_status := 'revoked';
      v_event_rank := 100;
      v_revoked_at := v_occurred_at;
    ELSE
      RAISE EXCEPTION 'Desteklenmeyen RevenueCat event tipi: %', v_event_type;
  END CASE;

  INSERT INTO public.commerce_provider_events(
    provider,
    provider_event_id,
    user_id,
    event_type,
    occurred_at
  )
  VALUES (
    'revenuecat',
    p_event_id,
    p_user_id,
    v_event_type,
    v_occurred_at
  )
  ON CONFLICT (provider, provider_event_id) DO NOTHING
  RETURNING id INTO v_inserted_event;

  IF v_inserted_event IS NULL THEN
    RETURN jsonb_build_object(
      'success', TRUE,
      'duplicate', TRUE,
      'stale_event', FALSE
    );
  END IF;

  SELECT
    user_id,
    last_event_at,
    COALESCE(last_event_rank, 0)
  INTO
    v_existing_user,
    v_existing_event_at,
    v_existing_event_rank
  FROM public.premium_entitlements
  WHERE provider = 'revenuecat'
    AND original_transaction_id = p_original_transaction_id
  FOR UPDATE;

  IF v_existing_user IS NOT NULL AND v_existing_user <> p_user_id THEN
    RAISE EXCEPTION 'RevenueCat transaction başka kullanıcıya bağlı';
  END IF;

  IF v_existing_event_at IS NOT NULL AND (
       v_occurred_at < v_existing_event_at
       OR (
         v_occurred_at = v_existing_event_at
         AND v_event_rank < v_existing_event_rank
       )
     ) THEN
    v_is_premium := public.refresh_user_premium(p_user_id);
    RETURN jsonb_build_object(
      'success', TRUE,
      'duplicate', FALSE,
      'stale_event', TRUE,
      'is_premium', v_is_premium
    );
  END IF;

  INSERT INTO public.premium_entitlements(
    user_id,
    provider,
    entitlement_key,
    product_id,
    original_transaction_id,
    status,
    starts_at,
    expires_at,
    revoked_at,
    updated_at,
    last_event_at,
    last_event_rank,
    last_event_id
  )
  VALUES (
    p_user_id,
    'revenuecat',
    p_entitlement_key,
    p_product_id,
    p_original_transaction_id,
    v_status,
    v_occurred_at,
    p_expires_at,
    v_revoked_at,
    NOW(),
    v_occurred_at,
    v_event_rank,
    p_event_id
  )
  ON CONFLICT (provider, original_transaction_id)
  DO UPDATE SET
    entitlement_key = EXCLUDED.entitlement_key,
    product_id = EXCLUDED.product_id,
    status = EXCLUDED.status,
    expires_at = EXCLUDED.expires_at,
    revoked_at = EXCLUDED.revoked_at,
    updated_at = NOW(),
    last_event_at = EXCLUDED.last_event_at,
    last_event_rank = EXCLUDED.last_event_rank,
    last_event_id = EXCLUDED.last_event_id;

  v_is_premium := public.refresh_user_premium(p_user_id);

  RETURN jsonb_build_object(
    'success', TRUE,
    'duplicate', FALSE,
    'stale_event', FALSE,
    'is_premium', v_is_premium
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_revenuecat_subscription_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_revenuecat_subscription_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ
) TO service_role;

-- Atomic Iyzico settlement. This function is the only application-level path
-- that may convert a successful Iyzico payment into credits or Premium.
CREATE OR REPLACE FUNCTION public.settle_iyzico_commerce_order(
  p_order_id UUID,
  p_provider_token TEXT,
  p_payment_id TEXT,
  p_paid_price NUMERIC,
  p_currency TEXT,
  p_expected_kind TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.commerce_orders%ROWTYPE;
  v_package public.credit_packages%ROWTYPE;
  v_plan public.premium_plans%ROWTYPE;
  v_new_balance INTEGER;
  v_bonus_percentage INTEGER := 0;
  v_bonus_credits INTEGER := 0;
  v_total_credits INTEGER := 0;
  v_duration_months INTEGER := 1;
  v_is_premium BOOLEAN := FALSE;
BEGIN
  IF p_order_id IS NULL
     OR COALESCE(TRIM(p_provider_token), '') = ''
     OR COALESCE(TRIM(p_payment_id), '') = ''
     OR p_paid_price IS NULL
     OR p_paid_price <= 0
     OR UPPER(COALESCE(TRIM(p_currency), '')) <> 'TRY'
     OR p_expected_kind NOT IN ('credit', 'premium') THEN
    RAISE EXCEPTION 'Geçersiz ödeme settlement girdisi';
  END IF;

  SELECT *
  INTO v_order
  FROM public.commerce_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ödeme siparişi bulunamadı';
  END IF;

  IF v_order.provider <> 'iyzico'
     OR v_order.order_kind <> p_expected_kind
     OR v_order.provider_token IS DISTINCT FROM p_provider_token
     OR UPPER(COALESCE(v_order.currency, '')) <> 'TRY'
     OR ROUND(v_order.amount, 2) <> ROUND(p_paid_price, 2) THEN
    RAISE EXCEPTION 'Ödeme siparişi doğrulaması başarısız';
  END IF;

  IF v_order.status = 'settled' THEN
    IF v_order.provider_payment_id IS DISTINCT FROM p_payment_id THEN
      RAISE EXCEPTION 'Settled sipariş farklı ödeme kimliğiyle tekrarlandı';
    END IF;

    RETURN jsonb_build_object(
      'success', TRUE,
      'already_processed', TRUE,
      'order_id', v_order.id,
      'order_kind', v_order.order_kind,
      'product_id', v_order.product_id
    );
  END IF;

  IF v_order.status NOT IN ('initiated', 'processing') THEN
    RAISE EXCEPTION 'Ödeme siparişi settlement için uygun durumda değil';
  END IF;

  IF v_order.provider_payment_id IS NOT NULL
     AND v_order.provider_payment_id <> p_payment_id THEN
    RAISE EXCEPTION 'Ödeme siparişi farklı provider payment id ile bağlı';
  END IF;

  -- Bind payment id under the row lock. The Pass-1 unique index prevents the
  -- same provider payment from being claimed by a second commerce order.
  UPDATE public.commerce_orders
  SET status = 'processing',
      provider_payment_id = p_payment_id
  WHERE id = v_order.id;

  IF v_order.order_kind = 'credit' THEN
    SELECT *
    INTO v_package
    FROM public.credit_packages
    WHERE id = v_order.product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Kredi paketi bulunamadı';
    END IF;

    IF ROUND(v_package.price_tl, 2) <> ROUND(v_order.amount, 2) THEN
      RAISE EXCEPTION 'Kredi paketi fiyatı siparişle uyuşmuyor';
    END IF;

    -- Preserve the existing plan-specific bonus policy for web Premium.
    -- Mobile RevenueCat entitlement still contributes to central Premium
    -- authorization through refresh_user_premium; mobile bonus mapping is
    -- configured separately when store product ids are finalized.
    SELECT COALESCE(MAX(pp.credit_bonus_percentage), 0)
    INTO v_bonus_percentage
    FROM public.premium_subscriptions ps
    JOIN public.premium_plans pp ON pp.id = ps.plan_id
    WHERE ps.user_id = v_order.user_id
      AND ps.ends_at IS NOT NULL
      AND ps.ends_at > NOW()
      AND LOWER(COALESCE(ps.status, 'active'))
          NOT IN ('expired', 'refunded', 'revoked', 'inactive')
      AND pp.is_active = TRUE;

    v_bonus_percentage := GREATEST(COALESCE(v_bonus_percentage, 0), 0);
    v_bonus_credits := FLOOR(
      v_package.credits * v_bonus_percentage::NUMERIC / 100
    )::INTEGER;
    v_total_credits := v_package.credits + v_bonus_credits;

    UPDATE public.profiles
    SET credits = COALESCE(credits, 0) + v_total_credits,
        updated_at = NOW()
    WHERE id = v_order.user_id
    RETURNING credits INTO v_new_balance;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Kullanıcı profili bulunamadı';
    END IF;

    INSERT INTO public.purchases(
      user_id,
      package_id,
      payment_provider,
      provider_payment_id,
      amount,
      status
    )
    VALUES (
      v_order.user_id,
      v_package.id,
      'iyzico',
      p_payment_id,
      p_paid_price,
      'completed'
    );

    INSERT INTO public.credit_transactions(
      user_id,
      amount,
      balance_after,
      transaction_type,
      description
    )
    VALUES (
      v_order.user_id,
      v_total_credits,
      v_new_balance,
      'purchase',
      CASE
        WHEN v_bonus_credits > 0 THEN
          v_package.name || ' satın alımı + Premium %' ||
          v_bonus_percentage || ' bonus'
        ELSE
          v_package.name || ' satın alımı'
      END
    );

  ELSE
    SELECT *
    INTO v_plan
    FROM public.premium_plans
    WHERE id = v_order.product_id
      AND is_active = TRUE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Aktif Premium plan bulunamadı';
    END IF;

    IF ROUND(v_plan.price_tl, 2) <> ROUND(v_order.amount, 2) THEN
      RAISE EXCEPTION 'Premium plan fiyatı siparişle uyuşmuyor';
    END IF;

    v_duration_months := COALESCE(v_plan.duration_months, 1);
    IF v_duration_months < 1 OR v_duration_months > 120 THEN
      RAISE EXCEPTION 'Premium plan süresi geçersiz';
    END IF;

    UPDATE public.profiles
    SET credits = COALESCE(credits, 0) + v_plan.monthly_bonus_credits,
        updated_at = NOW()
    WHERE id = v_order.user_id
    RETURNING credits INTO v_new_balance;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Kullanıcı profili bulunamadı';
    END IF;

    INSERT INTO public.premium_subscriptions(
      user_id,
      plan_id,
      payment_provider,
      provider_payment_id,
      status,
      started_at,
      ends_at,
      auto_renew
    )
    VALUES (
      v_order.user_id,
      v_plan.id,
      'iyzico',
      p_payment_id,
      'active',
      NOW(),
      NOW() + make_interval(months => v_duration_months),
      FALSE
    );

    IF v_plan.monthly_bonus_credits > 0 THEN
      INSERT INTO public.credit_transactions(
        user_id,
        amount,
        balance_after,
        transaction_type,
        description
      )
      VALUES (
        v_order.user_id,
        v_plan.monthly_bonus_credits,
        v_new_balance,
        'purchase',
        v_plan.name || ' bonus kredisi'
      );
    END IF;

    v_is_premium := public.refresh_user_premium(v_order.user_id);
  END IF;

  UPDATE public.commerce_orders
  SET status = 'settled',
      provider_payment_id = p_payment_id,
      settled_at = NOW()
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'already_processed', FALSE,
    'order_id', v_order.id,
    'order_kind', v_order.order_kind,
    'product_id', v_order.product_id,
    'new_balance', v_new_balance,
    'is_premium', CASE
      WHEN v_order.order_kind = 'premium' THEN v_is_premium
      ELSE NULL
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.settle_iyzico_commerce_order(
  UUID, TEXT, TEXT, NUMERIC, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_iyzico_commerce_order(
  UUID, TEXT, TEXT, NUMERIC, TEXT, TEXT
) TO service_role;

-- The legacy completion functions do not bind a commerce order/token. Keep them
-- available only to the database owner for emergency/manual maintenance.
REVOKE ALL ON FUNCTION public.complete_credit_purchase(
  UUID, TEXT, TEXT, NUMERIC
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_credit_purchase(
  UUID, TEXT, TEXT, NUMERIC
) TO postgres;

REVOKE ALL ON FUNCTION public.complete_premium_purchase(
  UUID, TEXT, TEXT, NUMERIC
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_premium_purchase(
  UUID, TEXT, TEXT, NUMERIC
) TO postgres;

-- Replace the old web-only expiry sync. Expiring one provider must never clear
-- another provider's still-valid Premium entitlement.
CREATE OR REPLACE FUNCTION public.sync_expired_premium_subscriptions()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_updated_count INTEGER := 0;
  v_user RECORD;
BEGIN
  UPDATE public.premium_subscriptions
  SET status = 'expired',
      updated_at = NOW()
  WHERE ends_at IS NOT NULL
    AND ends_at <= NOW()
    AND LOWER(COALESCE(status, 'active'))
        NOT IN ('expired', 'refunded', 'revoked', 'inactive');

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;

  FOR v_user IN
    SELECT DISTINCT user_id
    FROM (
      SELECT ps.user_id
      FROM public.premium_subscriptions ps
      UNION
      SELECT pe.user_id
      FROM public.premium_entitlements pe
      UNION
      SELECT p.id AS user_id
      FROM public.profiles p
      WHERE COALESCE(p.is_premium, FALSE) = TRUE
    ) all_premium_users
    WHERE user_id IS NOT NULL
  LOOP
    PERFORM public.refresh_user_premium(v_user.user_id);
  END LOOP;

  RETURN v_updated_count;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_expired_premium_subscriptions()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_expired_premium_subscriptions()
  TO service_role;

-- The generic amount-controlled spend RPC is not a client authority boundary.
REVOKE ALL ON FUNCTION public.spend_user_credits(UUID, INTEGER, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spend_user_credits(UUID, INTEGER, TEXT)
  TO service_role;

COMMIT;
