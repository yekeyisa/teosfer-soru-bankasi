ALTER TABLE public.question_attempts
  ADD COLUMN IF NOT EXISTS solution_revealed_at timestamptz;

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
  v_attempt_id UUID;
  v_solution_revealed_at TIMESTAMPTZ;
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
      SELECT 1 FROM jsonb_object_keys(v_options) AS option_key
      WHERE upper(btrim(option_key)) = v_answer
    ) INTO v_valid_answer;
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

  SELECT qa.id, qa.solution_revealed_at
  INTO v_attempt_id, v_solution_revealed_at
  FROM public.question_attempts qa
  WHERE qa.test_session_id = p_session_id
    AND qa.question_id = p_question_id
    AND qa.user_id = v_user_id
  FOR UPDATE;

  IF v_attempt_id IS NOT NULL AND v_solution_revealed_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', TRUE,
      'question_id', p_question_id,
      'answer_locked', TRUE
    );
  END IF;

  v_is_correct := v_answer = upper(btrim(v_correct_answer));

  IF v_attempt_id IS NULL THEN
    INSERT INTO public.question_attempts (
      user_id, question_id, test_session_id, user_answer, is_correct
    )
    VALUES (
      v_user_id, p_question_id, p_session_id, v_answer, v_is_correct
    )
    ON CONFLICT (test_session_id, question_id) DO NOTHING;

    IF NOT FOUND THEN
      SELECT qa.id, qa.solution_revealed_at
      INTO v_attempt_id, v_solution_revealed_at
      FROM public.question_attempts qa
      WHERE qa.test_session_id = p_session_id
        AND qa.question_id = p_question_id
        AND qa.user_id = v_user_id
      FOR UPDATE;

      IF v_attempt_id IS NULL THEN
        RAISE EXCEPTION 'Cevap kaydı oluşturulamadı.';
      END IF;

      IF v_solution_revealed_at IS NOT NULL THEN
        RETURN jsonb_build_object(
          'success', TRUE,
          'question_id', p_question_id,
          'answer_locked', TRUE
        );
      END IF;

      UPDATE public.question_attempts
      SET user_answer = v_answer, is_correct = v_is_correct
      WHERE id = v_attempt_id;
    END IF;
  ELSE
    UPDATE public.question_attempts
    SET user_answer = v_answer, is_correct = v_is_correct
    WHERE id = v_attempt_id;
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'question_id', p_question_id,
    'answer_locked', FALSE
  );
END;
$body$;

CREATE OR REPLACE FUNCTION public.get_test_session_content(
  p_session_id uuid,
  p_question_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $body$
DECLARE
  v_user_id UUID := auth.uid();
  v_status TEXT;
  v_session_type TEXT;
  v_questions JSONB;
  v_solution JSONB;
  v_attempt_exists BOOLEAN;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.';
  END IF;

  SELECT ts.status, ts.session_type
  INTO v_status, v_session_type
  FROM public.test_sessions ts
  WHERE ts.id = p_session_id
    AND ts.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test oturumu bulunamadı veya kullanıcıya ait değil.';
  END IF;

  IF p_question_id IS NULL THEN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'session_question_id', tsq.id,
          'question_id', tsq.question_id,
          'order_no', tsq.order_no,
          'selected_option', qa.user_answer,
          'question',
            jsonb_build_object(
              'id', tsq.question_id,
              'text', s.question_text,
              'options', s.options,
              'subject', s.subject
            )
            || CASE
                 WHEN v_status = 'completed' THEN
                   jsonb_build_object(
                     'correct_answer', s.correct_answer,
                     'explanation', s.explanation
                   )
                 ELSE '{}'::JSONB
               END
        )
        || CASE
             WHEN v_status = 'completed' THEN
               jsonb_build_object('is_correct', qa.is_correct)
             ELSE '{}'::JSONB
           END
        ORDER BY tsq.order_no
      ),
      '[]'::JSONB
    )
    INTO v_questions
    FROM public.test_session_questions tsq
    JOIN public.test_session_question_snapshots s
      ON s.session_id = tsq.session_id
     AND s.question_id = tsq.question_id
    LEFT JOIN public.question_attempts qa
      ON qa.test_session_id = tsq.session_id
     AND qa.question_id = tsq.question_id
     AND qa.user_id = v_user_id
    WHERE tsq.session_id = p_session_id;

    RETURN jsonb_build_object('questions', v_questions);
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.question_attempts qa
    WHERE qa.test_session_id = p_session_id
      AND qa.question_id = p_question_id
      AND qa.user_id = v_user_id
  )
  INTO v_attempt_exists;

  IF NOT v_attempt_exists THEN
    RAISE EXCEPTION 'Önce bu soruyu cevaplayın.';
  END IF;

  IF v_status <> 'completed'
     AND lower(btrim(v_session_type)) <> 'branch_test' THEN
    RAISE EXCEPTION 'Deneme çözümleri test tamamlandıktan sonra görüntülenebilir.';
  END IF;

  IF v_status <> 'completed'
     AND lower(btrim(v_session_type)) = 'branch_test' THEN
    UPDATE public.question_attempts qa
    SET solution_revealed_at = COALESCE(qa.solution_revealed_at, now())
    WHERE qa.test_session_id = p_session_id
      AND qa.question_id = p_question_id
      AND qa.user_id = v_user_id;
  END IF;

  SELECT jsonb_build_object(
    'question_id', s.question_id,
    'selected_answer', qa.user_answer,
    'is_correct', qa.is_correct,
    'correct_answer', s.correct_answer,
    'explanation', s.explanation
  )
  INTO v_solution
  FROM public.test_session_question_snapshots s
  JOIN public.question_attempts qa
    ON qa.test_session_id = s.session_id
   AND qa.question_id = s.question_id
   AND qa.user_id = v_user_id
  WHERE s.session_id = p_session_id
    AND s.question_id = p_question_id;

  IF v_solution IS NULL THEN
    RAISE EXCEPTION 'Soru bu oturuma ait değil.';
  END IF;

  RETURN v_solution;
END;
$body$;

REVOKE ALL ON FUNCTION public.save_question_answer(uuid,uuid,text)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_question_answer(uuid,uuid,text)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_test_session_content(uuid,uuid)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_test_session_content(uuid,uuid)
TO authenticated, service_role;
