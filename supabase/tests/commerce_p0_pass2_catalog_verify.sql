-- TEOSFER Commerce P0 Pass 2 - read-only catalog verification.
-- Run AFTER both commerce migrations have been applied.
-- This script changes no application data.

DO $$
DECLARE
  v_signature TEXT;
BEGIN
  FOREACH v_signature IN ARRAY ARRAY[
    'public.settle_iyzico_commerce_order(uuid,text,text,numeric,text,text)',
    'public.apply_revenuecat_subscription_event(text,uuid,text,text,text,text,timestamptz,timestamptz)',
    'public.refresh_user_premium(uuid)',
    'public.sync_expired_premium_subscriptions()',
    'public.spend_user_credits(uuid,integer,text)',
    'public.complete_credit_purchase(uuid,text,text,numeric)',
    'public.complete_premium_purchase(uuid,text,text,numeric)'
  ]
  LOOP
    IF has_function_privilege('authenticated', v_signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'authenticated must not EXECUTE %', v_signature;
    END IF;
  END LOOP;
END;
$$;

DO $$
DECLARE
  v_signature TEXT;
BEGIN
  FOREACH v_signature IN ARRAY ARRAY[
    'public.settle_iyzico_commerce_order(uuid,text,text,numeric,text,text)',
    'public.apply_revenuecat_subscription_event(text,uuid,text,text,text,text,timestamptz,timestamptz)',
    'public.refresh_user_premium(uuid)',
    'public.sync_expired_premium_subscriptions()'
  ]
  LOOP
    IF NOT has_function_privilege('service_role', v_signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'service_role must EXECUTE %', v_signature;
    END IF;
  END LOOP;

  FOREACH v_signature IN ARRAY ARRAY[
    'public.complete_credit_purchase(uuid,text,text,numeric)',
    'public.complete_premium_purchase(uuid,text,text,numeric)'
  ]
  LOOP
    IF has_function_privilege('service_role', v_signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'legacy completion RPC must not be executable by service_role: %', v_signature;
    END IF;
  END LOOP;
END;
$$;

DO $$
DECLARE
  v_table TEXT;
  v_privilege TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'public.commerce_orders',
    'public.premium_entitlements',
    'public.commerce_provider_events',
    'public.credit_transactions',
    'public.purchases',
    'public.premium_subscriptions'
  ]
  LOOP
    FOREACH v_privilege IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE']
    LOOP
      IF has_table_privilege('authenticated', v_table, v_privilege) THEN
        RAISE EXCEPTION 'authenticated must not have % on %', v_privilege, v_table;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'premium_plans'
      AND column_name = 'duration_months'
  ) THEN
    RAISE EXCEPTION 'premium_plans.duration_months missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'premium_entitlements'
      AND column_name = 'last_event_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'premium_entitlements'
      AND column_name = 'last_event_rank'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'premium_entitlements'
      AND column_name = 'last_event_id'
  ) THEN
    RAISE EXCEPTION 'RevenueCat event ordering columns missing';
  END IF;
END;
$$;

DO $$
BEGIN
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
    RAISE EXCEPTION 'profiles authority trigger missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'commerce_orders'
      AND indexname = 'commerce_orders_provider_token_uidx'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'commerce_orders'
      AND indexname = 'commerce_orders_provider_payment_uidx'
  ) THEN
    RAISE EXCEPTION 'commerce order provider uniqueness indexes missing';
  END IF;
END;
$$;

SELECT 'commerce_p0_pass2_catalog_verify: OK' AS result;
