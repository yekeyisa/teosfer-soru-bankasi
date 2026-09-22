CREATE OR REPLACE FUNCTION public.forfeit_duel(p_duel_id uuid)
RETURNS TABLE(duel_id uuid, duel_status text, winner_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $body$
DECLARE
  v_user_id uuid := auth.uid();
  v_player_one_id uuid;
  v_player_two_id uuid;
  v_status text;
  v_opponent_type text;
  v_winner_id uuid;
  v_winner_side text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum gerekli.';
  END IF;

  SELECT
    d.player_one_id,
    d.player_two_id,
    d.status,
    d.opponent_type
  INTO
    v_player_one_id,
    v_player_two_id,
    v_status,
    v_opponent_type
  FROM public.duels d
  WHERE d.id = p_duel_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Düello bulunamadı.';
  END IF;

  IF v_user_id <> v_player_one_id
     AND v_user_id <> v_player_two_id
  THEN
    RAISE EXCEPTION 'Bu düelloya erişim yetkin yok.';
  END IF;

  IF v_status = 'waiting' THEN
    UPDATE public.duels
    SET
      status = 'cancelled',
      finished_at = now(),
      updated_at = now()
    WHERE id = p_duel_id
      AND status = 'waiting';

    RETURN QUERY
    SELECT p_duel_id, 'cancelled'::text, NULL::uuid;
    RETURN;
  END IF;

  IF v_status <> 'active' THEN
    RETURN QUERY
    SELECT
      p_duel_id,
      v_status,
      (
        SELECT d.winner_id
        FROM public.duels d
        WHERE d.id = p_duel_id
      );
    RETURN;
  END IF;

  IF v_opponent_type = 'system' THEN
    IF v_user_id <> v_player_one_id THEN
      RAISE EXCEPTION 'Sistem düellosunda yalnız insan oyuncu vazgeçebilir.';
    END IF;

    v_winner_id := NULL;
    v_winner_side := 'system';
  ELSE
    IF v_user_id = v_player_one_id THEN
      v_winner_id := v_player_two_id;
      v_winner_side := 'player_two';
    ELSE
      v_winner_id := v_player_one_id;
      v_winner_side := 'player_one';
    END IF;
  END IF;

  UPDATE public.duels
  SET
    status = 'finished',
    winner_id = v_winner_id,
    winner_side = v_winner_side,
    finished_at = now(),
    updated_at = now()
  WHERE id = p_duel_id
    AND status = 'active';

  RETURN QUERY
  SELECT
    p_duel_id,
    'finished'::text,
    v_winner_id;
END;
$body$;

REVOKE ALL ON FUNCTION public.forfeit_duel(uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.forfeit_duel(uuid)
TO authenticated, service_role;
