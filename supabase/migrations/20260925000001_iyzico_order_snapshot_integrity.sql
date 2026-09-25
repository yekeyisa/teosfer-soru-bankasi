BEGIN;

-- ============================================================================
-- TEOSFER — Iyzico immutable order snapshot + settlement integrity
--
-- Hedef:
--   1) Checkout anındaki fiyat ve dijital hakları commerce_orders üzerinde
--      immutable olarak dondurmak.
--   2) Settlement sırasında güncel credit_packages / premium_plans haklarını
--      yeniden otorite kabul etmemek.
--   3) Kredi satın alımındaki Premium kredi bonusunu da checkout anında
--      dondurmak.
--   4) Açık siparişin katalog kaydının settlement öncesinde silinmesini veya
--      kimliğinin değiştirilmesini engellemek.
--   5) Mevcut order FOR UPDATE + provider doğrulama + settlement idempotency
--      yapısını korumak.
--
-- Snapshot version 1:
--
-- CREDIT:
--   snapshot_product_name
--   snapshot_base_credits
--   snapshot_purchase_bonus_percentage
--   snapshot_purchase_bonus_credits
--   snapshot_total_credits
--
-- PREMIUM:
--   snapshot_product_name
--   snapshot_duration_months
--   snapshot_monthly_bonus_credits
--   snapshot_plan_credit_bonus_percentage
--
-- amount / currency / product_id / order_kind zaten commerce_orders sözleşme
-- alanlarıdır ve bu migration ile immutable kabul edilir.
-- ============================================================================


-- ============================================================================
-- 1. Snapshot kolonları
--
-- NULL snapshot_version yalnız migration öncesinden kalmış tarihsel,
-- zaten sonuçlanmış siparişleri temsil edebilir.
--
-- Bu migration'dan sonra oluşturulan HER yeni order trigger tarafından
-- snapshot_version = 1 taşımaya zorlanır.
-- ============================================================================

ALTER TABLE public.commerce_orders
  ADD COLUMN IF NOT EXISTS snapshot_version INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot_product_name TEXT,
  ADD COLUMN IF NOT EXISTS snapshot_base_credits INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot_purchase_bonus_percentage INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot_purchase_bonus_credits INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot_total_credits INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot_duration_months INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot_monthly_bonus_credits INTEGER,
  ADD COLUMN IF NOT EXISTS snapshot_plan_credit_bonus_percentage INTEGER;


-- ============================================================================
-- 2. Snapshot yapısal bütünlük constraint'leri
-- ============================================================================

DO $block$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.commerce_orders'::regclass
      AND conname = 'commerce_orders_snapshot_version_check'
  ) THEN
    ALTER TABLE public.commerce_orders
      ADD CONSTRAINT commerce_orders_snapshot_version_check
      CHECK (
        snapshot_version IS NULL
        OR snapshot_version = 1
      );
  END IF;


  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.commerce_orders'::regclass
      AND conname = 'commerce_orders_snapshot_shape_check'
  ) THEN
    ALTER TABLE public.commerce_orders
      ADD CONSTRAINT commerce_orders_snapshot_shape_check
      CHECK (
        snapshot_version IS NULL

        OR

        (
          NULLIF(
            BTRIM(snapshot_product_name),
            ''
          ) IS NOT NULL

          AND

          (
            -- ---------------------------------------------------------------
            -- CREDIT snapshot
            -- ---------------------------------------------------------------
            (
              order_kind = 'credit'

              AND snapshot_base_credits IS NOT NULL
              AND snapshot_base_credits > 0

              AND snapshot_purchase_bonus_percentage IS NOT NULL
              AND snapshot_purchase_bonus_percentage BETWEEN 0 AND 100

              AND snapshot_purchase_bonus_credits IS NOT NULL
              AND snapshot_purchase_bonus_credits >= 0

              AND snapshot_total_credits IS NOT NULL
              AND snapshot_total_credits > 0

              AND snapshot_purchase_bonus_credits =
                FLOOR(
                  snapshot_base_credits::NUMERIC
                  * snapshot_purchase_bonus_percentage::NUMERIC
                  / 100
                )::INTEGER

              AND snapshot_total_credits =
                snapshot_base_credits
                + snapshot_purchase_bonus_credits

              AND snapshot_duration_months IS NULL
              AND snapshot_monthly_bonus_credits IS NULL
              AND snapshot_plan_credit_bonus_percentage IS NULL
            )

            OR

            -- ---------------------------------------------------------------
            -- PREMIUM snapshot
            -- ---------------------------------------------------------------
            (
              order_kind = 'premium'

              AND snapshot_base_credits IS NULL
              AND snapshot_purchase_bonus_percentage IS NULL
              AND snapshot_purchase_bonus_credits IS NULL
              AND snapshot_total_credits IS NULL

              AND snapshot_duration_months IS NOT NULL
              AND snapshot_duration_months BETWEEN 1 AND 120

              AND snapshot_monthly_bonus_credits IS NOT NULL
              AND snapshot_monthly_bonus_credits >= 0

              AND snapshot_plan_credit_bonus_percentage IS NOT NULL
              AND snapshot_plan_credit_bonus_percentage BETWEEN 0 AND 100
            )
          )
        )
      );
  END IF;
END;
$block$;


-- ============================================================================
-- 3. Deployment fail-closed kontrolü
--
-- Snapshot'sız initiated/processing order varsa bu migration devam etmez.
-- Çünkü o siparişin checkout anındaki haklarını güncel katalogdan tahmin etmek
-- finansal olarak güvenli değildir.
-- ============================================================================

DO $block$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.commerce_orders co
    WHERE co.status IN (
      'initiated',
      'processing'
    )
      AND co.snapshot_version IS NULL
  ) THEN
    RAISE EXCEPTION
      'Snapshot migration uygulanmadan önce snapshot bulunmayan açık commerce_orders siparişleri kapatılmalı veya manuel uzlaştırılmalıdır.';
  END IF;
END;
$block$;


-- ============================================================================
-- 4. Order contract + snapshot immutability
--
-- İzin verilen yaşam döngüsü değişiklikleri:
--   provider_token
--   provider_payment_id
--   status
--   settled_at
--
-- Değiştirilemeyen sözleşme:
--   user
--   order kind
--   product
--   amount
--   currency
--   provider
--   created_at
--   bütün snapshot alanları
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enforce_commerce_order_snapshot_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.snapshot_version IS DISTINCT FROM 1 THEN
      RAISE EXCEPTION
        'Yeni commerce order tam ürün snapshotı içermelidir.'
        USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
  END IF;


  IF NEW.user_id IS DISTINCT FROM OLD.user_id

     OR NEW.order_kind IS DISTINCT FROM OLD.order_kind

     OR NEW.product_id IS DISTINCT FROM OLD.product_id

     OR NEW.amount IS DISTINCT FROM OLD.amount

     OR NEW.currency IS DISTINCT FROM OLD.currency

     OR NEW.provider IS DISTINCT FROM OLD.provider

     OR NEW.created_at IS DISTINCT FROM OLD.created_at

     OR NEW.snapshot_version IS DISTINCT FROM OLD.snapshot_version

     OR NEW.snapshot_product_name
          IS DISTINCT FROM OLD.snapshot_product_name

     OR NEW.snapshot_base_credits
          IS DISTINCT FROM OLD.snapshot_base_credits

     OR NEW.snapshot_purchase_bonus_percentage
          IS DISTINCT FROM OLD.snapshot_purchase_bonus_percentage

     OR NEW.snapshot_purchase_bonus_credits
          IS DISTINCT FROM OLD.snapshot_purchase_bonus_credits

     OR NEW.snapshot_total_credits
          IS DISTINCT FROM OLD.snapshot_total_credits

     OR NEW.snapshot_duration_months
          IS DISTINCT FROM OLD.snapshot_duration_months

     OR NEW.snapshot_monthly_bonus_credits
          IS DISTINCT FROM OLD.snapshot_monthly_bonus_credits

     OR NEW.snapshot_plan_credit_bonus_percentage
          IS DISTINCT FROM OLD.snapshot_plan_credit_bonus_percentage THEN

    RAISE EXCEPTION
      'Commerce order sözleşme ve snapshot alanları immutable''dır.'
      USING ERRCODE = '23514';
  END IF;


  -- Bir provider token bir kez bağlandıktan sonra başka token ile değiştirilemez.
  IF OLD.provider_token IS NOT NULL
     AND NEW.provider_token IS DISTINCT FROM OLD.provider_token THEN
    RAISE EXCEPTION
      'Commerce order provider token değiştirilemez.'
      USING ERRCODE = '23514';
  END IF;


  -- Provider payment kimliği bir kez bağlandıktan sonra değiştirilemez.
  IF OLD.provider_payment_id IS NOT NULL
     AND NEW.provider_payment_id IS DISTINCT FROM OLD.provider_payment_id THEN
    RAISE EXCEPTION
      'Commerce order provider payment kimliği değiştirilemez.'
      USING ERRCODE = '23514';
  END IF;


  -- Settlement zamanı bir kez yazıldıktan sonra tekrar değiştirilemez.
  IF OLD.settled_at IS NOT NULL
     AND NEW.settled_at IS DISTINCT FROM OLD.settled_at THEN
    RAISE EXCEPTION
      'Commerce order settlement zamanı değiştirilemez.'
      USING ERRCODE = '23514';
  END IF;


  RETURN NEW;
END;
$function$;


REVOKE ALL
ON FUNCTION public.enforce_commerce_order_snapshot_immutability()
FROM PUBLIC, anon, authenticated, service_role;


DROP TRIGGER IF EXISTS trg_commerce_order_snapshot_immutability
ON public.commerce_orders;


CREATE TRIGGER trg_commerce_order_snapshot_immutability
BEFORE INSERT OR UPDATE
ON public.commerce_orders
FOR EACH ROW
EXECUTE FUNCTION public.enforce_commerce_order_snapshot_immutability();


-- ============================================================================
-- 5. Açık sipariş varken katalog ürün kimliğinin silinmesini/değişmesini engelle
--
-- Settlement hakları canlı katalogdan okunmayacak; buna rağmen:
--
-- purchases.package_id -> credit_packages
-- premium_subscriptions.plan_id -> premium_plans
--
-- ilişkileri nedeniyle settlement tamamlanana kadar referans satırı mevcut
-- kalmalıdır.
--
-- Fiyat / kredi / bonus / süre gibi diğer katalog alanları değişebilir;
-- açık sipariş bundan etkilenmez çünkü snapshot kullanır.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.guard_catalog_identity_for_open_commerce_order()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_order_kind TEXT;
BEGIN
  IF TG_TABLE_NAME = 'credit_packages' THEN
    v_order_kind := 'credit';

  ELSIF TG_TABLE_NAME = 'premium_plans' THEN
    v_order_kind := 'premium';

  ELSE
    RAISE EXCEPTION
      'Desteklenmeyen katalog tablosu: %',
      TG_TABLE_NAME;
  END IF;


  -- Kimlik değişmiyorsa normal katalog UPDATE işlemine izin ver.
  -- Fiyat/hak değişiklikleri açık sipariş snapshotını etkilemez.
  IF TG_OP = 'UPDATE'
     AND NEW.id IS NOT DISTINCT FROM OLD.id THEN
    RETURN NEW;
  END IF;


  IF EXISTS (
    SELECT 1
    FROM public.commerce_orders co
    WHERE co.order_kind = v_order_kind
      AND co.product_id = OLD.id
      AND co.status IN (
        'initiated',
        'processing'
      )
  ) THEN
    RAISE EXCEPTION
      'Açık ödeme siparişi bulunan katalog ürünü silinemez veya kimliği değiştirilemez.'
      USING ERRCODE = '23514';
  END IF;


  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$function$;


REVOKE ALL
ON FUNCTION public.guard_catalog_identity_for_open_commerce_order()
FROM PUBLIC, anon, authenticated, service_role;


DROP TRIGGER IF EXISTS trg_credit_packages_open_order_identity_guard
ON public.credit_packages;


CREATE TRIGGER trg_credit_packages_open_order_identity_guard
BEFORE DELETE OR UPDATE OF id
ON public.credit_packages
FOR EACH ROW
EXECUTE FUNCTION public.guard_catalog_identity_for_open_commerce_order();


DROP TRIGGER IF EXISTS trg_premium_plans_open_order_identity_guard
ON public.premium_plans;


CREATE TRIGGER trg_premium_plans_open_order_identity_guard
BEFORE DELETE OR UPDATE OF id
ON public.premium_plans
FOR EACH ROW
EXECUTE FUNCTION public.guard_catalog_identity_for_open_commerce_order();


-- ============================================================================
-- 6. Snapshot-authoritative Iyzico settlement
--
-- Kritik değişiklik:
--
-- ESKİ:
--   settlement -> credit_packages / premium_plans yeniden okunur
--              -> güncel katalog hakkı teslim edilir
--
-- YENİ:
--   settlement -> yalnız commerce_orders snapshot okunur
--              -> checkout anındaki sözleşme teslim edilir
--
-- Canlı katalog:
--   * fiyat otoritesi DEĞİL
--   * kredi miktarı otoritesi DEĞİL
--   * Premium süre/bonus otoritesi DEĞİL
-- ============================================================================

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
AS $function$
DECLARE
  v_order public.commerce_orders%ROWTYPE;

  v_subscription_id UUID;

  v_grant_result JSONB;

  v_new_balance INTEGER;

  v_bonus_percentage INTEGER := 0;

  v_bonus_credits INTEGER := 0;

  v_total_credits INTEGER := 0;

  v_duration_months INTEGER := 1;

  v_is_premium BOOLEAN := FALSE;
BEGIN
  -- --------------------------------------------------------------------------
  -- Request validation
  -- --------------------------------------------------------------------------

  IF p_order_id IS NULL

     OR COALESCE(
          BTRIM(p_provider_token),
          ''
        ) = ''

     OR COALESCE(
          BTRIM(p_payment_id),
          ''
        ) = ''

     OR p_paid_price IS NULL

     OR p_paid_price <= 0

     OR UPPER(
          COALESCE(
            BTRIM(p_currency),
            ''
          )
        ) <> 'TRY'

     OR p_expected_kind NOT IN (
          'credit',
          'premium'
        ) THEN

    RAISE EXCEPTION
      'Geçersiz ödeme settlement girdisi'
      USING ERRCODE = '22023';
  END IF;


  -- --------------------------------------------------------------------------
  -- Canonical order lock
  -- --------------------------------------------------------------------------

  SELECT co.*
  INTO v_order
  FROM public.commerce_orders co
  WHERE co.id = p_order_id
  FOR UPDATE;


  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Ödeme siparişi bulunamadı'
      USING ERRCODE = 'P0002';
  END IF;


  -- --------------------------------------------------------------------------
  -- Provider/order/payment contract validation
  -- --------------------------------------------------------------------------

  IF v_order.provider <> 'iyzico'

     OR v_order.order_kind <> p_expected_kind

     OR v_order.provider_token
          IS DISTINCT FROM p_provider_token

     OR UPPER(
          COALESCE(
            v_order.currency,
            ''
          )
        ) <> 'TRY'

     OR ROUND(
          v_order.amount,
          2
        ) <> ROUND(
          p_paid_price,
          2
        ) THEN

    RAISE EXCEPTION
      'Ödeme siparişi doğrulaması başarısız'
      USING ERRCODE = '22023';
  END IF;


  -- --------------------------------------------------------------------------
  -- Settlement idempotency
  -- --------------------------------------------------------------------------

  IF v_order.status = 'settled' THEN

    IF v_order.provider_payment_id
         IS DISTINCT FROM p_payment_id THEN

      RAISE EXCEPTION
        'Settled sipariş farklı ödeme kimliğiyle tekrarlandı'
        USING ERRCODE = '23505';
    END IF;


    RETURN jsonb_build_object(
      'success',
      TRUE,

      'already_processed',
      TRUE,

      'order_id',
      v_order.id,

      'order_kind',
      v_order.order_kind,

      'product_id',
      v_order.product_id
    );
  END IF;


  IF v_order.status NOT IN (
       'initiated',
       'processing'
     ) THEN

    RAISE EXCEPTION
      'Ödeme siparişi settlement için uygun durumda değil'
      USING ERRCODE = '23514';
  END IF;


  IF v_order.provider_payment_id IS NOT NULL
     AND v_order.provider_payment_id <> p_payment_id THEN

    RAISE EXCEPTION
      'Ödeme siparişi farklı provider payment id ile bağlı'
      USING ERRCODE = '23505';
  END IF;


  -- --------------------------------------------------------------------------
  -- Snapshot contract must exist
  -- --------------------------------------------------------------------------

  IF v_order.snapshot_version IS DISTINCT FROM 1

     OR NULLIF(
          BTRIM(
            v_order.snapshot_product_name
          ),
          ''
        ) IS NULL THEN

    RAISE EXCEPTION
      'Ödeme siparişi ürün snapshotı eksik veya geçersiz'
      USING ERRCODE = '23514';
  END IF;


  -- Provider payment id aynı kilitli order üzerinde transaction içinde bağlanır.
  UPDATE public.commerce_orders co
  SET
    status = 'processing',
    provider_payment_id = p_payment_id
  WHERE co.id = v_order.id;


  -- ==========================================================================
  -- CREDIT ORDER
  -- ==========================================================================

  IF v_order.order_kind = 'credit' THEN

    -- Snapshot kendi içinde yeniden doğrulanır.
    IF v_order.snapshot_base_credits IS NULL

       OR v_order.snapshot_base_credits <= 0

       OR v_order.snapshot_purchase_bonus_percentage IS NULL

       OR v_order.snapshot_purchase_bonus_percentage NOT BETWEEN 0 AND 100

       OR v_order.snapshot_purchase_bonus_credits IS NULL

       OR v_order.snapshot_purchase_bonus_credits < 0

       OR v_order.snapshot_total_credits IS NULL

       OR v_order.snapshot_total_credits <= 0

       OR v_order.snapshot_purchase_bonus_credits <>
            FLOOR(
              v_order.snapshot_base_credits::NUMERIC
              * v_order.snapshot_purchase_bonus_percentage::NUMERIC
              / 100
            )::INTEGER

       OR v_order.snapshot_total_credits <>
            (
              v_order.snapshot_base_credits
              + v_order.snapshot_purchase_bonus_credits
            ) THEN

      RAISE EXCEPTION
        'Kredi siparişi snapshot bütünlüğü geçersiz'
        USING ERRCODE = '23514';
    END IF;


    v_bonus_percentage :=
      v_order.snapshot_purchase_bonus_percentage;

    v_bonus_credits :=
      v_order.snapshot_purchase_bonus_credits;

    v_total_credits :=
      v_order.snapshot_total_credits;


    -- ------------------------------------------------------------------------
    -- Credit grant
    -- ------------------------------------------------------------------------

    UPDATE public.profiles p
    SET
      credits =
        COALESCE(
          p.credits,
          0
        )
        + v_total_credits,

      updated_at =
        NOW()

    WHERE p.id =
            v_order.user_id

    RETURNING p.credits
    INTO v_new_balance;


    IF NOT FOUND THEN
      RAISE EXCEPTION
        'Kullanıcı profili bulunamadı'
        USING ERRCODE = 'P0002';
    END IF;


    -- Katalog hakları burada tekrar okunmaz.
    INSERT INTO public.purchases (
      user_id,
      package_id,
      payment_provider,
      provider_payment_id,
      amount,
      status
    )
    VALUES (
      v_order.user_id,
      v_order.product_id,
      'iyzico',
      p_payment_id,
      p_paid_price,
      'completed'
    );


    INSERT INTO public.credit_transactions (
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
          v_order.snapshot_product_name
          || ' satın alımı + Premium %'
          || v_bonus_percentage
          || ' bonus'

        ELSE
          v_order.snapshot_product_name
          || ' satın alımı'
      END
    );


  -- ==========================================================================
  -- PREMIUM ORDER
  -- ==========================================================================

  ELSE

    IF v_order.snapshot_duration_months IS NULL

       OR v_order.snapshot_duration_months NOT BETWEEN 1 AND 120

       OR v_order.snapshot_monthly_bonus_credits IS NULL

       OR v_order.snapshot_monthly_bonus_credits < 0

       OR v_order.snapshot_plan_credit_bonus_percentage IS NULL

       OR v_order.snapshot_plan_credit_bonus_percentage
            NOT BETWEEN 0 AND 100 THEN

      RAISE EXCEPTION
        'Premium siparişi snapshot bütünlüğü geçersiz'
        USING ERRCODE = '23514';
    END IF;


    v_duration_months :=
      v_order.snapshot_duration_months;


    IF NOT EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id =
              v_order.user_id
    ) THEN
      RAISE EXCEPTION
        'Kullanıcı profili bulunamadı'
        USING ERRCODE = 'P0002';
    END IF;


    -- ------------------------------------------------------------------------
    -- Premium subscription
    --
    -- Süre ve bonus snapshotları doğrudan ORDER snapshotından kopyalanır.
    -- premium_plans fiyat/hak kolonları settlement sırasında okunmaz.
    -- ------------------------------------------------------------------------

    INSERT INTO public.premium_subscriptions (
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

      v_order.product_id,

      'iyzico',

      p_payment_id,

      'active',

      NOW(),

      NOW()
        + make_interval(
            months => v_duration_months
          ),

      FALSE,

      v_order.snapshot_monthly_bonus_credits,

      v_order.snapshot_plan_credit_bonus_percentage,

      v_duration_months
    )
    RETURNING id
    INTO v_subscription_id;


    -- premium_subscriptions üzerindeki snapshot kolonları dolu olduğundan
    -- grant_due_premium_credits katalog değerini değil subscription snapshotını
    -- kullanır.
    v_grant_result :=
      public.grant_due_premium_credits(
        v_order.user_id
      );


    v_new_balance :=
      NULLIF(
        v_grant_result ->> 'new_balance',
        ''
      )::INTEGER;


    v_is_premium :=
      public.refresh_user_premium(
        v_order.user_id
      );
  END IF;


  -- ==========================================================================
  -- Order finalization
  --
  -- Yukarıdaki herhangi bir işlem hata verirse aynı PostgreSQL transaction'ı
  -- rollback olur; order settled durumuna geçmez.
  -- ==========================================================================

  UPDATE public.commerce_orders co
  SET
    status = 'settled',

    provider_payment_id =
      p_payment_id,

    settled_at =
      NOW()

  WHERE co.id =
          v_order.id;


  RETURN jsonb_build_object(
    'success',
    TRUE,

    'already_processed',
    FALSE,

    'order_id',
    v_order.id,

    'order_kind',
    v_order.order_kind,

    'product_id',
    v_order.product_id,

    'new_balance',
    v_new_balance,

    'is_premium',
    CASE
      WHEN v_order.order_kind = 'premium'
        THEN v_is_premium
      ELSE NULL
    END
  );
END;
$function$;


-- ============================================================================
-- Settlement RPC yalnız güvenilir server/service_role yüzeyidir.
-- ============================================================================

REVOKE ALL
ON FUNCTION public.settle_iyzico_commerce_order(
  UUID,
  TEXT,
  TEXT,
  NUMERIC,
  TEXT,
  TEXT
)
FROM PUBLIC, anon, authenticated, service_role;


GRANT EXECUTE
ON FUNCTION public.settle_iyzico_commerce_order(
  UUID,
  TEXT,
  TEXT,
  NUMERIC,
  TEXT,
  TEXT
)
TO service_role;


COMMENT ON FUNCTION public.settle_iyzico_commerce_order(
  UUID,
  TEXT,
  TEXT,
  NUMERIC,
  TEXT,
  TEXT
) IS
  'Iyzico settlement authority. Paid amount is verified against immutable commerce order amount and digital rights are delivered exclusively from the checkout-time order snapshot.';


COMMENT ON COLUMN public.commerce_orders.snapshot_version IS
  'Immutable commerce contract snapshot schema version. New orders use version 1.';


COMMENT ON COLUMN public.commerce_orders.snapshot_base_credits IS
  'Credit order base credits frozen at checkout time.';


COMMENT ON COLUMN public.commerce_orders.snapshot_purchase_bonus_percentage IS
  'Premium credit-purchase bonus percentage frozen at checkout time.';


COMMENT ON COLUMN public.commerce_orders.snapshot_purchase_bonus_credits IS
  'Calculated Premium bonus credits frozen at checkout time.';


COMMENT ON COLUMN public.commerce_orders.snapshot_total_credits IS
  'Total credits to grant after successful settlement, frozen at checkout time.';


COMMENT ON COLUMN public.commerce_orders.snapshot_duration_months IS
  'Premium membership duration frozen at checkout time.';


COMMENT ON COLUMN public.commerce_orders.snapshot_monthly_bonus_credits IS
  'Premium monthly bonus credits frozen at checkout time.';


COMMENT ON COLUMN public.commerce_orders.snapshot_plan_credit_bonus_percentage IS
  'Premium plan credit purchase bonus percentage frozen at checkout time.';


COMMIT;