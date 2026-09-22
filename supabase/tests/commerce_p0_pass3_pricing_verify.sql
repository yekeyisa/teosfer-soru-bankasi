-- Read-only catalog/security verification for Premium value strategy pass 3.
-- Run after 20260915140000_premium_annual_value_strategy.sql.

DO $$
DECLARE
  v_monthly public.premium_plans%ROWTYPE;
  v_annual public.premium_plans%ROWTYPE;
  v_bad_grant_execute INTEGER;
  v_bad_grant_table_write INTEGER;
BEGIN
  SELECT * INTO v_monthly
  FROM public.premium_plans
  WHERE id = 'premium_monthly';

  IF NOT FOUND
     OR ROUND(v_monthly.price_tl, 2) <> 199.90
     OR v_monthly.monthly_bonus_credits <> 150
     OR v_monthly.credit_bonus_percentage <> 15
     OR v_monthly.duration_months <> 1
     OR v_monthly.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'premium_monthly catalog policy mismatch';
  END IF;

  SELECT * INTO v_annual
  FROM public.premium_plans
  WHERE id = 'premium_annual';

  IF NOT FOUND
     OR ROUND(v_annual.price_tl, 2) <> 1599.90
     OR v_annual.monthly_bonus_credits <> 150
     OR v_annual.credit_bonus_percentage <> 15
     OR v_annual.duration_months <> 12
     OR v_annual.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'premium_annual catalog policy mismatch';
  END IF;

  IF to_regclass('public.premium_credit_grants') IS NULL THEN
    RAISE EXCEPTION 'premium_credit_grants table missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'grant_due_premium_credits'
      AND p.prosecdef IS TRUE
      AND pg_get_functiondef(p.oid) ILIKE '%SET search_path TO %public%pg_temp%'
  ) THEN
    RAISE EXCEPTION 'grant_due_premium_credits security definer/search_path mismatch';
  END IF;

  SELECT COUNT(*)
  INTO v_bad_grant_execute
  FROM information_schema.role_routine_grants
  WHERE specific_schema = 'public'
    AND routine_name = 'grant_due_premium_credits'
    AND grantee IN ('PUBLIC', 'anon', 'authenticated');

  IF v_bad_grant_execute <> 0 THEN
    RAISE EXCEPTION 'grant_due_premium_credits exposed to client roles';
  END IF;

  SELECT COUNT(*)
  INTO v_bad_grant_table_write
  FROM information_schema.role_table_grants
  WHERE table_schema = 'public'
    AND table_name = 'premium_credit_grants'
    AND grantee IN ('PUBLIC', 'anon', 'authenticated')
    AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE');

  IF v_bad_grant_table_write <> 0 THEN
    RAISE EXCEPTION 'premium_credit_grants has client write privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'premium_credit_grants'
      AND indexdef ILIKE '%UNIQUE%subscription_id%period_index%'
  ) THEN
    RAISE EXCEPTION 'premium_credit_grants idempotency unique index missing';
  END IF;
END;
$$;

SELECT 'commerce_p0_pass3_pricing_verify: OK' AS result;
