-- Current answer rule: revisions are allowed until the solution is revealed.
-- Uses an existing user and question, creates a disposable session, and rolls back.
BEGIN;

DO $verify$
DECLARE
  v_user_id uuid;
  v_question_id uuid;
  v_session_id uuid := gen_random_uuid();
  v_attempt public.question_attempts%ROWTYPE;
  v_solution jsonb;
  v_rejected boolean := false;
BEGIN
  SELECT p.id INTO v_user_id
  FROM public.profiles AS p
  JOIN auth.users AS u ON u.id = p.id
  LIMIT 1;

  SELECT q.id INTO v_question_id
  FROM public.questions AS q
  LIMIT 1;

  IF v_user_id IS NULL OR v_question_id IS NULL THEN
    RAISE EXCEPTION 'Test için mevcut bir kullanıcı ve soru gerekir';
  END IF;

  INSERT INTO public.test_sessions (id, user_id, exam_type, session_type, status)
  VALUES (v_session_id, v_user_id, 'DKAB', 'branch_test', 'in_progress');

  INSERT INTO public.test_session_questions (session_id, question_id, order_no)
  VALUES (v_session_id, v_question_id, 1);

  INSERT INTO public.test_session_question_snapshots (
    session_id, question_id, question_text, options, subject, correct_answer
  ) VALUES (
    v_session_id, v_question_id, 'Cevap değiştirme testi',
    '{"A":"Birinci","B":"İkinci","C":"Üçüncü","D":"Dördüncü","E":"Beşinci"}'::jsonb,
    'Test', 'A'
  );

  PERFORM set_config('request.jwt.claim.sub', v_user_id::text, true);

  PERFORM public.save_question_answer(v_session_id, v_question_id, 'A');
  PERFORM public.save_question_answer(v_session_id, v_question_id, 'B');

  SELECT * INTO v_attempt
  FROM public.question_attempts AS qa
  WHERE qa.test_session_id = v_session_id
    AND qa.question_id = v_question_id;

  IF v_attempt.user_answer IS DISTINCT FROM 'B'
     OR v_attempt.is_correct IS DISTINCT FROM false
     OR v_attempt.solution_revealed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Çözüm açılmadan cevap A değerinden B değerine değişebilmelidir';
  END IF;

  v_solution := public.get_test_session_content(v_session_id, v_question_id);

  IF v_solution->>'correct_answer' IS DISTINCT FROM 'A' THEN
    RAISE EXCEPTION 'Çözüm beklenen doğru cevabı döndürmedi';
  END IF;

  BEGIN
    PERFORM public.save_question_answer(v_session_id, v_question_id, 'C');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Çözümü görüntülenmiş sorunun cevabı değiştirilemez%' THEN
      RAISE;
    END IF;
    v_rejected := true;
  END;

  SELECT * INTO v_attempt
  FROM public.question_attempts AS qa
  WHERE qa.test_session_id = v_session_id
    AND qa.question_id = v_question_id;

  IF NOT v_rejected
     OR v_attempt.user_answer IS DISTINCT FROM 'B'
     OR v_attempt.solution_revealed_at IS NULL THEN
    RAISE EXCEPTION 'Çözüm açıldıktan sonra cevap B olarak kilitli kalmalıdır';
  END IF;

  IF has_function_privilege('anon', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE')
     OR has_function_privilege('public', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/PUBLIC save_question_answer çağırmamalıdır';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.save_question_answer(uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated/service_role save_question_answer çağırabilmelidir';
  END IF;

  RAISE NOTICE 'TEST_SESSION_ANSWER_REVISION_LOCK_VERIFY | passed=true';
END
$verify$;

ROLLBACK;
