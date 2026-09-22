CREATE OR REPLACE FUNCTION public.save_question_answer(
  p_session_id uuid,
  p_question_id uuid,
  p_user_answer text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $body$
DECLARE
  v_user_id UUID := auth.uid();
  v_session_status TEXT;
  v_expires_at TIMESTAMPTZ;
  v_correct_answer TEXT;
  v_options JSONB;
  v_answer TEXT;
  v_is_correct BOOLEAN;
  v_valid_answer BOOLEAN := FALSE;
  v_existing_answer TEXT;
  v_existing_is_correct BOOLEAN;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.';
  END IF;

  SELECT ts.status, ts.expires_at
  INTO v_session_status, v_expires_at
  FROM public.test_sessions ts
  WHERE ts.id = p_session_id
    AND ts.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test oturumu bulunamadı veya kullanıcıya ait değil.';
  END IF;

  IF v_session_status <> 'in_progress' THEN
    RAISE EXCEPTION 'Bu test artık cevap kabul etmiyor.';
  END IF;

  IF v_expires_at IS NOT NULL AND v_expires_at <= now() THEN
    RAISE EXCEPTION 'Bu test oturumunun süresi dolmuş.';
  END IF;

  SELECT qa.user_answer, qa.is_correct
  INTO v_existing_answer, v_existing_is_correct
  FROM public.question_attempts qa
  WHERE qa.test_session_id = p_session_id
    AND qa.question_id = p_question_id
    AND qa.user_id = v_user_id
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', TRUE,
      'question_id', p_question_id,
      'already_answered', TRUE,
      'selected_option', v_existing_answer,
      'is_correct', v_existing_is_correct
    );
  END IF;

  SELECT s.correct_answer, s.options
  INTO v_correct_answer, v_options
  FROM public.test_session_question_snapshots s
  WHERE s.session_id = p_session_id
    AND s.question_id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bu soru belirtilen test oturumunda bulunmuyor.';
  END IF;

  IF p_user_answer IS NULL OR btrim(p_user_answer) = '' THEN
    RAISE EXCEPTION 'Geçerli bir cevap gönderilmelidir.';
  END IF;

  v_answer := upper(btrim(p_user_answer));

  IF v_correct_answer IS NULL OR btrim(v_correct_answer) = '' THEN
    RAISE EXCEPTION 'Session snapshot doğru cevap bilgisi bulunamadı.';
  END IF;

  IF v_options IS NULL THEN
    RAISE EXCEPTION 'Session snapshot seçenekleri bulunamadı.';
  END IF;

  IF jsonb_typeof(v_options) = 'object' THEN
    SELECT EXISTS (
      SELECT 1
      FROM jsonb_object_keys(v_options) AS option_key
      WHERE upper(btrim(option_key)) = v_answer
    )
    INTO v_valid_answer;
  ELSIF jsonb_typeof(v_options) = 'array' THEN
    v_valid_answer :=
      length(v_answer) = 1
      AND ascii(v_answer) BETWEEN ascii('A') AND ascii('Z')
      AND (ascii(v_answer) - ascii('A')) < jsonb_array_length(v_options);
  ELSE
    v_valid_answer := FALSE;
  END IF;

  IF NOT v_valid_answer THEN
    RAISE EXCEPTION 'Gönderilen cevap bu sorunun geçerli seçeneklerinden biri değil.';
  END IF;

  v_is_correct := v_answer = upper(btrim(v_correct_answer));

  INSERT INTO public.question_attempts (
    user_id,
    question_id,
    test_session_id,
    user_answer,
    is_correct
  )
  VALUES (
    v_user_id,
    p_question_id,
    p_session_id,
    v_answer,
    v_is_correct
  )
  ON CONFLICT (test_session_id, question_id) DO NOTHING;

  IF NOT FOUND THEN
    SELECT qa.user_answer, qa.is_correct
    INTO v_existing_answer, v_existing_is_correct
    FROM public.question_attempts qa
    WHERE qa.test_session_id = p_session_id
      AND qa.question_id = p_question_id
      AND qa.user_id = v_user_id
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Cevap kaydı oluşturulamadı.';
    END IF;

    RETURN jsonb_build_object(
      'success', TRUE,
      'question_id', p_question_id,
      'already_answered', TRUE,
      'selected_option', v_existing_answer,
      'is_correct', v_existing_is_correct
    );
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'question_id', p_question_id,
    'already_answered', FALSE,
    'selected_option', v_answer,
    'is_correct', v_is_correct
  );
END;
$body$;

REVOKE ALL ON FUNCTION public.save_question_answer(uuid,uuid,text)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.save_question_answer(uuid,uuid,text)
TO authenticated, service_role;
