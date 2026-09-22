CREATE OR REPLACE FUNCTION public.advance_duel_timeouts(p_duel_id uuid)
RETURNS TABLE(duel_id uuid, duel_status text, current_question integer, winner_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $body$
DECLARE
  v_user_id UUID := auth.uid();
  v_duel public.duels%ROWTYPE;
  v_deadline_passed BOOLEAN := FALSE;
  v_progress RECORD;
  v_winner UUID;
  v_side TEXT;
  v_p1_stale BOOLEAN := FALSE;
  v_p2_stale BOOLEAN := FALSE;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum gerekli.';
  END IF;

  SELECT d.* INTO v_duel
  FROM public.duels d
  WHERE d.id = p_duel_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Düello bulunamadı.';
  END IF;

  IF v_user_id <> v_duel.player_one_id
     AND (v_duel.player_two_id IS NULL OR v_user_id <> v_duel.player_two_id)
  THEN
    RAISE EXCEPTION 'Bu düelloya erişim yetkin yok.';
  END IF;

  IF v_duel.status = 'waiting'
     AND v_duel.match_expires_at IS NOT NULL
     AND v_duel.match_expires_at <= v_now
  THEN
    UPDATE public.duels
    SET status = 'cancelled', finished_at = v_now, updated_at = v_now
    WHERE id = p_duel_id AND status = 'waiting';

    RETURN QUERY SELECT p_duel_id, 'cancelled'::TEXT,
                        v_duel.current_question, NULL::UUID;
    RETURN;
  END IF;

  IF v_duel.status <> 'active' THEN
    RETURN QUERY SELECT p_duel_id, v_duel.status,
                        v_duel.current_question, v_duel.winner_id;
    RETURN;
  END IF;

  IF v_duel.opponent_type <> 'system' AND v_duel.player_two_id IS NOT NULL THEN
    v_p1_stale :=
      v_duel.player_one_last_seen_at IS NULL
      OR v_duel.player_one_last_seen_at < v_now - interval '45 seconds';

    v_p2_stale :=
      v_duel.player_two_last_seen_at IS NULL
      OR v_duel.player_two_last_seen_at < v_now - interval '45 seconds';

    IF v_p1_stale AND v_p2_stale THEN
      IF v_user_id = v_duel.player_one_id THEN
        UPDATE public.duels
        SET player_one_last_seen_at = v_now,
            updated_at = v_now
        WHERE id = p_duel_id
          AND status = 'active';
      ELSE
        UPDATE public.duels
        SET player_two_last_seen_at = v_now,
            updated_at = v_now
        WHERE id = p_duel_id
          AND status = 'active';
      END IF;

      RETURN QUERY SELECT p_duel_id, 'active'::TEXT,
                          v_duel.current_question, NULL::UUID;
      RETURN;
    END IF;

    IF v_p1_stale THEN
      UPDATE public.duels
      SET status = 'finished',
          winner_id = v_duel.player_two_id,
          winner_side = 'player_two',
          finished_at = v_now,
          updated_at = v_now
      WHERE id = p_duel_id AND status = 'active';

      RETURN QUERY SELECT p_duel_id, 'finished'::TEXT,
                          v_duel.current_question, v_duel.player_two_id;
      RETURN;
    END IF;

    IF v_p2_stale THEN
      UPDATE public.duels
      SET status = 'finished',
          winner_id = v_duel.player_one_id,
          winner_side = 'player_one',
          finished_at = v_now,
          updated_at = v_now
      WHERE id = p_duel_id AND status = 'active';

      RETURN QUERY SELECT p_duel_id, 'finished'::TEXT,
                          v_duel.current_question, v_duel.player_one_id;
      RETURN;
    END IF;
  END IF;

  IF v_duel.question_started_at IS NULL THEN
    UPDATE public.duels
    SET question_started_at = v_now, updated_at = v_now
    WHERE id = p_duel_id AND status = 'active'
    RETURNING * INTO v_duel;
  END IF;

  v_deadline_passed :=
    v_duel.question_started_at + interval '25 seconds' <= v_now;

  SELECT * INTO v_progress
  FROM public.advance_authoritative_duel_locked(p_duel_id, v_deadline_passed)
  LIMIT 1;

  v_winner := v_progress.winner_id;
  v_side := v_progress.winner_side;

  RETURN QUERY
  SELECT p_duel_id,
         COALESCE(v_progress.duel_status, v_duel.status),
         COALESCE(v_progress.current_question, v_duel.current_question),
         v_winner;
END;
$body$;

REVOKE ALL ON FUNCTION public.advance_duel_timeouts(uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.advance_duel_timeouts(uuid)
TO authenticated, service_role;
