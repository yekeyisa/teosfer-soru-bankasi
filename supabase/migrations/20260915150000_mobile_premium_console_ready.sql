BEGIN;

-- ---------------------------------------------------------------------------
-- TEOSFER mobile Premium / Play Console-ready foundation
-- Additive / non-destructive migration.
--
-- Goals before real Google Play / RevenueCat product creation:
--   * RevenueCat product ids are mapped to existing server-side Premium plans.
--   * Mobile billing transactions are normalized into premium_subscriptions so
--     web and mobile share monthly credit grants and credit-package bonuses.
--   * Each RevenueCat billing transaction gets its own normalized subscription
--     row. This prevents lapsed/resubscribed monthly users from receiving credit
--     grants for inactive gap months and keeps annual renewal periods isolated.
--   * Duplicate/stale provider events preserve pass-2 ordering/idempotency.
--   * Real Google Play product ids remain environment configuration, not code.
-- ---------------------------------------------------------------------------

ALTER TABLE public.premium_entitlements
  ADD COLUMN IF NOT EXISTS plan_id TEXT REFERENCES public.premium_plans(id),
  ADD COLUMN IF NOT EXISTS monthly_bonus_credits_snapshot INTEGER,
  ADD COLUMN IF NOT EXISTS credit_bonus_percentage_snapshot INTEGER,
  ADD COLUMN IF NOT EXISTS duration_months_snapshot INTEGER;

ALTER TABLE public.premium_subscriptions
  ADD COLUMN IF NOT EXISTS provider_original_transaction_id TEXT;

-- provider_subscription_id stores the RevenueCat/store transaction id for mobile
-- rows. A renewal has a new transaction id and therefore a new benefit period.
CREATE UNIQUE INDEX IF NOT EXISTS premium_subscriptions_provider_subscription_unique_idx
  ON public.premium_subscriptions(payment_provider, provider_subscription_id)
  WHERE provider_subscription_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS premium_subscriptions_provider_original_tx_idx
  ON public.premium_subscriptions(
    payment_provider,
    provider_original_transaction_id,
    started_at DESC
  )
  WHERE provider_original_transaction_id IS NOT NULL;

-- v2 keeps pass-2's duplicate, stale-event, wrong-user, and lifecycle authority,
-- then mirrors the CURRENT RevenueCat billing transaction into the shared
-- subscription/benefit model. p_plan_id is service-side only: the webhook derives
-- it from the allow-listed REVENUECAT_PRODUCT_PLAN_MAP environment setting.
CREATE OR REPLACE FUNCTION public.apply_revenuecat_subscription_event_v2(
  p_event_id TEXT,
  p_user_id UUID,
  p_event_type TEXT,
  p_product_id TEXT,
  p_plan_id TEXT,
  p_entitlement_key TEXT,
  p_original_transaction_id TEXT,
  p_transaction_id TEXT,
  p_expires_at TIMESTAMPTZ,
  p_occurred_at TIMESTAMPTZ DEFAULT NOW(),
  p_purchased_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plan public.premium_plans%ROWTYPE;
  v_base_result JSONB;
  v_entitlement public.premium_entitlements%ROWTYPE;
  v_subscription_user UUID;
  v_subscription_id UUID;
  v_is_current_event BOOLEAN := FALSE;
  v_can_backfill_plan BOOLEAN := FALSE;
  v_is_duplicate BOOLEAN := FALSE;
  v_is_stale BOOLEAN := FALSE;
  v_auto_renew BOOLEAN := FALSE;
  v_is_premium BOOLEAN := FALSE;
  v_grant_result JSONB;
  v_normalized_event_type TEXT := UPPER(COALESCE(p_event_type, ''));
BEGIN
  IF COALESCE(TRIM(p_plan_id), '') = '' THEN
    RAISE EXCEPTION 'RevenueCat plan eşlemesi eksik';
  END IF;

  IF COALESCE(TRIM(p_transaction_id), '') = '' THEN
    RAISE EXCEPTION 'RevenueCat transaction kimliği eksik';
  END IF;

  SELECT *
  INTO v_plan
  FROM public.premium_plans
  WHERE id = p_plan_id
    AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RevenueCat ürünü aktif Premium planına eşlenemedi';
  END IF;

  -- Pass-2 remains the ownership/idempotency/event-ordering authority.
  v_base_result := public.apply_revenuecat_subscription_event(
    p_event_id,
    p_user_id,
    p_event_type,
    p_product_id,
    p_entitlement_key,
    p_original_transaction_id,
    p_expires_at,
    p_occurred_at
  );

  v_is_duplicate := COALESCE((v_base_result ->> 'duplicate')::BOOLEAN, FALSE);
  v_is_stale := COALESCE((v_base_result ->> 'stale_event')::BOOLEAN, FALSE);

  SELECT *
  INTO v_entitlement
  FROM public.premium_entitlements
  WHERE provider = 'revenuecat'
    AND original_transaction_id = p_original_transaction_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RevenueCat entitlement normalize edilemedi';
  END IF;

  IF v_entitlement.user_id <> p_user_id THEN
    RAISE EXCEPTION 'RevenueCat transaction başka kullanıcıya bağlı';
  END IF;

  v_is_current_event := v_entitlement.last_event_id = p_event_id;
  v_can_backfill_plan :=
    v_entitlement.plan_id IS NULL
    AND v_entitlement.product_id = p_product_id;

  -- PRODUCT_CHANGE can be deferred on Google Play. Do not apply the future plan
  -- benefits until the store emits the actual purchase/renewal transaction.
  IF v_normalized_event_type <> 'PRODUCT_CHANGE'
     AND (v_is_current_event OR v_can_backfill_plan) THEN
    UPDATE public.premium_entitlements
    SET plan_id = v_plan.id,
        monthly_bonus_credits_snapshot = GREATEST(
          COALESCE(v_plan.monthly_bonus_credits, 0), 0
        ),
        credit_bonus_percentage_snapshot = GREATEST(
          COALESCE(v_plan.credit_bonus_percentage, 0), 0
        ),
        duration_months_snapshot = GREATEST(
          COALESCE(v_plan.duration_months, 1), 1
        ),
        updated_at = NOW()
    WHERE provider = 'revenuecat'
      AND original_transaction_id = p_original_transaction_id;
  END IF;

  SELECT *
  INTO v_entitlement
  FROM public.premium_entitlements
  WHERE provider = 'revenuecat'
    AND original_transaction_id = p_original_transaction_id
  FOR UPDATE;

  -- An older out-of-order event or an old duplicate must never create/update a
  -- billing-period row using newer entitlement state.
  IF v_is_stale OR (v_is_duplicate AND NOT v_is_current_event) THEN
    v_is_premium := public.refresh_user_premium(p_user_id);
    RETURN v_base_result || jsonb_build_object(
      'normalized', FALSE,
      'normalization_pending', FALSE,
      'ignored_for_normalization', TRUE,
      'is_premium', v_is_premium
    );
  END IF;

  IF v_normalized_event_type = 'PRODUCT_CHANGE' THEN
    v_is_premium := public.refresh_user_premium(p_user_id);
    RETURN v_base_result || jsonb_build_object(
      'normalized', FALSE,
      'normalization_pending', FALSE,
      'product_change_pending', TRUE,
      'is_premium', v_is_premium
    );
  END IF;

  -- A legacy entitlement may exist from pass 1/2 without plan metadata. Only
  -- backfill when the event product still matches the current entitlement.
  IF v_entitlement.plan_id IS NULL THEN
    v_is_premium := public.refresh_user_premium(p_user_id);
    RETURN v_base_result || jsonb_build_object(
      'normalized', FALSE,
      'normalization_pending', TRUE,
      'is_premium', v_is_premium
    );
  END IF;

  SELECT user_id
  INTO v_subscription_user
  FROM public.premium_subscriptions
  WHERE payment_provider = 'revenuecat'
    AND provider_subscription_id = p_transaction_id
  FOR UPDATE;

  IF v_subscription_user IS NOT NULL AND v_subscription_user <> p_user_id THEN
    RAISE EXCEPTION 'RevenueCat billing transaction başka kullanıcıya bağlı';
  END IF;

  v_auto_renew := LOWER(COALESCE(v_entitlement.status, ''))
    IN ('active', 'grace_period', 'billing_issue');

  INSERT INTO public.premium_subscriptions(
    user_id,
    plan_id,
    payment_provider,
    provider_subscription_id,
    provider_original_transaction_id,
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
    p_user_id,
    v_entitlement.plan_id,
    'revenuecat',
    p_transaction_id,
    p_original_transaction_id,
    NULL,
    v_entitlement.status,
    COALESCE(p_purchased_at, p_occurred_at, NOW()),
    v_entitlement.expires_at,
    v_auto_renew,
    v_entitlement.monthly_bonus_credits_snapshot,
    v_entitlement.credit_bonus_percentage_snapshot,
    v_entitlement.duration_months_snapshot
  )
  ON CONFLICT (payment_provider, provider_subscription_id)
    WHERE provider_subscription_id IS NOT NULL
  DO UPDATE SET
    plan_id = EXCLUDED.plan_id,
    provider_original_transaction_id = EXCLUDED.provider_original_transaction_id,
    status = EXCLUDED.status,
    ends_at = EXCLUDED.ends_at,
    auto_renew = EXCLUDED.auto_renew,
    monthly_bonus_credits_snapshot = EXCLUDED.monthly_bonus_credits_snapshot,
    credit_bonus_percentage_snapshot = EXCLUDED.credit_bonus_percentage_snapshot,
    duration_months_snapshot = EXCLUDED.duration_months_snapshot,
    updated_at = NOW()
  RETURNING id INTO v_subscription_id;

  -- Initial purchase/renewal webhooks can arrive while the user is offline.
  -- Grant already-earned installments here; the existing unique
  -- (subscription_id, period_index) ledger makes webhook retries and later
  -- /api/premium/sync calls idempotent.
  v_grant_result := public.grant_due_premium_credits(p_user_id);
  v_is_premium := public.refresh_user_premium(p_user_id);

  RETURN v_base_result || jsonb_build_object(
    'normalized', TRUE,
    'normalization_pending', FALSE,
    'subscription_id', v_subscription_id,
    'plan_id', v_entitlement.plan_id,
    'provider_transaction_id', p_transaction_id,
    'grant_result', v_grant_result,
    'is_premium', v_is_premium
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_revenuecat_subscription_event_v2(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_revenuecat_subscription_event_v2(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ
) TO service_role;

-- Reassert sensitive table boundaries after adding normalization metadata.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.premium_entitlements
  FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.premium_subscriptions
  FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.premium_credit_grants
  FROM PUBLIC, anon, authenticated;

COMMIT;
