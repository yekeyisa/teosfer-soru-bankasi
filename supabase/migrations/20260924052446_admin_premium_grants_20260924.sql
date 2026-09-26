-- Review before applying. This migration does not grant any user premium by itself.
CREATE TABLE IF NOT EXISTS public.admin_premium_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES public.profiles(id),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL UNIQUE REFERENCES public.premium_subscriptions(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES public.premium_plans(id),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_premium_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_premium_grants FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_premium_grants TO service_role;

CREATE OR REPLACE FUNCTION public.admin_grant_premium(
  p_admin_user_id uuid, p_target_user_id uuid, p_plan_id text, p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $function$
DECLARE
  v_plan public.premium_plans%ROWTYPE;
  v_subscription_id uuid;
  v_started timestamptz := now();
  v_credits jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Bu işlem yalnızca sunucu tarafından yapılabilir';
  END IF;
  IF p_admin_user_id IS NULL OR p_target_user_id IS NULL OR
     p_plan_id NOT IN ('premium_monthly', 'premium_annual') OR
     char_length(btrim(coalesce(p_reason, ''))) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'Geçersiz premium yönetim isteği';
  END IF;
  IF p_admin_user_id = p_target_user_id THEN
    RAISE EXCEPTION 'Yönetici kendi hesabına premium tanımlayamaz';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles
                 WHERE id = p_admin_user_id AND lower(role) = 'admin') THEN
    RAISE EXCEPTION 'Yönetici yetkisi bulunamadı';
  END IF;
  -- Serialize grants to one user; concurrent admin requests cannot overlap.
  PERFORM 1 FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Kullanıcı bulunamadı'; END IF;
  SELECT * INTO v_plan FROM public.premium_plans
  WHERE id = p_plan_id AND is_active = true;
  IF NOT FOUND OR v_plan.duration_months NOT BETWEEN 1 AND 12 THEN
    RAISE EXCEPTION 'Premium planı kullanılamıyor';
  END IF;
  IF public.has_active_premium(p_target_user_id) THEN
    RAISE EXCEPTION 'Kullanıcının zaten aktif premium üyeliği var';
  END IF;
  INSERT INTO public.premium_subscriptions (
    user_id, plan_id, payment_provider, status, started_at, ends_at,
    auto_renew, monthly_bonus_credits_snapshot,
    credit_bonus_percentage_snapshot, duration_months_snapshot
  ) VALUES (
    p_target_user_id, p_plan_id, 'admin', 'active', v_started,
    v_started + make_interval(months => v_plan.duration_months), false,
    v_plan.monthly_bonus_credits, v_plan.credit_bonus_percentage,
    v_plan.duration_months
  ) RETURNING id INTO v_subscription_id;
  INSERT INTO public.admin_premium_grants (
    admin_user_id, user_id, subscription_id, plan_id, reason
  ) VALUES (
    p_admin_user_id, p_target_user_id, v_subscription_id,
    p_plan_id, btrim(p_reason)
  );
  PERFORM public.refresh_user_premium(p_target_user_id);
  v_credits := public.grant_due_premium_credits(p_target_user_id);
  RETURN jsonb_build_object(
    'success', true, 'subscription_id', v_subscription_id,
    'plan_id', p_plan_id,
    'ends_at', v_started + make_interval(months => v_plan.duration_months),
    'credits_added', coalesce((v_credits->>'credits_added')::integer, 0)
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_grant_premium(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_grant_premium(uuid, uuid, text, text) TO service_role;
-- Existing premium functions extended to recognize admin-funded subscriptions.
CREATE OR REPLACE FUNCTION public.active_premium_credit_bonus_percentage(p_user_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_bonus INTEGER := 0;
BEGIN
  IF p_user_id IS NULL OR NOT public.has_active_premium(p_user_id) THEN
    RETURN 0;
  END IF;

  SELECT COALESCE(MAX(source_bonus), 0)::INTEGER
  INTO v_bonus
  FROM (
    SELECT GREATEST(
      COALESCE(
        ps.credit_bonus_percentage_snapshot,
        pp.credit_bonus_percentage,
        0
      ),
      0
    ) AS source_bonus
    FROM public.premium_subscriptions ps
    JOIN public.premium_plans pp ON pp.id = ps.plan_id
    WHERE ps.user_id = p_user_id
      AND ps.payment_provider IN ('iyzico', 'admin')
      AND ps.status = 'active'
      AND ps.ends_at IS NOT NULL
      AND ps.ends_at > NOW()

    UNION ALL

    SELECT GREATEST(
      COALESCE(
        pe.credit_bonus_percentage_snapshot,
        pp.credit_bonus_percentage,
        0
      ),
      0
    ) AS source_bonus
    FROM public.premium_entitlements pe
    JOIN public.premium_plans pp ON pp.id = pe.plan_id
    WHERE pe.user_id = p_user_id
      AND pe.provider = 'revenuecat'
      AND pe.status IN ('active', 'grace_period')
      AND pe.revoked_at IS NULL
      AND COALESCE(pe.grace_period_expires_at, pe.expires_at) IS NOT NULL
      AND COALESCE(pe.grace_period_expires_at, pe.expires_at) > NOW()
  ) benefits;

  RETURN GREATEST(COALESCE(v_bonus, 0), 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.grant_due_premium_credits(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
      AND (
        (
          ps.payment_provider IN ('iyzico', 'admin')
          AND ps.status = 'active'
          AND ps.ends_at > NOW()
        )
        OR
        (
          ps.payment_provider = 'revenuecat'
          AND EXISTS (
            SELECT 1
            FROM public.premium_entitlements pe
            WHERE pe.user_id = ps.user_id
              AND pe.provider = 'revenuecat'
              AND pe.original_transaction_id = ps.provider_original_transaction_id
              AND pe.status IN ('active', 'grace_period')
              AND pe.revoked_at IS NULL
              AND COALESCE(pe.grace_period_expires_at, pe.expires_at) IS NOT NULL
              AND COALESCE(pe.grace_period_expires_at, pe.expires_at) > NOW()
          )
        )
      )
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
$function$;

CREATE OR REPLACE FUNCTION public.has_active_premium(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    EXISTS (
      SELECT 1
      FROM public.premium_subscriptions ps
      WHERE ps.user_id = p_user_id
        AND ps.payment_provider IN ('iyzico', 'admin')
        AND ps.status = 'active'
        AND ps.ends_at IS NOT NULL
        AND ps.ends_at > NOW()
    )
    OR
    EXISTS (
      SELECT 1
      FROM public.premium_entitlements pe
      WHERE pe.user_id = p_user_id
        AND pe.provider = 'revenuecat'
        AND pe.status IN ('active', 'grace_period')
        AND pe.revoked_at IS NULL
        AND COALESCE(pe.grace_period_expires_at, pe.expires_at) IS NOT NULL
        AND COALESCE(pe.grace_period_expires_at, pe.expires_at) > NOW()
    );
$function$;
