BEGIN;

-- ---------------------------------------------------------------------------
-- TEOSFER Premium value strategy / pass 3
-- Additive / non-destructive migration.
--
-- Commercial policy approved for launch:
--   * Monthly: 199.90 TRY / 1 month
--   * Annual:  1599.90 TRY / 12 months
--   * Both:    150 credits per membership month
--   * Both:    15% extra credits on eligible credit-package purchases
--
-- Annual credits are NOT front-loaded. A server-authoritative, idempotent grant
-- ledger releases each 150-credit installment only when its membership month is
-- due. Existing subscriptions are backfilled with a period-0 marker because the
-- pre-pass-3 settlement path already granted their first monthly bonus.
-- ---------------------------------------------------------------------------

ALTER TABLE public.premium_subscriptions
  ADD COLUMN IF NOT EXISTS monthly_bonus_credits_snapshot INTEGER,
  ADD COLUMN IF NOT EXISTS credit_bonus_percentage_snapshot INTEGER,
  ADD COLUMN IF NOT EXISTS duration_months_snapshot INTEGER;

-- Lock the approved catalog values in the server-side plan catalog. These are
-- upserts rather than hard-coded client prices; checkout and settlement continue
-- to read the authoritative row from premium_plans.
INSERT INTO public.premium_plans(
  id,
  name,
  price_tl,
  monthly_bonus_credits,
  credit_bonus_percentage,
  is_active,
  duration_months
)
VALUES
  (
    'premium_monthly',
    'Teosfer Premium Aylık',
    199.90,
    150,
    15,
    TRUE,
    1
  ),
  (
    'premium_annual',
    'Teosfer Premium Yıllık',
    1599.90,
    150,
    15,
    TRUE,
    12
  )
ON CONFLICT (id)
DO UPDATE SET
  name = EXCLUDED.name,
  price_tl = EXCLUDED.price_tl,
  monthly_bonus_credits = EXCLUDED.monthly_bonus_credits,
  credit_bonus_percentage = EXCLUDED.credit_bonus_percentage,
  is_active = EXCLUDED.is_active,
  duration_months = EXCLUDED.duration_months;

-- Snapshot benefits for already-created web subscriptions so later catalog
-- edits cannot silently change benefits that were sold to an existing member.
UPDATE public.premium_subscriptions ps
SET monthly_bonus_credits_snapshot = COALESCE(
      ps.monthly_bonus_credits_snapshot,
      GREATEST(COALESCE(pp.monthly_bonus_credits, 0), 0)
    ),
    credit_bonus_percentage_snapshot = COALESCE(
      ps.credit_bonus_percentage_snapshot,
      GREATEST(COALESCE(pp.credit_bonus_percentage, 0), 0)
    ),
    duration_months_snapshot = COALESCE(
      ps.duration_months_snapshot,
      GREATEST(COALESCE(pp.duration_months, 1), 1)
    )
FROM public.premium_plans pp
WHERE pp.id = ps.plan_id
  AND (
    ps.monthly_bonus_credits_snapshot IS NULL
    OR ps.credit_bonus_percentage_snapshot IS NULL
    OR ps.duration_months_snapshot IS NULL
  );

CREATE TABLE IF NOT EXISTS public.premium_credit_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES public.premium_subscriptions(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES public.premium_plans(id),
  period_index INTEGER NOT NULL CHECK (period_index >= 0),
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  credits INTEGER NOT NULL CHECK (credits > 0),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(subscription_id, period_index),
  CHECK (period_end > period_start)
);

CREATE INDEX IF NOT EXISTS premium_credit_grants_user_granted_idx
  ON public.premium_credit_grants(user_id, granted_at DESC);

ALTER TABLE public.premium_credit_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.premium_credit_grants FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.premium_credit_grants TO service_role;

-- The old settlement paths granted period 0 immediately. Mark those historical
-- grants without changing any balance so pass 3 can never pay the first month a
-- second time after deployment.
INSERT INTO public.premium_credit_grants(
  user_id,
  subscription_id,
  plan_id,
  period_index,
  period_start,
  period_end,
  credits,
  granted_at
)
SELECT
  ps.user_id,
  ps.id,
  ps.plan_id,
  0,
  ps.started_at,
  LEAST(
    ps.ends_at,
    ps.started_at + INTERVAL '1 month'
  ),
  COALESCE(
    ps.monthly_bonus_credits_snapshot,
    pp.monthly_bonus_credits,
    0
  ),
  ps.started_at
FROM public.premium_subscriptions ps
JOIN public.premium_plans pp ON pp.id = ps.plan_id
WHERE ps.started_at IS NOT NULL
  AND ps.ends_at IS NOT NULL
  AND ps.ends_at > ps.started_at
  AND COALESCE(
        ps.monthly_bonus_credits_snapshot,
        pp.monthly_bonus_credits,
        0
      ) > 0
ON CONFLICT (subscription_id, period_index) DO NOTHING;

-- Grants every web-subscription installment that is already due. The unique
-- (subscription_id, period_index) key is the idempotency boundary. A concurrent
-- caller that loses the insert race cannot add the credits a second time.
CREATE OR REPLACE FUNCTION public.grant_due_premium_credits(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_due RECORD;
  v_grant_id UUID;
  v_new_balance INTEGER;
  v_grants_created INTEGER := 0;
  v_credits_added INTEGER := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'user_id zorunludur';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_user_id
  ) THEN
    RAISE EXCEPTION 'Kullanıcı profili bulunamadı';
  END IF;

  FOR v_due IN
    SELECT
      ps.id AS subscription_id,
      ps.user_id,
      ps.plan_id,
      gs.period_index,
      ps.started_at + make_interval(months => gs.period_index) AS period_start,
      LEAST(
        ps.ends_at,
        ps.started_at + make_interval(months => gs.period_index + 1)
      ) AS period_end,
      GREATEST(
        COALESCE(
          ps.monthly_bonus_credits_snapshot,
          pp.monthly_bonus_credits,
          0
        ),
        0
      ) AS credits,
      GREATEST(
        COALESCE(
          ps.duration_months_snapshot,
          pp.duration_months,
          1
        ),
        1
      ) AS duration_months
    FROM public.premium_subscriptions ps
    JOIN public.premium_plans pp ON pp.id = ps.plan_id
    CROSS JOIN LATERAL generate_series(
      0,
      GREATEST(
        COALESCE(
          ps.duration_months_snapshot,
          pp.duration_months,
          1
        ),
        1
      ) - 1
    ) AS gs(period_index)
    WHERE ps.user_id = p_user_id
      AND ps.started_at IS NOT NULL
      AND ps.ends_at IS NOT NULL
      AND ps.ends_at > ps.started_at
      AND LOWER(COALESCE(ps.status, 'active'))
          NOT IN ('refunded', 'revoked', 'inactive')
      AND GREATEST(
            COALESCE(
              ps.monthly_bonus_credits_snapshot,
              pp.monthly_bonus_credits,
              0
            ),
            0
          ) > 0
      AND ps.started_at + make_interval(months => gs.period_index) <= NOW()
      AND ps.started_at + make_interval(months => gs.period_index) < ps.ends_at
    ORDER BY period_start ASC
  LOOP
    v_grant_id := NULL;

    INSERT INTO public.premium_credit_grants(
      user_id,
      subscription_id,
      plan_id,
      period_index,
      period_start,
      period_end,
      credits
    )
    VALUES (
      v_due.user_id,
      v_due.subscription_id,
      v_due.plan_id,
      v_due.period_index,
      v_due.period_start,
      v_due.period_end,
      v_due.credits
    )
    ON CONFLICT (subscription_id, period_index) DO NOTHING
    RETURNING id INTO v_grant_id;

    IF v_grant_id IS NOT NULL THEN
      UPDATE public.profiles
      SET credits = COALESCE(credits, 0) + v_due.credits,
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
        v_due.credits,
        v_new_balance,
        'purchase',
        'Premium aylık bonus kredisi (' ||
          (v_due.period_index + 1) || '/' || v_due.duration_months || ')'
      );

      v_grants_created := v_grants_created + 1;
      v_credits_added := v_credits_added + v_due.credits;
    END IF;
  END LOOP;

  SELECT credits
  INTO v_new_balance
  FROM public.profiles
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'grants_created', v_grants_created,
    'credits_added', v_credits_added,
    'new_balance', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.grant_due_premium_credits(UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_due_premium_credits(UUID)
  TO service_role;

-- Rebind Iyzico settlement to the pass-3 benefit snapshots and monthly grant
-- ledger. Credit-package bonus remains a server-derived property of the active
-- web subscription; the client never supplies an amount or bonus percentage.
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
  v_subscription_id UUID;
  v_grant_result JSONB;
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
    WHERE ps.user_id = v_order.user_id
      AND ps.ends_at IS NOT NULL
      AND ps.ends_at > NOW()
      AND LOWER(COALESCE(ps.status, 'active'))
          NOT IN ('expired', 'refunded', 'revoked', 'inactive');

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

    IF NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE id = v_order.user_id
    ) THEN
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
      auto_renew,
      monthly_bonus_credits_snapshot,
      credit_bonus_percentage_snapshot,
      duration_months_snapshot
    )
    VALUES (
      v_order.user_id,
      v_plan.id,
      'iyzico',
      p_payment_id,
      'active',
      NOW(),
      NOW() + make_interval(months => v_duration_months),
      FALSE,
      GREATEST(COALESCE(v_plan.monthly_bonus_credits, 0), 0),
      GREATEST(COALESCE(v_plan.credit_bonus_percentage, 0), 0),
      v_duration_months
    )
    RETURNING id INTO v_subscription_id;

    v_grant_result := public.grant_due_premium_credits(v_order.user_id);
    v_new_balance := NULLIF(v_grant_result ->> 'new_balance', '')::INTEGER;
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

COMMIT;
