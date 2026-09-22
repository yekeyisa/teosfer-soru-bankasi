BEGIN;

-- ---------------------------------------------------------------------------
-- TEOSFER Android one-time credit purchases / Google Play Console-ready.
-- Additive / non-destructive migration.
--
-- RevenueCat/Google Play product ids remain deployment configuration. The
-- verified webhook maps a real store product id to an existing credit_packages
-- row and calls this service-role-only RPC. The client never supplies the
-- credit amount and never grants credits locally.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.revenuecat_credit_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_original_transaction_id TEXT NOT NULL UNIQUE,
  provider_transaction_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  package_id TEXT NOT NULL REFERENCES public.credit_packages(id),
  base_credits INTEGER NOT NULL DEFAULT 0 CHECK (base_credits >= 0),
  bonus_percentage INTEGER NOT NULL DEFAULT 0 CHECK (bonus_percentage >= 0),
  bonus_credits INTEGER NOT NULL DEFAULT 0 CHECK (bonus_credits >= 0),
  granted_credits INTEGER NOT NULL DEFAULT 0 CHECK (granted_credits >= 0),
  revoked_credits INTEGER NOT NULL DEFAULT 0 CHECK (
    revoked_credits >= 0 AND revoked_credits <= granted_credits
  ),
  status TEXT NOT NULL CHECK (status IN ('completed', 'refunded')),
  purchased_at TIMESTAMPTZ,
  refunded_at TIMESTAMPTZ,
  last_event_at TIMESTAMPTZ NOT NULL,
  last_event_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS revenuecat_credit_purchases_user_created_idx
  ON public.revenuecat_credit_purchases(user_id, created_at DESC);

ALTER TABLE public.revenuecat_credit_purchases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.revenuecat_credit_purchases
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.revenuecat_credit_purchases
  TO service_role;

CREATE OR REPLACE FUNCTION public.apply_revenuecat_credit_event(
  p_event_id TEXT,
  p_user_id UUID,
  p_event_type TEXT,
  p_product_id TEXT,
  p_package_id TEXT,
  p_original_transaction_id TEXT,
  p_transaction_id TEXT,
  p_occurred_at TIMESTAMPTZ DEFAULT NOW(),
  p_purchased_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_event_type TEXT := UPPER(COALESCE(TRIM(p_event_type), ''));
  v_occurred_at TIMESTAMPTZ := COALESCE(p_occurred_at, NOW());
  v_package public.credit_packages%ROWTYPE;
  v_existing public.revenuecat_credit_purchases%ROWTYPE;
  v_event_row UUID;
  v_existing_event_user UUID;
  v_purchase_row UUID;
  v_bonus_percentage INTEGER := 0;
  v_bonus_credits INTEGER := 0;
  v_total_credits INTEGER := 0;
  v_balance INTEGER := 0;
  v_new_balance INTEGER := 0;
  v_revoke_credits INTEGER := 0;
BEGIN
  IF COALESCE(TRIM(p_event_id), '') = ''
     OR p_user_id IS NULL
     OR COALESCE(TRIM(p_product_id), '') = ''
     OR COALESCE(TRIM(p_package_id), '') = ''
     OR COALESCE(TRIM(p_original_transaction_id), '') = ''
     OR COALESCE(TRIM(p_transaction_id), '') = '' THEN
    RAISE EXCEPTION 'Eksik RevenueCat kredi event alanı';
  END IF;

  IF v_event_type NOT IN ('NON_RENEWING_PURCHASE', 'CANCELLATION', 'REFUND') THEN
    RAISE EXCEPTION 'Desteklenmeyen RevenueCat kredi event tipi: %', v_event_type;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'RevenueCat kullanıcı eşlemesi bulunamadı';
  END IF;

  SELECT *
  INTO v_package
  FROM public.credit_packages
  WHERE id = p_package_id;

  IF NOT FOUND OR COALESCE(v_package.credits, 0) <= 0 THEN
    RAISE EXCEPTION 'RevenueCat kredi ürünü aktif katalog paketine eşlenemedi';
  END IF;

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
  RETURNING id INTO v_event_row;

  IF v_event_row IS NULL THEN
    SELECT user_id
    INTO v_existing_event_user
    FROM public.commerce_provider_events
    WHERE provider = 'revenuecat'
      AND provider_event_id = p_event_id;

    IF v_existing_event_user IS DISTINCT FROM p_user_id THEN
      RAISE EXCEPTION 'RevenueCat event başka kullanıcıya bağlı';
    END IF;

    RETURN jsonb_build_object(
      'success', TRUE,
      'duplicate', TRUE,
      'granted_credits', 0,
      'revoked_credits', 0
    );
  END IF;

  SELECT *
  INTO v_existing
  FROM public.revenuecat_credit_purchases
  WHERE provider_original_transaction_id = p_original_transaction_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.user_id <> p_user_id THEN
      RAISE EXCEPTION 'RevenueCat kredi transaction başka kullanıcıya bağlı';
    END IF;

    IF v_existing.product_id <> p_product_id
       OR v_existing.package_id <> p_package_id THEN
      RAISE EXCEPTION 'RevenueCat kredi transaction ürün eşlemesi değiştirilemez';
    END IF;
  END IF;

  IF v_event_type = 'NON_RENEWING_PURCHASE' THEN
    IF FOUND THEN
      UPDATE public.revenuecat_credit_purchases
      SET provider_transaction_id = p_transaction_id,
          purchased_at = COALESCE(p_purchased_at, purchased_at),
          last_event_at = GREATEST(last_event_at, v_occurred_at),
          last_event_id = CASE
            WHEN v_occurred_at >= last_event_at THEN p_event_id
            ELSE last_event_id
          END,
          updated_at = NOW()
      WHERE id = v_existing.id;

      RETURN jsonb_build_object(
        'success', TRUE,
        'duplicate', TRUE,
        'refunded_before_purchase', v_existing.status = 'refunded',
        'granted_credits', 0,
        'revoked_credits', 0
      );
    END IF;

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
    WHERE ps.user_id = p_user_id
      AND ps.ends_at IS NOT NULL
      AND ps.ends_at > NOW()
      AND LOWER(COALESCE(ps.status, 'active'))
          NOT IN ('expired', 'refunded', 'revoked', 'inactive');

    v_bonus_percentage := GREATEST(COALESCE(v_bonus_percentage, 0), 0);
    v_bonus_credits := FLOOR(
      v_package.credits * v_bonus_percentage::NUMERIC / 100
    )::INTEGER;
    v_total_credits := v_package.credits + v_bonus_credits;

    INSERT INTO public.revenuecat_credit_purchases(
      user_id,
      provider_original_transaction_id,
      provider_transaction_id,
      product_id,
      package_id,
      base_credits,
      bonus_percentage,
      bonus_credits,
      granted_credits,
      revoked_credits,
      status,
      purchased_at,
      refunded_at,
      last_event_at,
      last_event_id
    )
    VALUES (
      p_user_id,
      p_original_transaction_id,
      p_transaction_id,
      p_product_id,
      p_package_id,
      v_package.credits,
      v_bonus_percentage,
      v_bonus_credits,
      v_total_credits,
      0,
      'completed',
      COALESCE(p_purchased_at, v_occurred_at),
      NULL,
      v_occurred_at,
      p_event_id
    )
    ON CONFLICT (provider_original_transaction_id) DO NOTHING
    RETURNING id INTO v_purchase_row;

    IF v_purchase_row IS NULL THEN
      SELECT *
      INTO v_existing
      FROM public.revenuecat_credit_purchases
      WHERE provider_original_transaction_id = p_original_transaction_id
      FOR UPDATE;

      IF v_existing.user_id <> p_user_id
         OR v_existing.product_id <> p_product_id
         OR v_existing.package_id <> p_package_id THEN
        RAISE EXCEPTION 'RevenueCat kredi transaction sahipliği/eşlemesi doğrulanamadı';
      END IF;

      RETURN jsonb_build_object(
        'success', TRUE,
        'duplicate', TRUE,
        'refunded_before_purchase', v_existing.status = 'refunded',
        'granted_credits', 0,
        'revoked_credits', 0
      );
    END IF;

    UPDATE public.profiles
    SET credits = COALESCE(credits, 0) + v_total_credits,
        updated_at = NOW()
    WHERE id = p_user_id
    RETURNING credits INTO v_new_balance;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Kullanıcı profili bulunamadı';
    END IF;

    INSERT INTO public.credit_transactions(
      user_id,
      amount,
      balance_after,
      transaction_type,
      description
    )
    VALUES (
      p_user_id,
      v_total_credits,
      v_new_balance,
      'purchase',
      CASE
        WHEN v_bonus_credits > 0 THEN
          v_package.name || ' Google Play satın alımı + Premium %' ||
          v_bonus_percentage || ' bonus'
        ELSE
          v_package.name || ' Google Play satın alımı'
      END
    );

    RETURN jsonb_build_object(
      'success', TRUE,
      'duplicate', FALSE,
      'package_id', p_package_id,
      'granted_credits', v_total_credits,
      'bonus_credits', v_bonus_credits,
      'new_balance', v_new_balance
    );
  END IF;

  -- RevenueCat documents CANCELLATION for a refunded non-renewing purchase.
  -- If a refund arrives before the purchase webhook, create a tombstone so a
  -- later out-of-order purchase can never grant credits.
  IF NOT FOUND THEN
    INSERT INTO public.revenuecat_credit_purchases(
      user_id,
      provider_original_transaction_id,
      provider_transaction_id,
      product_id,
      package_id,
      base_credits,
      bonus_percentage,
      bonus_credits,
      granted_credits,
      revoked_credits,
      status,
      purchased_at,
      refunded_at,
      last_event_at,
      last_event_id
    )
    VALUES (
      p_user_id,
      p_original_transaction_id,
      p_transaction_id,
      p_product_id,
      p_package_id,
      v_package.credits,
      0,
      0,
      0,
      0,
      'refunded',
      p_purchased_at,
      v_occurred_at,
      v_occurred_at,
      p_event_id
    )
    ON CONFLICT (provider_original_transaction_id) DO NOTHING
    RETURNING id INTO v_purchase_row;

    IF v_purchase_row IS NOT NULL THEN
      RETURN jsonb_build_object(
        'success', TRUE,
        'duplicate', FALSE,
        'refund_before_purchase', TRUE,
        'granted_credits', 0,
        'revoked_credits', 0
      );
    END IF;

    -- A concurrent purchase may have won the unique-key race. Re-read it under
    -- lock and continue through the normal refund path instead of silently
    -- leaving granted credits behind.
    SELECT *
    INTO v_existing
    FROM public.revenuecat_credit_purchases
    WHERE provider_original_transaction_id = p_original_transaction_id
    FOR UPDATE;

    IF v_existing.user_id <> p_user_id
       OR v_existing.product_id <> p_product_id
       OR v_existing.package_id <> p_package_id THEN
      RAISE EXCEPTION 'RevenueCat kredi transaction sahipliği/eşlemesi doğrulanamadı';
    END IF;
  END IF;

  IF v_existing.status = 'refunded' THEN
    UPDATE public.revenuecat_credit_purchases
    SET provider_transaction_id = p_transaction_id,
        last_event_at = GREATEST(last_event_at, v_occurred_at),
        last_event_id = CASE
          WHEN v_occurred_at >= last_event_at THEN p_event_id
          ELSE last_event_id
        END,
        updated_at = NOW()
    WHERE id = v_existing.id;

    RETURN jsonb_build_object(
      'success', TRUE,
      'duplicate', TRUE,
      'granted_credits', 0,
      'revoked_credits', 0
    );
  END IF;

  SELECT COALESCE(credits, 0)
  INTO v_balance
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kullanıcı profili bulunamadı';
  END IF;

  -- Never create a hidden negative balance. If some purchased credits were
  -- already consumed, revoke the still-available portion and keep the exact
  -- unrecovered amount auditable as granted_credits - revoked_credits.
  v_revoke_credits := LEAST(
    GREATEST(v_balance, 0),
    GREATEST(v_existing.granted_credits - v_existing.revoked_credits, 0)
  );
  v_new_balance := v_balance - v_revoke_credits;

  IF v_revoke_credits > 0 THEN
    UPDATE public.profiles
    SET credits = v_new_balance,
        updated_at = NOW()
    WHERE id = p_user_id;

    INSERT INTO public.credit_transactions(
      user_id,
      amount,
      balance_after,
      transaction_type,
      description
    )
    VALUES (
      p_user_id,
      -v_revoke_credits,
      v_new_balance,
      'purchase',
      v_package.name || ' Google Play iadesi'
    );
  END IF;

  UPDATE public.revenuecat_credit_purchases
  SET provider_transaction_id = p_transaction_id,
      status = 'refunded',
      refunded_at = v_occurred_at,
      revoked_credits = revoked_credits + v_revoke_credits,
      last_event_at = GREATEST(last_event_at, v_occurred_at),
      last_event_id = CASE
        WHEN v_occurred_at >= last_event_at THEN p_event_id
        ELSE last_event_id
      END,
      updated_at = NOW()
  WHERE id = v_existing.id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'duplicate', FALSE,
    'refunded', TRUE,
    'granted_credits', 0,
    'revoked_credits', v_revoke_credits,
    'new_balance', v_new_balance,
    'unrecovered_credits', GREATEST(
      v_existing.granted_credits - v_existing.revoked_credits - v_revoke_credits,
      0
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_revenuecat_credit_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_revenuecat_credit_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ
) TO service_role;

COMMIT;
