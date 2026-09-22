CREATE OR REPLACE FUNCTION public.get_duel_questions(p_duel_id uuid)
RETURNS TABLE(id uuid, question_id uuid, order_no integer, question text, options jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $body$
DECLARE
  v_user_id uuid := auth.uid();
  v_status text;
  v_current_question integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum açmanız gerekiyor.';
  END IF;

  SELECT d.status, d.current_question
  INTO v_status, v_current_question
  FROM public.duels d
  WHERE d.id = p_duel_id
    AND (
      d.player_one_id = v_user_id
      OR d.player_two_id = v_user_id
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bu düelloya erişim yetkiniz yok.';
  END IF;

  IF v_status IN ('waiting', 'matched', 'cancelled') THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    dq.id,
    dq.question_id,
    dq.order_no,
    dqs.question_text,
    dqs.options
  FROM public.duel_questions dq
  JOIN public.duel_question_snapshots dqs
    ON dqs.duel_question_id = dq.id
  WHERE dq.duel_id = p_duel_id
    AND (
      v_status = 'finished'
      OR (
        v_status = 'active'
        AND dq.order_no <= GREATEST(COALESCE(v_current_question, 1), 1)
      )
    )
  ORDER BY dq.order_no;
END;
$body$;

REVOKE ALL ON FUNCTION public.get_duel_questions(uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_duel_questions(uuid)
TO authenticated, service_role;
