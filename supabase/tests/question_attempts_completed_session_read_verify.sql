BEGIN;
DO $verify$
DECLARE
  u record;
  s record;
  expected_count bigint;
  actual_count bigint;
  payload jsonb;
BEGIN
  FOR u IN SELECT DISTINCT user_id FROM public.question_attempts LOOP
    SELECT count(*) INTO expected_count
    FROM public.question_attempts qa
    JOIN public.test_sessions ts ON ts.id = qa.test_session_id
    WHERE qa.user_id = u.user_id AND ts.user_id=u.user_id AND ts.status='completed';
    PERFORM set_config('request.jwt.claim.sub',u.user_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u.user_id,'role','authenticated')::text,true);
    SET LOCAL ROLE authenticated;
    SELECT count(*) INTO actual_count FROM public.question_attempts;
    IF actual_count <> expected_count THEN
      RAISE EXCEPTION 'RLS visible count mismatch: expected %, got %',expected_count,actual_count;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.question_attempts qa
      WHERE qa.user_id <> auth.uid()
         OR NOT EXISTS (SELECT 1 FROM public.test_sessions ts WHERE ts.id=qa.test_session_id AND ts.status='completed')
    ) THEN RAISE EXCEPTION 'Unfinished or foreign attempt exposed'; END IF;
    RESET ROLE;
  END LOOP;
  FOR s IN SELECT DISTINCT ts.id,ts.user_id,ts.status
    FROM public.test_sessions ts JOIN public.question_attempts qa ON qa.test_session_id=ts.id
  LOOP
    PERFORM set_config('request.jwt.claim.sub',s.user_id::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',s.user_id,'role','authenticated')::text,true);
    SET LOCAL ROLE authenticated;
    payload := public.get_test_session_content(s.id,NULL);
    IF jsonb_array_length(payload->'questions')=0 THEN RAISE EXCEPTION 'Session content missing'; END IF;
    IF s.status <> 'completed' AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(payload->'questions') q
      WHERE q ? 'is_correct' OR (q->'question') ? 'correct_answer'
    ) THEN RAISE EXCEPTION 'Unfinished content leaks correctness'; END IF;
    RESET ROLE;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);
  SET LOCAL ROLE anon;
  SELECT count(*) INTO actual_count FROM public.question_attempts;
  IF actual_count <> 0 THEN RAISE EXCEPTION 'Anonymous access exposed'; END IF;
  RESET ROLE;
END
$verify$;
ROLLBACK;
SELECT 'PASS: owner completed-only SELECT; unfinished/foreign/anon denied; session content RPC preserved' AS verification;
