BEGIN;

-- ============================================================================
-- TEOSFER — RevenueCat credit refund debt hardening
--
-- Amaç:
--   Bir Google Play kredi paketi iade edildiğinde kullanıcının satın alınan
--   kredilerin bir bölümünü önceden harcamış olması halinde geri alınamayan
--   kredi miktarını kaybetmemek.
--
-- Otorite:
--   revenuecat_credit_purchases.granted_credits - revoked_credits
--
-- Davranış:
--   Kullanıcının kredisi daha sonra herhangi bir güvenilir akıştan artırılırsa,
--   bekleyen RevenueCat iade borcu bu artıştan otomatik mahsup edilir.
--
-- Concurrency:
--   Refund webhook'u RevenueCat purchase satırını kilitlemiş olabilir.
--   Profile credit update'i bu satırı bekleyip lock-order deadlock üretmesin diye
--   FOR UPDATE SKIP LOCKED kullanılır. Atlanan borç bir sonraki kredi artışında
--   tekrar ele alınır.
-- ============================================================================


-- --------------------------------------------------------------------------
-- 1. Outstanding refunded-credit lookup index
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS
  revenuecat_credit_purchases_outstanding_refund_idx
ON public.revenuecat_credit_purchases (
  user_id,
  refunded_at,
  id
)
WHERE status = 'refunded'
  AND revoked_credits < granted_credits;


-- --------------------------------------------------------------------------
-- 2. Central refund-debt offset trigger function
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION
  public.apply_refund_credit_debt_on_profile_increase()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_remaining_increase INTEGER;
  v_apply INTEGER;
  v_total_applied INTEGER := 0;
  v_debt RECORD;
BEGIN
  -- Yalnız gerçek pozitif kredi artışlarını işle.
  IF TG_OP <> 'UPDATE'
     OR NEW.credits IS NULL
     OR OLD.credits IS NULL
     OR NEW.credits <= OLD.credits THEN
    RETURN NEW;
  END IF;

  v_remaining_increase :=
    NEW.credits - OLD.credits;

  -- En eski açık iade borçlarından başlayarak mahsup et.
  --
  -- SKIP LOCKED kritik:
  -- RevenueCat refund webhook'u aynı purchase satırını kilitlemişse burada
  -- bekleyip ters lock sırası üretmek yerine o satırı bu işlem için atlarız.
  -- Borç kaybolmaz; sonraki kredi artışında tekrar değerlendirilir.
  FOR v_debt IN
    SELECT
      rcp.id,
      GREATEST(
        rcp.granted_credits - rcp.revoked_credits,
        0
      ) AS outstanding_credits
    FROM public.revenuecat_credit_purchases AS rcp
    WHERE rcp.user_id = NEW.id
      AND rcp.status = 'refunded'
      AND rcp.revoked_credits < rcp.granted_credits
    ORDER BY
      COALESCE(
        rcp.refunded_at,
        rcp.updated_at,
        rcp.created_at
      ),
      rcp.id
    FOR UPDATE SKIP LOCKED
  LOOP
    EXIT WHEN v_remaining_increase <= 0;

    v_apply :=
      LEAST(
        v_remaining_increase,
        v_debt.outstanding_credits
      );

    IF v_apply > 0 THEN
      UPDATE public.revenuecat_credit_purchases
      SET
        revoked_credits =
          LEAST(
            granted_credits,
            revoked_credits + v_apply
          ),
        updated_at = NOW()
      WHERE id = v_debt.id;

      NEW.credits :=
        NEW.credits - v_apply;

      v_remaining_increase :=
        v_remaining_increase - v_apply;

      v_total_applied :=
        v_total_applied + v_apply;
    END IF;
  END LOOP;

  -- Ayrı bir muhasebe hareketi bırak.
  --
  -- Mahsup hareketini ayrı audit kaydı olarak sakla.
  -- Aynı transaction içindeki kredi hareketlerinin semantik sırası
  -- created_at alanından tek başına çıkarılmamalıdır.
  IF v_total_applied > 0 THEN
    INSERT INTO public.credit_transactions (
      user_id,
      amount,
      balance_after,
      transaction_type,
      description,
      created_at
    )
    VALUES (
      NEW.id,
      -v_total_applied,
      NEW.credits,
      'refund',
      'Google Play iade borcu mahsup edildi',
      NOW()
    );
  END IF;

  RETURN NEW;
END;
$function$;


-- Trigger function doğrudan RPC olarak çağrılamaz.
REVOKE ALL
ON FUNCTION
  public.apply_refund_credit_debt_on_profile_increase()
FROM PUBLIC, anon, authenticated, service_role;


-- --------------------------------------------------------------------------
-- 3. Apply centrally to every positive profiles.credits update
-- --------------------------------------------------------------------------

DROP TRIGGER IF EXISTS
  profiles_refund_credit_debt_offset
ON public.profiles;

CREATE TRIGGER
  profiles_refund_credit_debt_offset
BEFORE UPDATE OF credits
ON public.profiles
FOR EACH ROW
WHEN (NEW.credits > OLD.credits)
EXECUTE FUNCTION
  public.apply_refund_credit_debt_on_profile_increase();


COMMENT ON FUNCTION
  public.apply_refund_credit_debt_on_profile_increase()
IS
  'Offsets future positive profile credit increases against outstanding refunded RevenueCat credit purchases.';


COMMIT;
