-- Expose only the answer-lock flag for questions in the caller's own session.
-- Correct answers and explanations remain gated by the existing session rules.
CREATE OR REPLACE FUNCTION public.get_test_session_content(p_session_id uuid, p_question_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
          'solution_revealed', (qa.solution_revealed_at IS NOT NULL),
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
$function$
;
