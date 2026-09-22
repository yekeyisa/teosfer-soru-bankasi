-- TEOSFER legacy runtime completeness: RevenueCat v3 normalization RPC.
-- Missing-only installation; production function is never replaced.

DO $install$
BEGIN
  IF to_regprocedure('public.apply_revenuecat_subscription_event_v3(text,uuid,text,text,text,text,text,text,timestamptz,timestamptz,timestamptz,timestamptz,timestamptz)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.apply_revenuecat_subscription_event_v3(
        p_event_id text,p_user_id uuid,p_event_type text,p_product_id text,p_plan_id text,
        p_entitlement_key text,p_original_transaction_id text,p_transaction_id text,
        p_expires_at timestamptz,p_grace_period_expires_at timestamptz,p_effective_expires_at timestamptz,
        p_occurred_at timestamptz,p_purchased_at timestamptz
      ) RETURNS jsonb
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
      AS $body$
      DECLARE
        v_plan public.premium_plans%ROWTYPE; v_base_result jsonb; v_entitlement public.premium_entitlements%ROWTYPE;
        v_subscription_user uuid; v_subscription_id uuid; v_is_current_event boolean:=false; v_can_backfill_plan boolean:=false;
        v_is_duplicate boolean:=false; v_is_stale boolean:=false; v_auto_renew boolean:=false; v_is_premium boolean:=false;
        v_grant_result jsonb; v_normalized_event_type text:=upper(coalesce(trim(p_event_type),''));
        v_mirror_status text; v_access_status text;
        v_effective_expires_at timestamptz:=coalesce(p_effective_expires_at,p_grace_period_expires_at,p_expires_at);
      BEGIN
        IF coalesce(trim(p_plan_id),'')='' THEN RAISE EXCEPTION 'RevenueCat plan eşlemesi eksik'; END IF;
        IF coalesce(trim(p_transaction_id),'')='' THEN RAISE EXCEPTION 'RevenueCat transaction kimliği eksik'; END IF;
        SELECT * INTO v_plan FROM public.premium_plans WHERE id=p_plan_id AND is_active=true;
        IF NOT FOUND THEN RAISE EXCEPTION 'RevenueCat ürünü aktif Premium planına eşlenemedi'; END IF;

        v_base_result:=public.apply_revenuecat_subscription_event(
          p_event_id,p_user_id,p_event_type,p_product_id,p_entitlement_key,p_original_transaction_id,p_expires_at,p_occurred_at
        );
        v_is_duplicate:=coalesce((v_base_result->>'duplicate')::boolean,false);
        v_is_stale:=coalesce((v_base_result->>'stale_event')::boolean,false);

        SELECT * INTO v_entitlement FROM public.premium_entitlements
        WHERE provider='revenuecat' AND original_transaction_id=p_original_transaction_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'RevenueCat entitlement normalize edilemedi'; END IF;
        IF v_entitlement.user_id<>p_user_id THEN RAISE EXCEPTION 'RevenueCat transaction başka kullanıcıya bağlı'; END IF;
        v_is_current_event:=v_entitlement.last_event_id=p_event_id;
        v_can_backfill_plan:=v_entitlement.plan_id IS NULL AND v_entitlement.product_id=p_product_id;

        IF v_normalized_event_type<>'PRODUCT_CHANGE' AND (v_is_current_event OR v_can_backfill_plan) THEN
          UPDATE public.premium_entitlements SET plan_id=v_plan.id,
            monthly_bonus_credits_snapshot=greatest(coalesce(v_plan.monthly_bonus_credits,0),0),
            credit_bonus_percentage_snapshot=greatest(coalesce(v_plan.credit_bonus_percentage,0),0),
            duration_months_snapshot=greatest(coalesce(v_plan.duration_months,1),1),updated_at=now()
          WHERE provider='revenuecat' AND original_transaction_id=p_original_transaction_id;
        END IF;

        IF v_is_stale OR (v_is_duplicate AND NOT v_is_current_event) THEN
          v_is_premium:=public.refresh_user_premium(p_user_id);
          RETURN v_base_result||jsonb_build_object('normalized',false,'normalization_pending',false,'ignored_for_normalization',true,'is_premium',v_is_premium);
        END IF;
        IF v_normalized_event_type='PRODUCT_CHANGE' THEN
          v_is_premium:=public.refresh_user_premium(p_user_id);
          RETURN v_base_result||jsonb_build_object('normalized',false,'normalization_pending',false,'product_change_pending',true,'is_premium',v_is_premium);
        END IF;

        v_access_status:=CASE v_normalized_event_type
          WHEN 'INITIAL_PURCHASE' THEN 'active' WHEN 'RENEWAL' THEN 'active' WHEN 'UNCANCELLATION' THEN 'active'
          WHEN 'SUBSCRIPTION_EXTENDED' THEN 'active' WHEN 'REFUND_REVERSED' THEN 'active'
          WHEN 'CANCELLATION' THEN CASE WHEN v_effective_expires_at>now() THEN 'active' ELSE 'expired' END
          WHEN 'SUBSCRIPTION_PAUSED' THEN CASE WHEN v_effective_expires_at>now() THEN 'active' ELSE 'expired' END
          WHEN 'BILLING_ISSUE' THEN CASE WHEN v_effective_expires_at>now() THEN 'grace_period' ELSE 'billing_issue' END
          WHEN 'EXPIRATION' THEN 'expired' WHEN 'REFUND' THEN 'revoked' ELSE v_entitlement.status END;

        UPDATE public.premium_entitlements SET status=v_access_status,expires_at=p_expires_at,
          grace_period_expires_at=CASE WHEN v_normalized_event_type='BILLING_ISSUE' THEN p_grace_period_expires_at ELSE NULL END,
          revoked_at=CASE WHEN v_normalized_event_type='REFUND' THEN coalesce(p_occurred_at,now()) ELSE NULL END,
          updated_at=now()
        WHERE provider='revenuecat' AND original_transaction_id=p_original_transaction_id AND last_event_id=p_event_id;

        SELECT * INTO v_entitlement FROM public.premium_entitlements
        WHERE provider='revenuecat' AND original_transaction_id=p_original_transaction_id FOR UPDATE;
        IF v_entitlement.plan_id IS NULL THEN
          v_is_premium:=public.refresh_user_premium(p_user_id);
          RETURN v_base_result||jsonb_build_object('normalized',false,'normalization_pending',true,'is_premium',v_is_premium);
        END IF;

        SELECT user_id INTO v_subscription_user FROM public.premium_subscriptions
        WHERE payment_provider='revenuecat' AND provider_subscription_id=p_transaction_id FOR UPDATE;
        IF v_subscription_user IS NOT NULL AND v_subscription_user<>p_user_id THEN
          RAISE EXCEPTION 'RevenueCat billing transaction başka kullanıcıya bağlı';
        END IF;

        v_mirror_status:=CASE v_normalized_event_type WHEN 'CANCELLATION' THEN 'cancelled' WHEN 'SUBSCRIPTION_PAUSED' THEN 'cancelled'
          WHEN 'BILLING_ISSUE' THEN 'billing_issue' WHEN 'EXPIRATION' THEN 'expired' WHEN 'REFUND' THEN 'revoked' ELSE 'active' END;
        v_auto_renew:=v_mirror_status IN ('active','grace_period','billing_issue');

        INSERT INTO public.premium_subscriptions(
          user_id,plan_id,payment_provider,provider_subscription_id,provider_original_transaction_id,provider_payment_id,
          status,started_at,ends_at,auto_renew,monthly_bonus_credits_snapshot,credit_bonus_percentage_snapshot,duration_months_snapshot
        ) VALUES(
          p_user_id,v_entitlement.plan_id,'revenuecat',p_transaction_id,p_original_transaction_id,NULL,v_mirror_status,
          coalesce(p_purchased_at,p_occurred_at,now()),v_effective_expires_at,v_auto_renew,
          v_entitlement.monthly_bonus_credits_snapshot,v_entitlement.credit_bonus_percentage_snapshot,v_entitlement.duration_months_snapshot
        )
        ON CONFLICT (payment_provider,provider_subscription_id) WHERE provider_subscription_id IS NOT NULL
        DO UPDATE SET plan_id=excluded.plan_id,provider_original_transaction_id=excluded.provider_original_transaction_id,
          status=excluded.status,ends_at=excluded.ends_at,auto_renew=excluded.auto_renew,
          monthly_bonus_credits_snapshot=excluded.monthly_bonus_credits_snapshot,
          credit_bonus_percentage_snapshot=excluded.credit_bonus_percentage_snapshot,
          duration_months_snapshot=excluded.duration_months_snapshot,updated_at=now()
        RETURNING id INTO v_subscription_id;

        v_grant_result:=public.grant_due_premium_credits(p_user_id);
        v_is_premium:=public.refresh_user_premium(p_user_id);
        RETURN v_base_result||jsonb_build_object('normalized',true,'normalization_pending',false,'subscription_id',v_subscription_id,
          'plan_id',v_entitlement.plan_id,'provider_transaction_id',p_transaction_id,'effective_expires_at',v_effective_expires_at,
          'grant_result',v_grant_result,'is_premium',v_is_premium);
      END;
      $body$;
    $ddl$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.apply_revenuecat_subscription_event_v3(text,uuid,text,text,text,text,text,text,timestamptz,timestamptz,timestamptz,timestamptz,timestamptz) FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.apply_revenuecat_subscription_event_v3(text,uuid,text,text,text,text,text,text,timestamptz,timestamptz,timestamptz,timestamptz,timestamptz) TO service_role';
  END IF;
END $install$;
