-- TEOSFER daily-plan answer idempotency hardening verifier.
-- Intended for rollback-only validation against a seeded runtime database.
BEGIN;

DO $verify$
DECLARE
  v_def text;
BEGIN
  SELECT lower(pg_get_functiondef(to_regprocedure(
    'public.submit_practice_answer(uuid,character varying,character varying,uuid)'
  ))) INTO v_def;

  IF v_def IS NULL THEN
    RAISE EXCEPTION 'submit_practice_answer not found';
  END IF;

  IF position('for update of dp' in v_def) = 0 THEN
    RAISE EXCEPTION 'daily_plan row lock missing';
  END IF;

  IF position('p_question_id = any(dp.completed_ids)' in v_def) = 0 THEN
    RAISE EXCEPTION 'completed question duplicate guard missing';
  END IF;

  IF has_function_privilege('anon',
      'public.submit_practice_answer(uuid,character varying,character varying,uuid)',
      'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute submit_practice_answer';
  END IF;

  IF NOT has_function_privilege('authenticated',
      'public.submit_practice_answer(uuid,character varying,character varying,uuid)',
      'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated execute grant missing';
  END IF;
END
$verify$;

CREATE TEMP TABLE daily_plan_answer_idempotency_results(
  test_name text PRIMARY KEY,
  passed boolean NOT NULL,
  detail text NOT NULL
) ON COMMIT DROP;

DO $test$
DECLARE
  v_user uuid;
  v_exam text;
  v_q1 uuid;
  v_q2 uuid;
  v_q3 uuid;
  v_q1_correct text;
  v_q2_correct text;
  v_q1_wrong text;
  v_plan uuid;
  v_day date;
  v_id1 uuid := gen_random_uuid();
  v_id2 uuid := gen_random_uuid();
  v_id3 uuid := gen_random_uuid();
  v_r1 jsonb;
  v_r2 jsonb;
  v_retry jsonb;
  v_r_q2 jsonb;
  v_count integer;
  v_correct_count integer;
  v_completed_count integer;
  v_status text;
BEGIN
  PERFORM set_config('TimeZone','Europe/Istanbul',true);
  v_day := CURRENT_DATE;

  SELECT p.id, upper(trim(p.exam_type))
  INTO v_user, v_exam
  FROM public.profiles p
  WHERE COALESCE(p.role,'student') <> 'admin'
    AND upper(trim(p.exam_type)) IN ('DKAB','DHBT','MBSTS')
    AND NOT EXISTS (
      SELECT 1 FROM public.daily_free_access_scopes s
      WHERE s.user_id=p.id AND s.access_date=v_day
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.daily_plan_day_bindings b
      WHERE b.user_id=p.id AND b.plan_date=v_day
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.daily_plans dp
      WHERE dp.user_id=p.id AND dp.plan_date=v_day
    )
  ORDER BY p.created_at NULLS LAST,p.id
  LIMIT 1;

  IF v_user IS NULL THEN
    RAISE EXCEPTION 'No suitable profile for rollback-only verifier';
  END IF;

  SELECT q.id, upper(trim(q.correct_answer))
  INTO v_q1, v_q1_correct
  FROM public.questions q
  JOIN public.question_exam_eligibility qee
    ON qee.question_id=q.id
   AND upper(trim(qee.exam_type))=v_exam
  WHERE q.is_active=true
    AND upper(trim(q.correct_answer)) IN ('A','B','C','D','E')
    AND jsonb_typeof(q.options)='object'
    AND q.options ?& ARRAY['A','B','C','D','E']::text[]
  ORDER BY q.created_at NULLS LAST,q.id
  LIMIT 1;

  SELECT q.id, upper(trim(q.correct_answer))
  INTO v_q2, v_q2_correct
  FROM public.questions q
  JOIN public.question_exam_eligibility qee
    ON qee.question_id=q.id
   AND upper(trim(qee.exam_type))=v_exam
  WHERE q.id<>v_q1
    AND q.is_active=true
    AND upper(trim(q.correct_answer)) IN ('A','B','C','D','E')
    AND jsonb_typeof(q.options)='object'
    AND q.options ?& ARRAY['A','B','C','D','E']::text[]
  ORDER BY q.created_at NULLS LAST,q.id
  LIMIT 1;

  SELECT q.id INTO v_q3
  FROM public.questions q
  JOIN public.question_exam_eligibility qee
    ON qee.question_id=q.id
   AND upper(trim(qee.exam_type))=v_exam
  WHERE q.id NOT IN (v_q1,v_q2)
    AND q.is_active=true
  ORDER BY q.created_at NULLS LAST,q.id
  LIMIT 1;

  IF v_q1 IS NULL OR v_q2 IS NULL OR v_q3 IS NULL THEN
    RAISE EXCEPTION 'Need three eligible questions';
  END IF;

  v_q1_wrong := CASE v_q1_correct WHEN 'A' THEN 'B' ELSE 'A' END;

  INSERT INTO public.daily_free_access_scopes(user_id,access_date,exam_type)
  VALUES(v_user,v_day,v_exam);

  INSERT INTO public.daily_plans(
    user_id,exam_type,plan_date,question_ids,completed_ids,status
  ) VALUES(
    v_user,v_exam,v_day,ARRAY[v_q1,v_q2]::uuid[],ARRAY[]::uuid[],'in_progress'
  ) RETURNING id INTO v_plan;

  INSERT INTO public.daily_plan_day_bindings(user_id,plan_date,plan_id)
  VALUES(v_user,v_day,v_plan);

  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  PERFORM set_config('request.jwt.claim.sub',v_user::text,true);

  v_r1 := public.submit_practice_answer(v_q1,v_q1_wrong,'daily_plan',v_id1);

  SELECT count(*), count(*) FILTER (WHERE is_correct)
  INTO v_count,v_correct_count
  FROM public.user_performance
  WHERE user_id=v_user
    AND question_id=v_q1
    AND source_type='daily_plan'
    AND created_at >= (v_day::timestamp AT TIME ZONE 'Europe/Istanbul')
    AND created_at < ((v_day+1)::timestamp AT TIME ZONE 'Europe/Istanbul');

  INSERT INTO daily_plan_answer_idempotency_results VALUES(
    'first_answer_creates_one_record',
    COALESCE((v_r1->>'duplicate')::boolean,false)=false
      AND v_count=1 AND v_correct_count=0,
    format('duplicate=%s rows=%s correct_rows=%s',v_r1->>'duplicate',v_count,v_correct_count)
  );

  v_r2 := public.submit_practice_answer(v_q1,v_q1_correct,'daily_plan',v_id2);

  SELECT count(*), count(*) FILTER (WHERE is_correct)
  INTO v_count,v_correct_count
  FROM public.user_performance
  WHERE user_id=v_user
    AND question_id=v_q1
    AND source_type='daily_plan'
    AND created_at >= (v_day::timestamp AT TIME ZONE 'Europe/Istanbul')
    AND created_at < ((v_day+1)::timestamp AT TIME ZONE 'Europe/Istanbul');

  INSERT INTO daily_plan_answer_idempotency_results VALUES(
    'different_client_id_cannot_change_first_answer',
    COALESCE((v_r2->>'duplicate')::boolean,false)=true
      AND COALESCE((v_r2->>'is_correct')::boolean,true)=false
      AND v_count=1 AND v_correct_count=0,
    format('duplicate=%s returned_correct=%s rows=%s correct_rows=%s',
      v_r2->>'duplicate',v_r2->>'is_correct',v_count,v_correct_count)
  );

  v_retry := public.submit_practice_answer(v_q1,v_q1_wrong,'daily_plan',v_id1);
  INSERT INTO daily_plan_answer_idempotency_results VALUES(
    'same_client_id_retry_stays_idempotent',
    COALESCE((v_retry->>'duplicate')::boolean,false)=true
      AND COALESCE((v_retry->>'is_correct')::boolean,true)=false,
    format('duplicate=%s returned_correct=%s',v_retry->>'duplicate',v_retry->>'is_correct')
  );

  SELECT cardinality(completed_ids) INTO v_completed_count
  FROM public.daily_plans WHERE id=v_plan;
  INSERT INTO daily_plan_answer_idempotency_results VALUES(
    'completed_ids_has_question_once',
    v_completed_count=1,
    format('completed_ids_count=%s',v_completed_count)
  );

  v_r_q2 := public.submit_practice_answer(v_q2,v_q2_correct,'daily_plan',v_id3);
  SELECT cardinality(completed_ids),status
  INTO v_completed_count,v_status
  FROM public.daily_plans WHERE id=v_plan;

  SELECT count(*) INTO v_count
  FROM public.user_performance
  WHERE user_id=v_user
    AND source_type='daily_plan'
    AND question_id IN (v_q1,v_q2)
    AND created_at >= (v_day::timestamp AT TIME ZONE 'Europe/Istanbul')
    AND created_at < ((v_day+1)::timestamp AT TIME ZONE 'Europe/Istanbul');

  INSERT INTO daily_plan_answer_idempotency_results VALUES(
    'different_question_still_works',
    COALESCE((v_r_q2->>'duplicate')::boolean,false)=false
      AND v_completed_count=2 AND v_status='completed' AND v_count=2,
    format('duplicate=%s completed_ids=%s status=%s rows=%s',
      v_r_q2->>'duplicate',v_completed_count,v_status,v_count)
  );

  BEGIN
    PERFORM public.submit_practice_answer(v_q3,'A','daily_plan',gen_random_uuid());
    INSERT INTO daily_plan_answer_idempotency_results VALUES(
      'out_of_plan_question_rejected',false,'unexpectedly accepted');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO daily_plan_answer_idempotency_results VALUES(
      'out_of_plan_question_rejected',
      SQLSTATE='42501',
      format('sqlstate=%s message=%s',SQLSTATE,SQLERRM)
    );
  END;
END
$test$;

DO $assert$
DECLARE
  v_failed integer;
BEGIN
  SELECT count(*) INTO v_failed
  FROM daily_plan_answer_idempotency_results
  WHERE NOT passed;

  IF v_failed <> 0 THEN
    RAISE EXCEPTION 'daily_plan_answer_idempotency_verify failed: % cases', v_failed;
  END IF;
END
$assert$;

SELECT *
FROM daily_plan_answer_idempotency_results
ORDER BY test_name;

ROLLBACK;
