BEGIN;

-- ============================================================================
-- TEOSFER — AdMob Rewarded SSV Lock Order Hardening
--
-- Amaç:
--   start_duel_rewarded_ad_v2()
--   grant_duel_rewarded_ad_verified(...)
--
-- fonksiyonları arasında oluşabilecek ters row-lock sırasını kaldırmak.
--
-- Standart kilit sırası:
--
--   1. public.profiles                FOR UPDATE
--   2. public.rewarded_ad_sessions    FOR UPDATE
--
-- Böylece aynı kullanıcı için:
--
--   start:
--     profiles -> rewarded_ad_sessions
--
--   grant:
--     profiles -> rewarded_ad_sessions
--
-- sırası korunur ve profiles <-> rewarded_ad_sessions ters kilit deadlock
-- yüzeyi kapatılır.
--
-- İşlevsel kurallar korunur:
--   * maksimum 5 duel life
--   * start için mevcut kısa süreli session reuse
--   * eski created session cleanup
--   * SSV session/user binding
--   * yalnız duel_lives reward_type
--   * 24 saat SSV geçerliliği
--   * provider_transaction_id uniqueness
--   * completed callback idempotency
--   * verified AdMob metadata kaydı
--   * atomik profile reward + session completion
--   * SECURITY DEFINER
--   * sabit search_path
--   * mevcut EXECUTE ACL sınırları
-- ============================================================================


-- ============================================================================
-- 1. START RPC
--
-- Bu fonksiyon zaten doğru kilit sırasına sahipti:
--
--   profiles FOR UPDATE
--     ->
--   rewarded_ad_sessions
--
-- Güncel tanımı migration geçmişinde lock-order contract'ını açık biçimde
-- sabitlemek için yeniden kurulmaktadır.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.start_duel_rewarded_ad_v2()
RETURNS TABLE (
  session_id UUID,
  reward_amount INTEGER,
  ssv_token UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID := auth.uid();

  v_lives INTEGER;

  v_session_id UUID;

  v_reward_amount INTEGER;

  v_ssv_token UUID;
BEGIN
  -- --------------------------------------------------------------------------
  -- Authentication
  -- --------------------------------------------------------------------------

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION
      'Oturum gerekli.'
      USING ERRCODE = '42501';
  END IF;


  -- --------------------------------------------------------------------------
  -- LOCK ORDER STEP 1:
  -- profiles
  --
  -- Aynı kullanıcı için reward start ve reward grant işlemleri önce aynı
  -- profile row lock üzerinde serialize edilir.
  -- --------------------------------------------------------------------------

  SELECT p.duel_lives
  INTO v_lives
  FROM public.profiles p
  WHERE p.id = v_user_id
  FOR UPDATE;


  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Profil bulunamadı.';
  END IF;


  v_lives :=
    GREATEST(
      0,
      LEAST(
        5,
        COALESCE(
          v_lives,
          0
        )
      )
    );


  IF v_lives >= 5 THEN
    RAISE EXCEPTION
      'Canların zaten maksimum.';
  END IF;


  -- --------------------------------------------------------------------------
  -- Expire stale start sessions
  --
  -- Mevcut davranış korunur:
  -- 30 dakikadan eski created session'lar temizlenir.
  --
  -- Bu UPDATE profile lock alındıktan sonra yapılır.
  -- --------------------------------------------------------------------------

  UPDATE public.rewarded_ad_sessions ras
  SET status = 'expired'
  WHERE ras.user_id = v_user_id
    AND ras.status = 'created'
    AND ras.created_at <=
      NOW() - INTERVAL '30 minutes';


  -- --------------------------------------------------------------------------
  -- LOCK ORDER STEP 2:
  -- rewarded_ad_sessions
  --
  -- Son 2 dakika içinde oluşturulmuş mevcut AdMob session varsa reuse edilir.
  -- --------------------------------------------------------------------------

  SELECT
    ras.id,
    ras.reward_amount,
    ras.ssv_token
  INTO
    v_session_id,
    v_reward_amount,
    v_ssv_token
  FROM public.rewarded_ad_sessions ras
  WHERE ras.user_id = v_user_id
    AND ras.status = 'created'
    AND ras.provider = 'admob'
    AND ras.created_at >
      NOW() - INTERVAL '2 minutes'
  ORDER BY
    ras.created_at DESC,
    ras.id DESC
  LIMIT 1
  FOR UPDATE;


  -- --------------------------------------------------------------------------
  -- No reusable session -> create a new one
  -- --------------------------------------------------------------------------

  IF v_session_id IS NULL THEN
    INSERT INTO public.rewarded_ad_sessions AS ras (
      user_id,
      provider,
      reward_type,
      reward_amount,
      status
    )
    VALUES (
      v_user_id,
      'admob',
      'duel_lives',
      3,
      'created'
    )
    RETURNING
      ras.id,
      ras.reward_amount,
      ras.ssv_token
    INTO
      v_session_id,
      v_reward_amount,
      v_ssv_token;
  END IF;


  RETURN QUERY
  SELECT
    v_session_id,
    v_reward_amount,
    v_ssv_token;
END;
$function$;


-- ============================================================================
-- START RPC ACL
-- ============================================================================

REVOKE ALL
ON FUNCTION public.start_duel_rewarded_ad_v2()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;


GRANT EXECUTE
ON FUNCTION public.start_duel_rewarded_ad_v2()
TO
  authenticated,
  service_role;


-- ============================================================================
-- 2. VERIFIED SSV GRANT RPC
--
-- Eski problemli kilit sırası:
--
--   rewarded_ad_sessions FOR UPDATE
--     ->
--   profiles FOR UPDATE
--
-- Yeni standart sıra:
--
--   profiles FOR UPDATE
--     ->
--   rewarded_ad_sessions FOR UPDATE
--
-- Diğer bütün business/security kontrolleri korunur.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.grant_duel_rewarded_ad_verified(
  p_ssv_token UUID,
  p_user_id UUID,
  p_transaction_id TEXT,
  p_ad_unit TEXT,
  p_reward_amount BIGINT,
  p_reward_item TEXT,
  p_callback_timestamp BIGINT,
  p_key_id BIGINT
)
RETURNS TABLE (
  session_id UUID,
  remaining_lives INTEGER,
  granted_reward INTEGER,
  already_processed BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_session
    public.rewarded_ad_sessions%ROWTYPE;

  v_other_session_id UUID;

  v_current_lives INTEGER;

  v_new_lives INTEGER;

  v_granted INTEGER;
BEGIN
  -- --------------------------------------------------------------------------
  -- Required SSV binding
  -- --------------------------------------------------------------------------

  IF p_ssv_token IS NULL
     OR p_user_id IS NULL THEN

    RAISE EXCEPTION
      'SSV session binding eksik.'
      USING ERRCODE = '22023';
  END IF;


  -- --------------------------------------------------------------------------
  -- Provider transaction validation
  -- --------------------------------------------------------------------------

  IF p_transaction_id IS NULL
     OR BTRIM(
          p_transaction_id
        ) = ''
     OR LENGTH(
          p_transaction_id
        ) > 256 THEN

    RAISE EXCEPTION
      'Geçersiz AdMob transaction_id.'
      USING ERRCODE = '22023';
  END IF;


  -- --------------------------------------------------------------------------
  -- Ad unit validation
  -- --------------------------------------------------------------------------

  IF p_ad_unit IS NULL
     OR BTRIM(
          p_ad_unit
        ) = ''
     OR LENGTH(
          p_ad_unit
        ) > 256 THEN

    RAISE EXCEPTION
      'Geçersiz AdMob ad_unit.'
      USING ERRCODE = '22023';
  END IF;


  -- --------------------------------------------------------------------------
  -- Provider reward metadata validation
  -- --------------------------------------------------------------------------

  IF p_reward_amount IS NULL
     OR p_reward_amount < 0 THEN

    RAISE EXCEPTION
      'Geçersiz AdMob reward_amount.'
      USING ERRCODE = '22023';
  END IF;


  IF p_callback_timestamp IS NULL
     OR p_callback_timestamp <= 0
     OR p_key_id IS NULL THEN

    RAISE EXCEPTION
      'Geçersiz AdMob SSV metadata.'
      USING ERRCODE = '22023';
  END IF;


  -- ==========================================================================
  -- LOCK ORDER STEP 1:
  -- profiles FOR UPDATE
  --
  -- Bu lock, start_duel_rewarded_ad_v2 ile aynı ilk lock'tur.
  --
  -- Aynı user için concurrent start/grant işlemleri bundan sonra profile
  -- lock üzerinde tek sıraya girer.
  -- ==========================================================================

  SELECT
    GREATEST(
      0,
      LEAST(
        5,
        COALESCE(
          p.duel_lives,
          0
        )
      )
    )
  INTO v_current_lives
  FROM public.profiles p
  WHERE p.id = p_user_id
  FOR UPDATE;


  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Profil bulunamadı.';
  END IF;


  -- ==========================================================================
  -- LOCK ORDER STEP 2:
  -- rewarded_ad_sessions FOR UPDATE
  -- ==========================================================================

  SELECT ras.*
  INTO v_session
  FROM public.rewarded_ad_sessions ras
  WHERE ras.ssv_token = p_ssv_token
  FOR UPDATE;


  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Rewarded ad SSV session bulunamadı.'
      USING ERRCODE = 'P0002';
  END IF;


  -- --------------------------------------------------------------------------
  -- Session/user binding
  -- --------------------------------------------------------------------------

  IF v_session.user_id
       IS DISTINCT FROM p_user_id THEN

    RAISE EXCEPTION
      'Rewarded ad SSV kullanıcı eşleşmesi geçersiz.'
      USING ERRCODE = '42501';
  END IF;


  -- --------------------------------------------------------------------------
  -- Reward type authority
  -- --------------------------------------------------------------------------

  IF v_session.reward_type <>
       'duel_lives' THEN

    RAISE EXCEPTION
      'Desteklenmeyen rewarded ad reward_type.'
      USING ERRCODE = '22023';
  END IF;


  -- ==========================================================================
  -- Idempotent completed callback
  --
  -- Aynı completed session + aynı provider transaction tekrar gelirse:
  -- ikinci kez can verilmez.
  -- ==========================================================================

  IF v_session.status =
       'completed' THEN

    IF v_session.provider_transaction_id
         IS DISTINCT FROM p_transaction_id THEN

      RAISE EXCEPTION
        'Rewarded ad session farklı transaction ile tamamlanmış.'
        USING ERRCODE = '23505';
    END IF;


    RETURN QUERY
    SELECT
      v_session.id,
      COALESCE(
        v_current_lives,
        0
      ),
      0,
      TRUE;

    RETURN;
  END IF;


  -- --------------------------------------------------------------------------
  -- Only created sessions can receive a new reward
  -- --------------------------------------------------------------------------

  IF v_session.status <>
       'created' THEN

    RAISE EXCEPTION
      'Rewarded ad session artık ödüllendirilemez.';
  END IF;


  -- ==========================================================================
  -- Existing 24-hour SSV validity rule
  -- ==========================================================================

  IF v_session.created_at <
       NOW() - INTERVAL '24 hours' THEN

    UPDATE public.rewarded_ad_sessions ras
    SET status =
          'expired'
    WHERE ras.id =
            v_session.id
      AND ras.status =
            'created';


    RAISE EXCEPTION
      'Rewarded ad session süresi dolmuş.';
  END IF;


  -- ==========================================================================
  -- Provider transaction replay protection
  -- ==========================================================================

  SELECT ras.id
  INTO v_other_session_id
  FROM public.rewarded_ad_sessions ras
  WHERE ras.provider_transaction_id =
          p_transaction_id
  LIMIT 1;


  IF v_other_session_id IS NOT NULL
     AND v_other_session_id <>
           v_session.id THEN

    RAISE EXCEPTION
      'AdMob transaction_id daha önce kullanılmış.'
      USING ERRCODE = '23505';
  END IF;


  -- ==========================================================================
  -- Reward calculation
  --
  -- Existing rule:
  -- maximum 5 duel lives.
  --
  -- Server-side session reward_amount remains authority.
  -- Provider p_reward_amount is metadata only.
  -- ==========================================================================

  v_new_lives :=
    LEAST(
      5,
      v_current_lives
        + v_session.reward_amount
    );


  v_granted :=
    GREATEST(
      0,
      v_new_lives
        - v_current_lives
    );


  -- ==========================================================================
  -- Profile reward mutation
  --
  -- profiles row remains locked from the first lock step.
  -- ==========================================================================

  UPDATE public.profiles p
  SET
    duel_lives =
      v_new_lives,

    updated_at =
      NOW()

  WHERE p.id =
          p_user_id;


  -- ==========================================================================
  -- Session completion
  --
  -- Same transaction:
  --
  -- profile reward
  --   +
  -- session completed state
  --
  -- If this UPDATE cannot complete, the exception rolls back the entire RPC,
  -- including the profile life update.
  -- ==========================================================================

  UPDATE public.rewarded_ad_sessions ras
  SET
    provider =
      'admob',

    status =
      'completed',

    completed_at =
      NOW(),

    verified_at =
      NOW(),

    provider_transaction_id =
      p_transaction_id,

    provider_ad_unit =
      p_ad_unit,

    provider_reward_amount =
      p_reward_amount,

    provider_reward_item =
      NULLIF(
        BTRIM(
          p_reward_item
        ),
        ''
      ),

    provider_callback_timestamp =
      p_callback_timestamp,

    provider_key_id =
      p_key_id,

    granted_amount =
      v_granted

  WHERE ras.id =
          v_session.id
    AND ras.status =
          'created';


  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Rewarded ad session eşzamanlı olarak değişti.';
  END IF;


  RETURN QUERY
  SELECT
    v_session.id,
    v_new_lives,
    v_granted,
    FALSE;
END;
$function$;


-- ============================================================================
-- VERIFIED GRANT RPC ACL
--
-- Yalnız server-side verified SSV flow/service_role çağırabilir.
-- ============================================================================

REVOKE ALL
ON FUNCTION public.grant_duel_rewarded_ad_verified(
  UUID,
  UUID,
  TEXT,
  TEXT,
  BIGINT,
  TEXT,
  BIGINT,
  BIGINT
)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;


GRANT EXECUTE
ON FUNCTION public.grant_duel_rewarded_ad_verified(
  UUID,
  UUID,
  TEXT,
  TEXT,
  BIGINT,
  TEXT,
  BIGINT,
  BIGINT
)
TO service_role;


COMMENT ON FUNCTION public.start_duel_rewarded_ad_v2() IS
  'Starts or reuses a duel rewarded-ad session using canonical row-lock order: profiles -> rewarded_ad_sessions.';


COMMENT ON FUNCTION public.grant_duel_rewarded_ad_verified(
  UUID,
  UUID,
  TEXT,
  TEXT,
  BIGINT,
  TEXT,
  BIGINT,
  BIGINT
) IS
  'Grants a verified AdMob rewarded-ad duel-life reward using canonical row-lock order: profiles -> rewarded_ad_sessions, preserving 24-hour validity, max-5 lives, transaction replay protection and idempotency.';


COMMIT;