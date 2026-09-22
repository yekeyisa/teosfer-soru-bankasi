-- Security Hardening G — Rewarded Ad server-side verification foundation.
-- Additive and backward-compatible foundation. The legacy client completion RPC
-- is revoked only in the final cutover migration after the SSV endpoint is live.

ALTER TABLE public.rewarded_ad_sessions
  ADD COLUMN IF NOT EXISTS ssv_token uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS provider_transaction_id text,
  ADD COLUMN IF NOT EXISTS provider_ad_unit text,
  ADD COLUMN IF NOT EXISTS provider_reward_amount bigint,
  ADD COLUMN IF NOT EXISTS provider_reward_item text,
  ADD COLUMN IF NOT EXISTS provider_callback_timestamp bigint,
  ADD COLUMN IF NOT EXISTS provider_key_id bigint,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS granted_amount integer NOT NULL DEFAULT 0;

DO $check$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.rewarded_ad_sessions'::regclass
      AND conname = 'rewarded_ad_sessions_granted_amount_nonnegative'
  ) THEN
    ALTER TABLE public.rewarded_ad_sessions
      ADD CONSTRAINT rewarded_ad_sessions_granted_amount_nonnegative
      CHECK (granted_amount >= 0);
  END IF;
END
$check$;

CREATE UNIQUE INDEX IF NOT EXISTS rewarded_ad_sessions_ssv_token_key
  ON public.rewarded_ad_sessions (ssv_token);

CREATE UNIQUE INDEX IF NOT EXISTS rewarded_ad_sessions_provider_transaction_key
  ON public.rewarded_ad_sessions (provider_transaction_id)
  WHERE provider_transaction_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.start_duel_rewarded_ad_v2()
RETURNS TABLE(session_id uuid, reward_amount integer, ssv_token uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_lives integer;
  v_session_id uuid;
  v_reward_amount integer;
  v_ssv_token uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum gerekli.' USING ERRCODE = '42501';
  END IF;

  SELECT p.duel_lives
  INTO v_lives
  FROM public.profiles p
  WHERE p.id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil bulunamadı.';
  END IF;

  v_lives := GREATEST(0, LEAST(5, COALESCE(v_lives, 0)));
  IF v_lives >= 5 THEN
    RAISE EXCEPTION 'Canların zaten maksimum.';
  END IF;

  -- Old pending sessions are not reusable forever. This does not grant rewards.
  UPDATE public.rewarded_ad_sessions ras
  SET status = 'expired'
  WHERE ras.user_id = v_user_id
    AND ras.status = 'created'
    AND ras.created_at <= now() - interval '30 minutes';

  SELECT ras.id, ras.reward_amount, ras.ssv_token
  INTO v_session_id, v_reward_amount, v_ssv_token
  FROM public.rewarded_ad_sessions ras
  WHERE ras.user_id = v_user_id
    AND ras.status = 'created'
    AND ras.provider = 'admob'
    AND ras.created_at > now() - interval '2 minutes'
  ORDER BY ras.created_at DESC, ras.id DESC
  LIMIT 1
  FOR UPDATE;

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
    RETURNING ras.id, ras.reward_amount, ras.ssv_token
    INTO v_session_id, v_reward_amount, v_ssv_token;
  END IF;

  RETURN QUERY
  SELECT v_session_id, v_reward_amount, v_ssv_token;
END;
$function$;

REVOKE ALL ON FUNCTION public.start_duel_rewarded_ad_v2()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.start_duel_rewarded_ad_v2()
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.grant_duel_rewarded_ad_verified(
  p_ssv_token uuid,
  p_user_id uuid,
  p_transaction_id text,
  p_ad_unit text,
  p_reward_amount bigint,
  p_reward_item text,
  p_callback_timestamp bigint,
  p_key_id bigint
)
RETURNS TABLE(
  session_id uuid,
  remaining_lives integer,
  granted_reward integer,
  already_processed boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_session public.rewarded_ad_sessions%ROWTYPE;
  v_other_session_id uuid;
  v_current_lives integer;
  v_new_lives integer;
  v_granted integer;
BEGIN
  IF p_ssv_token IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'SSV session binding eksik.' USING ERRCODE = '22023';
  END IF;

  IF p_transaction_id IS NULL
     OR btrim(p_transaction_id) = ''
     OR length(p_transaction_id) > 256 THEN
    RAISE EXCEPTION 'Geçersiz AdMob transaction_id.' USING ERRCODE = '22023';
  END IF;

  IF p_ad_unit IS NULL OR btrim(p_ad_unit) = '' OR length(p_ad_unit) > 256 THEN
    RAISE EXCEPTION 'Geçersiz AdMob ad_unit.' USING ERRCODE = '22023';
  END IF;

  IF p_reward_amount IS NULL OR p_reward_amount < 0 THEN
    RAISE EXCEPTION 'Geçersiz AdMob reward_amount.' USING ERRCODE = '22023';
  END IF;

  IF p_callback_timestamp IS NULL OR p_callback_timestamp <= 0 OR p_key_id IS NULL THEN
    RAISE EXCEPTION 'Geçersiz AdMob SSV metadata.' USING ERRCODE = '22023';
  END IF;

  SELECT ras.*
  INTO v_session
  FROM public.rewarded_ad_sessions ras
  WHERE ras.ssv_token = p_ssv_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Rewarded ad SSV session bulunamadı.' USING ERRCODE = 'P0002';
  END IF;

  IF v_session.user_id IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Rewarded ad SSV kullanıcı eşleşmesi geçersiz.' USING ERRCODE = '42501';
  END IF;

  IF v_session.reward_type <> 'duel_lives' THEN
    RAISE EXCEPTION 'Desteklenmeyen rewarded ad reward_type.' USING ERRCODE = '22023';
  END IF;

  IF v_session.status = 'completed' THEN
    IF v_session.provider_transaction_id IS DISTINCT FROM p_transaction_id THEN
      RAISE EXCEPTION 'Rewarded ad session farklı transaction ile tamamlanmış.' USING ERRCODE = '23505';
    END IF;

    SELECT GREATEST(0, LEAST(5, COALESCE(p.duel_lives, 0)))
    INTO v_current_lives
    FROM public.profiles p
    WHERE p.id = p_user_id;

    RETURN QUERY
    SELECT v_session.id,
           COALESCE(v_current_lives, 0),
           0,
           TRUE;
    RETURN;
  END IF;

  IF v_session.status <> 'created' THEN
    RAISE EXCEPTION 'Rewarded ad session artık ödüllendirilemez.';
  END IF;

  -- SSV can be delayed, but a stale session must not remain grantable forever.
  IF v_session.created_at < now() - interval '24 hours' THEN
    UPDATE public.rewarded_ad_sessions ras
    SET status = 'expired'
    WHERE ras.id = v_session.id
      AND ras.status = 'created';

    RAISE EXCEPTION 'Rewarded ad session süresi dolmuş.';
  END IF;

  SELECT ras.id
  INTO v_other_session_id
  FROM public.rewarded_ad_sessions ras
  WHERE ras.provider_transaction_id = p_transaction_id
  LIMIT 1;

  IF v_other_session_id IS NOT NULL AND v_other_session_id <> v_session.id THEN
    RAISE EXCEPTION 'AdMob transaction_id daha önce kullanılmış.' USING ERRCODE = '23505';
  END IF;

  SELECT GREATEST(0, LEAST(5, COALESCE(p.duel_lives, 0)))
  INTO v_current_lives
  FROM public.profiles p
  WHERE p.id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil bulunamadı.';
  END IF;

  v_new_lives := LEAST(5, v_current_lives + v_session.reward_amount);
  v_granted := GREATEST(0, v_new_lives - v_current_lives);

  UPDATE public.profiles p
  SET duel_lives = v_new_lives,
      updated_at = now()
  WHERE p.id = p_user_id;

  UPDATE public.rewarded_ad_sessions ras
  SET provider = 'admob',
      status = 'completed',
      completed_at = now(),
      verified_at = now(),
      provider_transaction_id = p_transaction_id,
      provider_ad_unit = p_ad_unit,
      provider_reward_amount = p_reward_amount,
      provider_reward_item = NULLIF(btrim(p_reward_item), ''),
      provider_callback_timestamp = p_callback_timestamp,
      provider_key_id = p_key_id,
      granted_amount = v_granted
  WHERE ras.id = v_session.id
    AND ras.status = 'created';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Rewarded ad session eşzamanlı olarak değişti.';
  END IF;

  RETURN QUERY
  SELECT v_session.id,
         v_new_lives,
         v_granted,
         FALSE;
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_duel_rewarded_ad_verified(
  uuid, uuid, text, text, bigint, text, bigint, bigint
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.grant_duel_rewarded_ad_verified(
  uuid, uuid, text, text, bigint, text, bigint, bigint
) TO service_role;
