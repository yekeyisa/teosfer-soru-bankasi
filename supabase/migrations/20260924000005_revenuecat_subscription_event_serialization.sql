BEGIN;

-- ============================================================================
-- TEOSFER — RevenueCat subscription event serialization hardening
--
-- Amaç:
--   * Aynı RevenueCat original_transaction_id için eşzamanlı webhook'ları
--     transaction seviyesinde serialize etmek.
--   * Entitlement satırı henüz mevcut değilken SELECT ... FOR UPDATE'ın
--     sağlayamadığı "ilk INSERT" yarışını kapatmak.
--   * Event sırasını occurred_at + event rank üzerinden atomik korumak.
--   * Eski bir RENEWAL / INITIAL_PURCHASE / CANCELLATION event'inin daha yeni
--     EXPIRATION / REFUND gibi authoritative state'i ezmesini engellemek.
--   * apply_revenuecat_subscription_event_v3 çağrısının geri kalan
--     normalization / premium_subscriptions mirror adımlarını da aynı
--     transaction-level advisory lock altında tutmak.
--
-- Sıralama:
--   1. Daha yeni occurred_at kazanır.
--   2. Aynı occurred_at değerinde daha yüksek event rank kazanır.
--   3. Aynı occurred_at + aynı rank durumunda mevcut uygulanmış state korunur.
--
-- Event rank:
--   REFUND                 100
--   EXPIRATION              90
--   REFUND_REVERSED         85
--   RENEWAL                 80
--   UNCANCELLATION          80
--   SUBSCRIPTION_EXTENDED   75
--   INITIAL_PURCHASE        70
--   PRODUCT_CHANGE          65
--   BILLING_ISSUE           55
--   CANCELLATION            50
--   SUBSCRIPTION_PAUSED     50
--
-- Not:
--   apply_revenuecat_subscription_event_v3 bu temel fonksiyonu aynı
--   PostgreSQL transaction'ı içerisinde çağırır.
--
--   pg_advisory_xact_lock transaction sonuna kadar tutulduğu için temel
--   fonksiyon döndükten sonra da v3'ün entitlement normalization,
--   premium_subscriptions mirror, premium credit grant ve profile refresh
--   işlemleri tamamlanana kadar kilit bırakılmaz.
-- ============================================================================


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
AS $function$
DECLARE
  v_event_id TEXT :=
    BTRIM(
      COALESCE(
        p_event_id,
        ''
      )
    );

  v_event_type TEXT :=
    UPPER(
      BTRIM(
        COALESCE(
          p_event_type,
          ''
        )
      )
    );

  v_product_id TEXT :=
    BTRIM(
      COALESCE(
        p_product_id,
        ''
      )
    );

  v_entitlement_key TEXT :=
    BTRIM(
      COALESCE(
        p_entitlement_key,
        ''
      )
    );

  v_original_transaction_id TEXT :=
    BTRIM(
      COALESCE(
        p_original_transaction_id,
        ''
      )
    );

  v_status TEXT;
  v_event_rank INTEGER;

  v_revoked_at TIMESTAMPTZ :=
    NULL;

  v_existing_user UUID;

  v_existing_event_at TIMESTAMPTZ;

  v_existing_event_rank INTEGER :=
    0;

  v_inserted_event UUID;

  v_applied_entitlement UUID;

  v_is_premium BOOLEAN;

  v_occurred_at TIMESTAMPTZ :=
    COALESCE(
      p_occurred_at,
      NOW()
    );
BEGIN
  -- --------------------------------------------------------------------------
  -- 1. Required provider identity fields
  -- --------------------------------------------------------------------------

  IF v_event_id = ''
     OR p_user_id IS NULL
     OR v_product_id = ''
     OR v_entitlement_key = ''
     OR v_original_transaction_id = '' THEN
    RAISE EXCEPTION
      'Eksik RevenueCat event alanı'
      USING ERRCODE = '23502';
  END IF;


  -- --------------------------------------------------------------------------
  -- 2. User mapping must already exist
  -- --------------------------------------------------------------------------

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_user_id
  ) THEN
    RAISE EXCEPTION
      'RevenueCat kullanıcı eşlemesi bulunamadı'
      USING ERRCODE = 'P0002';
  END IF;


  -- --------------------------------------------------------------------------
  -- 3. Normalize RevenueCat provider event into entitlement state + rank
  --
  -- occurred_at is the primary chronology authority.
  -- rank is only a tie-breaker when RevenueCat emits multiple events carrying
  -- the exact same event timestamp.
  -- --------------------------------------------------------------------------

  CASE v_event_type
    WHEN 'INITIAL_PURCHASE' THEN
      v_status :=
        'active';

      v_event_rank :=
        70;


    WHEN 'RENEWAL' THEN
      v_status :=
        'active';

      v_event_rank :=
        80;


    WHEN 'UNCANCELLATION' THEN
      v_status :=
        'active';

      v_event_rank :=
        80;


    WHEN 'PRODUCT_CHANGE' THEN
      v_status :=
        'active';

      v_event_rank :=
        65;


    WHEN 'SUBSCRIPTION_EXTENDED' THEN
      v_status :=
        'active';

      v_event_rank :=
        75;


    WHEN 'REFUND_REVERSED' THEN
      v_status :=
        'active';

      v_event_rank :=
        85;


    WHEN 'CANCELLATION' THEN
      -- Cancellation is renewal intent, not immediate access revocation.
      -- v3 later converts provider state into current access state by checking
      -- the effective expiration timestamp.
      v_status :=
        'cancelled';

      v_event_rank :=
        50;


    WHEN 'SUBSCRIPTION_PAUSED' THEN
      -- Google Play pause becomes effective at the end of the current period.
      v_status :=
        'cancelled';

      v_event_rank :=
        50;


    WHEN 'BILLING_ISSUE' THEN
      -- Billing issue / grace does not revoke access before authoritative
      -- expiration.
      v_status :=
        'billing_issue';

      v_event_rank :=
        55;


    WHEN 'EXPIRATION' THEN
      v_status :=
        'expired';

      v_event_rank :=
        90;


    WHEN 'REFUND' THEN
      v_status :=
        'revoked';

      v_event_rank :=
        100;

      v_revoked_at :=
        v_occurred_at;


    ELSE
      RAISE EXCEPTION
        'Desteklenmeyen RevenueCat event tipi: %',
        v_event_type
        USING ERRCODE = '22000';
  END CASE;


  -- --------------------------------------------------------------------------
  -- 4. Canonical per-subscription transaction serialization
  --
  -- SELECT ... FOR UPDATE cannot lock a row that does not exist yet.
  --
  -- Two concurrent first-time webhook events for the same
  -- original_transaction_id could therefore both observe "no entitlement"
  -- before attempting INSERT.
  --
  -- pg_advisory_xact_lock closes that gap.
  --
  -- The key is deterministic for:
  --   provider + subscription original_transaction_id
  --
  -- The lock remains held until the OUTER PostgreSQL transaction ends.
  --
  -- Because v3 calls this function inside the same PostgREST RPC transaction,
  -- the lock remains active while v3 subsequently normalizes:
  --   premium_entitlements
  --   premium_subscriptions
  --   premium credits
  --   profile Premium cache
  --
  -- A theoretical 64-bit hash collision can only serialize unrelated
  -- subscriptions. It cannot weaken correctness or permit concurrent mutation.
  -- --------------------------------------------------------------------------

  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      'teosfer:revenuecat:subscription:'
      || v_original_transaction_id,
      0
    )
  );


  -- --------------------------------------------------------------------------
  -- 5. Provider event idempotency
  --
  -- Exact RevenueCat event id is processed only once globally.
  -- --------------------------------------------------------------------------

  INSERT INTO public.commerce_provider_events (
    provider,
    provider_event_id,
    user_id,
    event_type,
    occurred_at
  )
  VALUES (
    'revenuecat',
    v_event_id,
    p_user_id,
    v_event_type,
    v_occurred_at
  )
  ON CONFLICT (
    provider,
    provider_event_id
  )
  DO NOTHING
  RETURNING id
  INTO v_inserted_event;


  IF v_inserted_event IS NULL THEN
    RETURN jsonb_build_object(
      'success',
      TRUE,

      'duplicate',
      TRUE,

      'stale_event',
      FALSE
    );
  END IF;


  -- --------------------------------------------------------------------------
  -- 6. Read current entitlement ordering state
  --
  -- Advisory lock protects the missing-row case.
  --
  -- FOR UPDATE remains as defense in depth for the existing-row case and
  -- protects against any future privileged writer that follows row locking.
  -- --------------------------------------------------------------------------

  SELECT
    pe.user_id,
    pe.last_event_at,
    COALESCE(
      pe.last_event_rank,
      0
    )
  INTO
    v_existing_user,
    v_existing_event_at,
    v_existing_event_rank
  FROM public.premium_entitlements pe
  WHERE pe.provider =
          'revenuecat'
    AND pe.original_transaction_id =
          v_original_transaction_id
  FOR UPDATE;


  -- --------------------------------------------------------------------------
  -- 7. original_transaction_id can never move to another TEOSFER user
  -- --------------------------------------------------------------------------

  IF v_existing_user IS NOT NULL
     AND v_existing_user <> p_user_id THEN
    RAISE EXCEPTION
      'RevenueCat transaction başka kullanıcıya bağlı'
      USING ERRCODE = '42501';
  END IF;


  -- --------------------------------------------------------------------------
  -- 8. Pre-write stale-event rejection
  --
  -- Ordering authority:
  --
  --   incoming time < current time
  --       => stale
  --
  --   incoming time = current time AND incoming rank < current rank
  --       => stale
  --
  --   incoming time = current time AND incoming rank = current rank
  --       => stale
  --
  -- Equal-rank/equal-time events are intentionally not allowed to replace one
  -- another. This removes arrival-order nondeterminism.
  --
  -- Exact duplicate provider events were already caught by provider_event_id.
  -- --------------------------------------------------------------------------

  IF v_existing_event_at IS NOT NULL
     AND (
       v_occurred_at
         <
       v_existing_event_at

       OR

       (
         v_occurred_at
           =
         v_existing_event_at

         AND

         v_event_rank
           <=
         v_existing_event_rank
       )
     ) THEN

    v_is_premium :=
      public.refresh_user_premium(
        p_user_id
      );

    RETURN jsonb_build_object(
      'success',
      TRUE,

      'duplicate',
      FALSE,

      'stale_event',
      TRUE,

      'is_premium',
      v_is_premium
    );
  END IF;


  -- --------------------------------------------------------------------------
  -- 9. Atomic entitlement UPSERT
  --
  -- The same ordering rule is repeated inside ON CONFLICT ... DO UPDATE WHERE.
  --
  -- This gives a second protection layer directly at the mutation boundary.
  --
  -- Even if another privileged writer is introduced later and fails to follow
  -- the advisory-lock convention, an older event still cannot blindly replace
  -- the canonical entitlement state.
  -- --------------------------------------------------------------------------

  INSERT INTO public.premium_entitlements (
    user_id,
    provider,
    entitlement_key,
    product_id,
    original_transaction_id,
    status,
    starts_at,
    expires_at,
    revoked_at,
    updated_at,
    last_event_at,
    last_event_rank,
    last_event_id
  )
  VALUES (
    p_user_id,
    'revenuecat',
    v_entitlement_key,
    v_product_id,
    v_original_transaction_id,
    v_status,
    v_occurred_at,
    p_expires_at,
    v_revoked_at,
    NOW(),
    v_occurred_at,
    v_event_rank,
    v_event_id
  )
  ON CONFLICT (
    provider,
    original_transaction_id
  )
  DO UPDATE
  SET
    entitlement_key =
      EXCLUDED.entitlement_key,

    product_id =
      EXCLUDED.product_id,

    status =
      EXCLUDED.status,

    expires_at =
      EXCLUDED.expires_at,

    revoked_at =
      EXCLUDED.revoked_at,

    updated_at =
      NOW(),

    last_event_at =
      EXCLUDED.last_event_at,

    last_event_rank =
      EXCLUDED.last_event_rank,

    last_event_id =
      EXCLUDED.last_event_id

  WHERE
    public.premium_entitlements.user_id =
      EXCLUDED.user_id

    AND

    (
      public.premium_entitlements.last_event_at
        IS NULL

      OR

      EXCLUDED.last_event_at
        >
      public.premium_entitlements.last_event_at

      OR

      (
        EXCLUDED.last_event_at
          =
        public.premium_entitlements.last_event_at

        AND

        EXCLUDED.last_event_rank
          >
        COALESCE(
          public.premium_entitlements.last_event_rank,
          0
        )
      )
    )

  RETURNING id
  INTO v_applied_entitlement;


  -- --------------------------------------------------------------------------
  -- 10. Write-side guard rejected the incoming event
  --
  -- Normally this cannot happen after the advisory-lock + pre-check path.
  --
  -- It remains necessary as defense in depth because ON CONFLICT's WHERE
  -- predicate is the final atomic ordering authority.
  -- --------------------------------------------------------------------------

  IF v_applied_entitlement IS NULL THEN

    SELECT pe.user_id
    INTO v_existing_user
    FROM public.premium_entitlements pe
    WHERE pe.provider =
            'revenuecat'
      AND pe.original_transaction_id =
            v_original_transaction_id;


    -- The UPSERT WHERE also rejects a user mismatch.
    -- Never silently disguise that ownership violation as merely stale.
    IF v_existing_user IS NOT NULL
       AND v_existing_user <> p_user_id THEN
      RAISE EXCEPTION
        'RevenueCat transaction başka kullanıcıya bağlı'
        USING ERRCODE = '42501';
    END IF;


    v_is_premium :=
      public.refresh_user_premium(
        p_user_id
      );


    RETURN jsonb_build_object(
      'success',
      TRUE,

      'duplicate',
      FALSE,

      'stale_event',
      TRUE,

      'is_premium',
      v_is_premium
    );
  END IF;


  -- --------------------------------------------------------------------------
  -- 11. Refresh central Premium cache only after canonical entitlement mutation
  -- --------------------------------------------------------------------------

  v_is_premium :=
    public.refresh_user_premium(
      p_user_id
    );


  RETURN jsonb_build_object(
    'success',
    TRUE,

    'duplicate',
    FALSE,

    'stale_event',
    FALSE,

    'is_premium',
    v_is_premium
  );
END;
$function$;


-- ============================================================================
-- Privilege hardening
--
-- This function is an internal ordering authority.
--
-- The external RevenueCat webhook calls
-- apply_revenuecat_subscription_event_v3 using service_role.
--
-- v3 is SECURITY DEFINER and calls this base function as its owner within the
-- same database transaction.
--
-- Direct Data API invocation of this lower-level function is therefore not
-- needed and remains closed.
-- ============================================================================

REVOKE ALL
ON FUNCTION public.apply_revenuecat_subscription_event(
  TEXT,
  UUID,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TIMESTAMPTZ,
  TIMESTAMPTZ
)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;


GRANT EXECUTE
ON FUNCTION public.apply_revenuecat_subscription_event(
  TEXT,
  UUID,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TIMESTAMPTZ,
  TIMESTAMPTZ
)
TO postgres;


COMMENT ON FUNCTION public.apply_revenuecat_subscription_event(
  TEXT,
  UUID,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TIMESTAMPTZ,
  TIMESTAMPTZ
) IS
  'RevenueCat subscription event ordering authority. Events are serialized per original_transaction_id with pg_advisory_xact_lock and only chronologically newer or same-time higher-rank events may mutate the canonical entitlement.';


COMMIT;