-- Fix system-opponent progression on the first duel question.
--
-- start_system_duel_if_unmatched() prepares deterministic system answers
-- before the duel becomes active. At that stage there is intentionally no
-- question start timestamp yet.
--
-- Once a matched system duel becomes active, schedule the current system
-- answer from the authoritative server-side question start timestamp.
-- This is idempotent and also repairs an already-active system duel whose
-- current answer_due_at was never initialized.

CREATE OR REPLACE FUNCTION public.activate_matched_duel(p_duel_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_duel public.duels%ROWTYPE;
  v_caller_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_ready_cutoff timestamptz := v_now - interval '15 seconds';
BEGIN
  SELECT * INTO v_duel
  FROM public.duels
  WHERE id = p_duel_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Düello bulunamadı.';
  END IF;

  IF v_duel.status NOT IN ('matched', 'active') THEN
    RAISE EXCEPTION
      'Düello aktif edilebilir durumda değil (mevcut: %).',
      v_duel.status;
  END IF;

  IF v_caller_id IS NOT NULL
     AND v_caller_id <> v_duel.player_one_id
     AND v_caller_id <> COALESCE(
       v_duel.player_two_id,
       '00000000-0000-0000-0000-000000000000'::uuid
     )
  THEN
    RAISE EXCEPTION 'Bu düelloyu aktive etme yetkiniz yok.';
  END IF;

  IF v_duel.status = 'matched' THEN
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

  /*
   * System duel: initialize the current question's bot-answer deadline.
   *
   * Later questions are already scheduled by
   * advance_authoritative_duel_locked(). The missing case was the first
   * question immediately after matched -> active.
   *
   * Keeping answer_due_at NULL until ACTIVE preserves server authority:
   * the client never determines the bot answer or response time.
   */
  UPDATE public.duel_system_answers AS dsa
  SET answer_due_at =
        COALESCE(
          d.question_started_at,
          d.started_at,
          v_now
        )
        + make_interval(
            secs => dsa.response_time_ms::double precision / 1000.0
          )
  FROM public.duels AS d
  JOIN public.duel_questions AS dq
    ON dq.duel_id = d.id
   AND dq.order_no = d.current_question
  WHERE d.id = p_duel_id
    AND d.status = 'active'
    AND d.opponent_type = 'system'
    AND dsa.duel_id = d.id
    AND dsa.question_id = dq.question_id
    AND dsa.answered_at IS NULL
    AND dsa.answer_due_at IS NULL;

  RETURN jsonb_build_object(
    'success', true,
    'duel_id', p_duel_id,
    'status', (
      SELECT d.status
      FROM public.duels d
      WHERE d.id = p_duel_id
    )
  );
END;
$function$;
