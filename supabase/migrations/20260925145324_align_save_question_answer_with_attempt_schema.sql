CREATE OR REPLACE FUNCTION public.save_question_answer(
  p_session_id uuid,
  p_question_id uuid,
  p_user_answer text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_status text;
  v_expires_at timestamptz;
  v_correct_answer text;
  v_normalized_option text := upper(btrim(p_user_answer));
  v_is_correct boolean;
  v_solution_revealed_at timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum açılmalıdır';
  END IF;

  IF v_normalized_option IS NULL
     OR v_normalized_option NOT IN ('A', 'B', 'C', 'D', 'E') THEN
    RAISE EXCEPTION 'Geçersiz cevap seçeneği';
  END IF;

  SELECT ts.status, ts.expires_at
  INTO v_status, v_expires_at
  FROM public.test_sessions ts
  WHERE ts.id = p_session_id
    AND ts.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Oturum bulunamadı';
  END IF;

  IF v_status <> 'in_progress' THEN
    RAISE EXCEPTION 'Bu oturuma cevap eklenemez';
  END IF;

  IF v_expires_at IS NOT NULL AND v_expires_at <= now() THEN
    RAISE EXCEPTION 'Test oturumunun süresi dolmuş';
  END IF;

  SELECT s.correct_answer
  INTO v_correct_answer
  FROM public.test_session_questions tsq
  JOIN public.test_session_question_snapshots s
    ON s.session_id = tsq.session_id
   AND s.question_id = tsq.question_id
  WHERE tsq.session_id = p_session_id
    AND tsq.question_id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Soru bu oturuma ait değil';
  END IF;

  SELECT qa.solution_revealed_at
  INTO v_solution_revealed_at
  FROM public.question_attempts qa
  WHERE qa.test_session_id = p_session_id
    AND qa.question_id = p_question_id
    AND qa.user_id = v_user_id
  FOR UPDATE;

  IF v_solution_revealed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Çözümü görüntülenmiş sorunun cevabı değiştirilemez';
  END IF;

  v_is_correct :=
    v_normalized_option = upper(btrim(v_correct_answer));

  INSERT INTO public.question_attempts (
    test_session_id,
    question_id,
    user_id,
    user_answer,
    is_correct
  )
  VALUES (
    p_session_id,
    p_question_id,
    v_user_id,
    v_normalized_option,
    v_is_correct
  )
  ON CONFLICT (test_session_id, question_id)
  DO UPDATE SET
    user_answer = EXCLUDED.user_answer,
    is_correct = EXCLUDED.is_correct
  WHERE public.question_attempts.user_id = v_user_id
    AND public.question_attempts.solution_revealed_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cevap güncellenemedi';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'session_id', p_session_id,
    'question_id', p_question_id,
    'saved', true
  );
END;
$function$;