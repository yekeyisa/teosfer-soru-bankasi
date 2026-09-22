BEGIN;

CREATE TABLE IF NOT EXISTS public.commerce_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_kind TEXT NOT NULL CHECK (order_kind IN ('credit', 'premium')),
  product_id TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'TRY' CHECK (currency = 'TRY'),
  provider TEXT NOT NULL CHECK (provider IN ('iyzico')),
  provider_token TEXT,
  provider_payment_id TEXT,
  status TEXT NOT NULL DEFAULT 'initiated'
    CHECK (status IN ('initiated', 'processing', 'settled', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS commerce_orders_provider_token_uidx
  ON public.commerce_orders(provider, provider_token)
  WHERE provider_token IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS commerce_orders_provider_payment_uidx
  ON public.commerce_orders(provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS commerce_orders_user_created_idx
  ON public.commerce_orders(user_id, created_at DESC);

ALTER TABLE public.commerce_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.commerce_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.commerce_orders TO service_role;

CREATE TABLE IF NOT EXISTS public.premium_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('revenuecat')),
  entitlement_key TEXT NOT NULL,
  product_id TEXT NOT NULL,
  original_transaction_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('active', 'cancelled', 'grace_period', 'billing_issue', 'expired', 'revoked')
  ),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider, original_transaction_id)
);

CREATE INDEX IF NOT EXISTS premium_entitlements_user_idx
  ON public.premium_entitlements(user_id, expires_at DESC);

ALTER TABLE public.premium_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.premium_entitlements FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.premium_entitlements TO service_role;

CREATE TABLE IF NOT EXISTS public.commerce_provider_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider, provider_event_id)
);

ALTER TABLE public.commerce_provider_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.commerce_provider_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.commerce_provider_events TO service_role;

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

  IF to_regclass('public.premium_subscriptions') IS NOT NULL THEN
    EXECUTE $sql$
      SELECT EXISTS (
        SELECT 1
        FROM public.premium_subscriptions ps
        WHERE ps.user_id = $1
          AND COALESCE(ps.ends_at, '-infinity'::timestamptz) > NOW()
          AND LOWER(COALESCE(ps.status, 'active')) NOT IN ('expired', 'refunded', 'revoked', 'inactive')
      )
    $sql$ INTO v_web_active USING p_user_id;
  END IF;

  v_is_premium := v_mobile_active OR v_web_active;

  UPDATE public.profiles
  SET is_premium = v_is_premium
  WHERE id = p_user_id
    AND is_premium IS DISTINCT FROM v_is_premium;

  RETURN v_is_premium;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_user_premium(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_user_premium(UUID) TO service_role;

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
  v_revoked_at TIMESTAMPTZ := NULL;
  v_existing_user UUID;
  v_inserted_event UUID;
  v_is_premium BOOLEAN;
BEGIN
  IF COALESCE(p_event_id, '') = ''
     OR p_user_id IS NULL
     OR COALESCE(p_product_id, '') = ''
     OR COALESCE(p_entitlement_key, '') = ''
     OR COALESCE(p_original_transaction_id, '') = '' THEN
    RAISE EXCEPTION 'Eksik RevenueCat event alanı';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'RevenueCat kullanıcı eşlemesi bulunamadı';
  END IF;

  INSERT INTO public.commerce_provider_events(
    provider, provider_event_id, user_id, event_type
  )
  VALUES ('revenuecat', p_event_id, p_user_id, v_event_type)
  ON CONFLICT (provider, provider_event_id) DO NOTHING
  RETURNING id INTO v_inserted_event;

  IF v_inserted_event IS NULL THEN
    RETURN jsonb_build_object('success', TRUE, 'duplicate', TRUE);
  END IF;

  SELECT user_id
  INTO v_existing_user
  FROM public.premium_entitlements
  WHERE provider = 'revenuecat'
    AND original_transaction_id = p_original_transaction_id;

  IF v_existing_user IS NOT NULL AND v_existing_user <> p_user_id THEN
    RAISE EXCEPTION 'RevenueCat transaction başka kullanıcıya bağlı';
  END IF;

  CASE v_event_type
    WHEN 'INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE', 'RESTORE' THEN
      v_status := 'active';
    WHEN 'CANCELLATION' THEN
      v_status := 'cancelled';
    WHEN 'BILLING_ISSUE' THEN
      v_status := 'billing_issue';
    WHEN 'EXPIRATION' THEN
      v_status := 'expired';
    WHEN 'REFUND', 'REVOKE' THEN
      v_status := 'revoked';
      v_revoked_at := COALESCE(p_occurred_at, NOW());
    ELSE
      RAISE EXCEPTION 'Desteklenmeyen RevenueCat event tipi: %', v_event_type;
  END CASE;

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
    updated_at
  )
  VALUES (
    p_user_id,
    'revenuecat',
    p_entitlement_key,
    p_product_id,
    p_original_transaction_id,
    v_status,
    COALESCE(p_occurred_at, NOW()),
    p_expires_at,
    v_revoked_at,
    NOW()
  )
  ON CONFLICT (provider, original_transaction_id)
  DO UPDATE SET
    entitlement_key = EXCLUDED.entitlement_key,
    product_id = EXCLUDED.product_id,
    status = EXCLUDED.status,
    expires_at = EXCLUDED.expires_at,
    revoked_at = EXCLUDED.revoked_at,
    updated_at = NOW();

  v_is_premium := public.refresh_user_premium(p_user_id);

  RETURN jsonb_build_object(
    'success', TRUE,
    'duplicate', FALSE,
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

CREATE OR REPLACE FUNCTION public.guard_profile_authority_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.credits := 10;
      NEW.is_premium := FALSE;
    ELSIF NEW.credits IS DISTINCT FROM OLD.credits
       OR NEW.is_premium IS DISTINCT FROM OLD.is_premium THEN
      RAISE EXCEPTION 'credits/is_premium yalnızca sunucu yetkili akışından değiştirilebilir';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'credits'
  ) AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'is_premium'
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'profiles'
        AND t.tgname = 'profiles_authority_columns_guard'
        AND NOT t.tgisinternal
    ) THEN
      CREATE TRIGGER profiles_authority_columns_guard
        BEFORE INSERT OR UPDATE ON public.profiles
        FOR EACH ROW
        EXECUTE FUNCTION public.guard_profile_authority_columns();
    END IF;
  END IF;
END;
$$;

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT n.nspname AS schema_name,
           p.proname AS function_name,
           pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'spend_credits',
        'spend_user_credits',
        'complete_credit_purchase',
        'complete_premium_purchase',
        'sync_expired_premium_subscriptions'
      )
  LOOP
    EXECUTE format(
      'REVOKE ALL ON FUNCTION %I.%I(%s) FROM PUBLIC, anon, authenticated',
      r.schema_name,
      r.function_name,
      r.args
    );
    EXECUTE format(
      'GRANT EXECUTE ON FUNCTION %I.%I(%s) TO service_role',
      r.schema_name,
      r.function_name,
      r.args
    );
  END LOOP;
END;
$$;

COMMIT;
