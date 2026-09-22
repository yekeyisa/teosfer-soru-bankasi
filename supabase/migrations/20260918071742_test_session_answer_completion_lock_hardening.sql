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
  ON CONFLICT (test_session_id, question_id)
  DO UPDATE
  SET
    user_id = EXCLUDED.user_id,
    user_answer = EXCLUDED.user_answer,
    is_correct = EXCLUDED.is_correct;

  RETURN jsonb_build_object(
    'success', TRUE,
    'question_id', p_question_id
  );
END;
$body$;

CREATE OR REPLACE FUNCTION public.complete_test_session(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $body$
DECLARE
  v_user_id UUID;
  v_status TEXT;
  v_exam_type TEXT;
  v_session_type TEXT;
  v_total_questions INTEGER;
  v_answered_questions INTEGER;
  v_correct_count INTEGER;
  v_wrong_count INTEGER;
  v_empty_count INTEGER;
  v_net_score NUMERIC;
  v_attempt RECORD;
  v_stage SMALLINT;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.';
  END IF;

  SELECT status, exam_type, session_type
  INTO v_status, v_exam_type, v_session_type
  FROM public.test_sessions
  WHERE id = p_session_id
    AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test oturumu bulunamadı veya kullanıcıya ait değil.';
  END IF;

  v_exam_type := UPPER(TRIM(COALESCE(v_exam_type, '')));

  IF v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Test oturumunda geçerli bir sınav tipi bulunamadı.';
  END IF;

  IF v_status = 'completed' THEN
    RETURN (
      SELECT jsonb_build_object(
        'success', TRUE,
        'already_completed', TRUE,
        'session_id', id,
        'total_questions', correct_count + wrong_count + empty_count,
        'correct_count', correct_count,
        'wrong_count', wrong_count,
        'empty_count', empty_count,
        'net_score', net_score,
        'score', score
      )
      FROM public.test_sessions
      WHERE id = p_session_id
        AND user_id = v_user_id
    );
  END IF;

  IF v_status <> 'in_progress' THEN
    RAISE EXCEPTION 'Bu test artık tamamlanamaz. Mevcut durum: %.', v_status;
  END IF;

  SELECT count(*)
  INTO v_total_questions
  FROM public.test_session_questions
  WHERE session_id = p_session_id;

  IF v_total_questions = 0 THEN
    RAISE EXCEPTION 'Test oturumunda soru bulunmuyor.';
  END IF;

  SELECT
    count(*) FILTER (WHERE is_correct = TRUE),
    count(*) FILTER (WHERE is_correct = FALSE),
    count(*)
  INTO v_correct_count, v_wrong_count, v_answered_questions
  FROM public.question_attempts
  WHERE test_session_id = p_session_id
    AND user_id = v_user_id;

  v_empty_count := v_total_questions - v_answered_questions;

  IF v_empty_count < 0 THEN
    RAISE EXCEPTION 'Cevap kayıtları test soru sayısından fazla.';
  END IF;

  v_net_score := round(
    v_correct_count - (v_wrong_count / 4.0),
    2
  );

  UPDATE public.test_sessions
  SET
    status = 'completed',
    completed_at = now(),
    correct_count = v_correct_count,
    wrong_count = v_wrong_count,
    empty_count = v_empty_count,
    net_score = v_net_score,
    score = v_net_score,
    updated_at = now()
  WHERE id = p_session_id
    AND user_id = v_user_id
    AND status = 'in_progress';

  IF NOT FOUND THEN
    SELECT status
    INTO v_status
    FROM public.test_sessions
    WHERE id = p_session_id
      AND user_id = v_user_id;

    IF v_status = 'completed' THEN
      RETURN (
        SELECT jsonb_build_object(
          'success', TRUE,
          'already_completed', TRUE,
          'session_id', id,
          'total_questions', correct_count + wrong_count + empty_count,
          'correct_count', correct_count,
          'wrong_count', wrong_count,
          'empty_count', empty_count,
          'net_score', net_score,
          'score', score
        )
        FROM public.test_sessions
        WHERE id = p_session_id
          AND user_id = v_user_id
      );
    END IF;

    RAISE EXCEPTION 'Test tamamlanırken session güncellenemedi.';
  END IF;

  INSERT INTO public.user_performance (
    user_id,
    exam_type,
    question_id,
    is_correct,
    topic_name,
    source_type,
    test_session_id
  )
  SELECT
    v_user_id,
    v_exam_type,
    qa.question_id,
    qa.is_correct,
    q.subject,
    v_session_type,
    p_session_id
  FROM public.question_attempts qa
  JOIN public.questions q
    ON q.id = qa.question_id
  WHERE qa.test_session_id = p_session_id
    AND qa.user_id = v_user_id
  ON CONFLICT DO NOTHING;

  FOR v_attempt IN
    SELECT qa.question_id, qa.is_correct
    FROM public.question_attempts qa
    WHERE qa.test_session_id = p_session_id
      AND qa.user_id = v_user_id
    ORDER BY qa.question_id ASC
  LOOP
    IF v_attempt.is_correct = FALSE THEN
      PERFORM public.transition_error_notebook_internal(
        v_user_id,
        v_exam_type,
        v_attempt.question_id,
        'EXTERNAL_WRONG'
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', TRUE,
    'already_completed', FALSE,
    'session_id', p_session_id,
    'total_questions', v_total_questions,
    'answered_questions', v_answered_questions,
    'correct_count', v_correct_count,
    'wrong_count', v_wrong_count,
    'empty_count', v_empty_count,
    'net_score', v_net_score,
    'score', v_net_score
  );
END;
$body$;

REVOKE ALL ON FUNCTION public.save_question_answer(uuid,uuid,text)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_question_answer(uuid,uuid,text)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.complete_test_session(uuid)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_test_session(uuid)
TO authenticated, service_role;
