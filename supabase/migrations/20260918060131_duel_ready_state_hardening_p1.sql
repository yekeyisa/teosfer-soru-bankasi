-- TEOSFER Duel Ready-State Hardening P1
--
-- Human-vs-human duels must not start the first 25-second question timer until
-- both players have independently reached the matched duel screen and signaled
-- readiness. Existing presence timestamps are reused while status='matched';
-- no schema change is required.
--
-- Safety:
--   * additive/hardening only; no destructive DDL or production data rewrite
--   * row lock preserves atomic activation under concurrent ready calls
--   * system opponent still requires only the human player's readiness
--   * active re-entry is idempotent and never restarts the question timer

CREATE OR REPLACE FUNCTION public.prepare_duel_timestamps()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $body$
BEGIN
  IF NEW.status = 'waiting' THEN
    IF NEW.match_expires_at IS NULL THEN
      NEW.match_expires_at := COALESCE(NEW.created_at, now()) + interval '60 seconds';
    END IF;

  ELSIF NEW.status = 'matched' THEN
    -- A fresh match has no running question clock and no inherited readiness.
    NEW.question_started_at := NULL;
    NEW.match_expires_at := NULL;

    IF TG_OP = 'INSERT' THEN
      NEW.started_at := NULL;
      NEW.player_one_last_seen_at := NULL;
      NEW.player_two_last_seen_at := NULL;
    ELSIF OLD.status IS DISTINCT FROM 'matched'
       OR OLD.player_two_id IS DISTINCT FROM NEW.player_two_id THEN
      NEW.started_at := NULL;
      NEW.player_one_last_seen_at := NULL;
      NEW.player_two_last_seen_at := NULL;
    END IF;

  ELSIF NEW.status = 'active' THEN
    -- The question clock starts exactly on the matched -> active transition.
    IF TG_OP = 'INSERT' THEN
      NEW.question_started_at := now();
    ELSIF OLD.status IS DISTINCT FROM NEW.status
       OR OLD.player_two_id IS DISTINCT FROM NEW.player_two_id THEN
      NEW.question_started_at := now();
    ELSE
      NEW.question_started_at := COALESCE(NEW.question_started_at, now());
    END IF;

    NEW.match_expires_at := NULL;
  END IF;

  RETURN NEW;
END;
$body$;

CREATE OR REPLACE FUNCTION public.activate_matched_duel(p_duel_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $body$
DECLARE
  v_duel public.duels%ROWTYPE;
  v_caller_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_ready_cutoff timestamptz := v_now - interval '15 seconds';
BEGIN
  -- Serialize readiness/activation so simultaneous players cannot race the
  -- transition or create multiple first-question start timestamps.
  SELECT * INTO v_duel
  FROM public.duels
  WHERE id = p_duel_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Düello bulunamadı.';
  END IF;

  IF v_duel.status NOT IN ('matched', 'active') THEN
    RAISE EXCEPTION 'Düello aktif edilebilir durumda değil (mevcut: %).', v_duel.status;
  END IF;

  IF v_caller_id IS NOT NULL
     AND v_caller_id <> v_duel.player_one_id
     AND v_caller_id <> COALESCE(v_duel.player_two_id, '00000000-0000-0000-0000-000000000000'::uuid)
  THEN
    RAISE EXCEPTION 'Bu düelloyu aktive etme yetkiniz yok.';
  END IF;

  IF v_duel.status = 'matched' THEN
    -- Each player can mark only their own readiness. The client polls this RPC
    -- while matched, so a genuinely present player keeps the timestamp fresh.
    IF v_caller_id = v_duel.player_one_id THEN
      UPDATE public.duels d
      SET player_one_last_seen_at = v_now,
          updated_at = v_now
      WHERE d.id = p_duel_id
        AND d.status = 'matched';
    ELSIF v_caller_id = v_duel.player_two_id THEN
      UPDATE public.duels d
      SET player_two_last_seen_at = v_now,
          updated_at = v_now
      WHERE d.id = p_duel_id
        AND d.status = 'matched';
    END IF;

    -- Human duel: both players must have independently signaled readiness
    -- recently. System duel: only the human player's readiness is required.
    UPDATE public.duels d
    SET status = 'active',
        started_at = COALESCE(d.started_at, v_now),
        current_question = GREATEST(d.current_question, 1),
        updated_at = v_now
    WHERE d.id = p_duel_id
      AND d.status = 'matched'
      AND (
        (
          d.opponent_type = 'system'
          AND d.player_one_id IS NOT NULL
          AND d.player_one_last_seen_at IS NOT NULL
          AND d.player_one_last_seen_at >= v_ready_cutoff
        )
        OR
        (
          d.opponent_type = 'human'
          AND d.player_one_id IS NOT NULL
          AND d.player_two_id IS NOT NULL
          AND d.player_one_last_seen_at IS NOT NULL
          AND d.player_two_last_seen_at IS NOT NULL
          AND d.player_one_last_seen_at >= v_ready_cutoff
          AND d.player_two_last_seen_at >= v_ready_cutoff
        )
      );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'duel_id', p_duel_id,
    'status', (SELECT d.status FROM public.duels d WHERE d.id = p_duel_id)
  );
END;
$body$;

REVOKE ALL ON FUNCTION public.activate_matched_duel(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.activate_matched_duel(uuid)
  TO authenticated, service_role;
