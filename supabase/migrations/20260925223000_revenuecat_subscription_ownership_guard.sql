BEGIN;

CREATE OR REPLACE FUNCTION public.guard_revenuecat_subscription_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_entitlement_user_id UUID;
BEGIN
  -- Web/Iyzico kayıtlarını etkilemez.
  IF LOWER(COALESCE(NEW.payment_provider, '')) <> 'revenuecat' THEN
    RETURN NEW;
  END IF;

  IF COALESCE(BTRIM(NEW.provider_subscription_id), '') = ''
     OR COALESCE(BTRIM(NEW.provider_original_transaction_id), '') = '' THEN
    RAISE EXCEPTION
      'RevenueCat abonelik işlem kimliği eksik'
      USING ERRCODE = '23502';
  END IF;

  SELECT pe.user_id
  INTO v_entitlement_user_id
  FROM public.premium_entitlements AS pe
  WHERE pe.provider = 'revenuecat'
    AND pe.original_transaction_id =
      NEW.provider_original_transaction_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'RevenueCat aboneliğine ait doğrulanmış entitlement bulunamadı'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_entitlement_user_id IS DISTINCT FROM NEW.user_id THEN
    RAISE EXCEPTION
      'RevenueCat abonelik işlemi başka kullanıcıya bağlı'
      USING ERRCODE = '42501';
  END IF;

  -- Mevcut bir RevenueCat satırının kullanıcı sahipliği değiştirilemez.
  IF TG_OP = 'UPDATE'
     AND OLD.user_id IS DISTINCT FROM NEW.user_id THEN
    RAISE EXCEPTION
      'RevenueCat abonelik kullanıcı sahipliği değiştirilemez'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL
ON FUNCTION public.guard_revenuecat_subscription_ownership()
FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS
  guard_revenuecat_subscription_ownership_trigger
ON public.premium_subscriptions;

CREATE TRIGGER guard_revenuecat_subscription_ownership_trigger
BEFORE INSERT OR UPDATE
ON public.premium_subscriptions
FOR EACH ROW
EXECUTE FUNCTION public.guard_revenuecat_subscription_ownership();

COMMIT;