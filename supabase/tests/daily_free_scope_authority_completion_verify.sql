-- TEOSFER Daily Free Scope Authority Completion verification.
-- Run after 20260916170000_daily_free_scope_authority_completion.sql.
-- Runtime mutations are contained in one transaction and are rolled back.

BEGIN;

-- ---------------------------------------------------------------------------
-- A. Static contract/security/invariant checks.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  v_def TEXT;
  v_public_exec BOOLEAN;
BEGIN
  IF to_regprocedure('public.get_or_create_daily_10_set()') IS NULL THEN
    RAISE EXCEPTION 'missing public.get_or_create_daily_10_set()';
  END IF;

  IF to_regprocedure('public.get_or_create_global_daily_plan()') IS NULL THEN
    RAISE EXCEPTION 'missing public.get_or_create_global_daily_plan()';
  END IF;

  IF to_regprocedure('public.resolve_daily_free_scope_for_user(uuid,date)') IS NULL THEN
    RAISE EXCEPTION 'missing internal daily scope resolver';
  END IF;

  IF NOT (
    SELECT p.prosecdef
    FROM pg_proc p
    WHERE p.oid = 'public.get_or_create_daily_10_set()'::regprocedure
  ) THEN
    RAISE EXCEPTION 'get_or_create_daily_10_set must be SECURITY DEFINER';
  END IF;

  IF NOT (
    SELECT p.prosecdef
    FROM pg_proc p
    WHERE p.oid = 'public.get_or_create_global_daily_plan()'::regprocedure
  ) THEN
    RAISE EXCEPTION 'get_or_create_global_daily_plan must be SECURITY DEFINER';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    WHERE p.oid = 'public.get_or_create_daily_10_set()'::regprocedure
      AND 'search_path=public, pg_temp' = ANY(COALESCE(p.proconfig, ARRAY[]::TEXT[]))
  ) THEN
    RAISE EXCEPTION 'Daily 10 RPC search_path is not public, pg_temp';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    WHERE p.oid = 'public.get_or_create_global_daily_plan()'::regprocedure
      AND 'search_path=public, pg_temp' = ANY(COALESCE(p.proconfig, ARRAY[]::TEXT[]))
  ) THEN
    RAISE EXCEPTION 'AI Coach RPC search_path is not public, pg_temp';
  END IF;

  IF NOT has_function_privilege(
    'authenticated',
    'public.get_or_create_daily_10_set()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'authenticated must execute get_or_create_daily_10_set';
  END IF;

  IF has_function_privilege('anon', 'public.get_or_create_daily_10_set()', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute get_or_create_daily_10_set';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
    WHERE p.oid = 'public.get_or_create_daily_10_set()'::regprocedure
      AND a.grantee = 0
      AND a.privilege_type = 'EXECUTE'
  ) INTO v_public_exec;

  IF v_public_exec THEN
    RAISE EXCEPTION 'PUBLIC must not execute get_or_create_daily_10_set';
  END IF;

  IF NOT has_function_privilege(
    'authenticated',
    'public.get_or_create_global_daily_plan()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'authenticated must execute get_or_create_global_daily_plan';
  END IF;

  IF has_function_privilege('anon', 'public.get_or_create_global_daily_plan()', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute get_or_create_global_daily_plan';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
    WHERE p.oid = 'public.get_or_create_global_daily_plan()'::regprocedure
      AND a.grantee = 0
      AND a.privilege_type = 'EXECUTE'
  ) INTO v_public_exec;

  IF v_public_exec THEN
    RAISE EXCEPTION 'PUBLIC must not execute get_or_create_global_daily_plan';
  END IF;

  IF has_function_privilege(
    'authenticated',
    'public.generate_daily_plan(character varying)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'legacy generate_daily_plan must remain closed to authenticated';
  END IF;

  IF has_function_privilege(
    'authenticated',
    'public.generate_global_daily_plan(character varying)',
    'EXECUTE'
  ) OR has_function_privilege(
    'anon',
    'public.generate_global_daily_plan(character varying)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'legacy parameterized global daily plan RPC must be closed';
  END IF;

  IF has_function_privilege(
    'anon',
    'public.get_global_daily_plan_free_questions()',
    'EXECUTE'
  ) OR NOT has_function_privilege(
    'authenticated',
    'public.get_global_daily_plan_free_questions()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'global free-question reader ACL is incorrect';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.conrelid = 'public.daily_10_sets'::regclass
      AND c.conname = 'daily_10_sets_scope_fkey'
      AND c.contype = 'f'
      AND pg_get_constraintdef(c.oid) ILIKE '%user_id, day_date, exam_type%'
      AND pg_get_constraintdef(c.oid) ILIKE '%daily_free_access_scopes%user_id, access_date, exam_type%'
  ) THEN
    RAISE EXCEPTION 'Daily 10 -> shared scope composite FK is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.daily_free_access_scopes'::regclass
      AND t.tgname = 'daily_free_access_scope_identity_guard'
      AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION 'scope immutability trigger is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.daily_plan_day_bindings'::regclass
      AND t.tgname = 'daily_plan_day_binding_scope_guard'
      AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION 'AI Coach binding scope guard is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.daily_plans'::regclass
      AND t.tgname = 'bound_daily_plan_identity_guard'
      AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION 'bound daily plan identity guard is missing';
  END IF;

  v_def := pg_get_functiondef('public.get_or_create_daily_10_set()'::regprocedure);

  IF POSITION('auth.uid()' IN v_def) = 0
     OR POSITION('Europe/Istanbul' IN v_def) = 0
     OR POSITION('resolve_daily_free_scope_for_user' IN v_def) = 0
     OR POSITION('question_exam_eligibility' IN v_def) = 0
     OR POSITION('daily_10_sets' IN v_def) = 0 THEN
    RAISE EXCEPTION 'Daily 10 RPC is missing required server-authority operations';
  END IF;

  v_def := pg_get_functiondef('public.get_or_create_global_daily_plan()'::regprocedure);

  IF POSITION('auth.uid()' IN v_def) = 0
     OR POSITION('Europe/Istanbul' IN v_def) = 0
     OR POSITION('resolve_daily_free_scope_for_user' IN v_def) = 0
     OR POSITION('daily_plan_day_bindings' IN v_def) = 0
     OR POSITION('generate_daily_plan' IN v_def) = 0 THEN
    RAISE EXCEPTION 'AI Coach RPC is missing required server-authority operations';
  END IF;

  v_def := pg_get_functiondef(
    'public.resolve_daily_free_scope_for_user(uuid,date)'::regprocedure
  );

  IF POSITION('profiles' IN v_def) = 0
     OR POSITION('daily_free_access_scopes' IN v_def) = 0
     OR POSITION('pg_advisory_xact_lock' IN v_def) = 0 THEN
    RAISE EXCEPTION 'internal scope resolver is missing profile/scope/lock authority';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.daily_10_sets d10
    LEFT JOIN public.daily_free_access_scopes s
      ON s.user_id = d10.user_id
     AND s.access_date = d10.day_date
     AND s.exam_type = UPPER(BTRIM(d10.exam_type))
    WHERE s.user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'existing Daily 10 data violates shared scope invariant';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp ON dp.id = b.plan_id
    LEFT JOIN public.daily_free_access_scopes s
      ON s.user_id = b.user_id
     AND s.access_date = b.plan_date
     AND s.exam_type = UPPER(BTRIM(dp.exam_type))
    WHERE dp.user_id IS DISTINCT FROM b.user_id
       OR dp.plan_date IS DISTINCT FROM b.plan_date
       OR s.user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'existing AI Coach binding violates owner/date/scope invariant';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- B. Transactional runtime checks using one existing auth/profile user.
--    Any existing same-day daily artifacts for that user are only removed inside
--    this verification transaction and are restored by the final ROLLBACK.
-- ---------------------------------------------------------------------------

DROP TRIGGER IF EXISTS teosfer_verify_daily10_fail_trigger ON public.daily_10_sets;
DROP FUNCTION IF EXISTS public.teosfer_verify_daily10_fail();

CREATE FUNCTION public.teosfer_verify_daily10_fail()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_setting('teosfer.verify_daily10_fail', TRUE) = 'on' THEN
    RAISE EXCEPTION 'TEOSFER_VERIFY_DAILY10_FAULT';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER teosfer_verify_daily10_fail_trigger
  BEFORE INSERT ON public.daily_10_sets
  FOR EACH ROW
  EXECUTE FUNCTION public.teosfer_verify_daily10_fail();

DO $$
DECLARE
  v_user_id UUID;
  v_day DATE;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_exam_a VARCHAR(20);
  v_exam_b VARCHAR(20);
  v_result JSONB;
  v_result2 JSONB;
  v_plan_result JSONB;
  v_ids UUID[];
  v_ids2 UUID[];
  v_plan_id UUID;
  v_count INTEGER;
  v_error TEXT;
BEGIN
  PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
  v_day := CURRENT_DATE;
  v_start := v_day::TIMESTAMP AT TIME ZONE 'Europe/Istanbul';
  v_end := (v_day + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul';

  SELECT p.id
  INTO v_user_id
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE UPPER(BTRIM(p.exam_type)) IN ('DKAB', 'DHBT', 'MBSTS')
    AND (
      SELECT count(DISTINCT q.id)
      FROM public.questions q
      JOIN public.question_exam_eligibility qee ON qee.question_id = q.id
      WHERE q.is_active = TRUE
        AND UPPER(BTRIM(qee.exam_type)) = 'DHBT'
    ) >= 10
    AND (
      SELECT count(DISTINCT q.id)
      FROM public.questions q
      JOIN public.question_exam_eligibility qee ON qee.question_id = q.id
      WHERE q.is_active = TRUE
        AND UPPER(BTRIM(qee.exam_type)) = 'DKAB'
    ) >= 10
  ORDER BY p.id
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'verification requires one auth/profile user and >=10 DHBT/DKAB active eligible questions';
  END IF;

  v_exam_a := 'DHBT';
  v_exam_b := 'DKAB';

  -- Establish a clean same-day test surface inside this transaction only.
  DELETE FROM public.daily_plan_day_bindings
  WHERE user_id = v_user_id AND plan_date = v_day;

  DELETE FROM public.daily_plans
  WHERE user_id = v_user_id AND plan_date = v_day;

  DELETE FROM public.daily_10_sets
  WHERE user_id = v_user_id AND day_date = v_day;

  DELETE FROM public.daily_free_access_scopes
  WHERE user_id = v_user_id AND access_date = v_day;

  DELETE FROM public.user_performance
  WHERE user_id = v_user_id
    AND source_type = 'daily_10'
    AND created_at >= v_start
    AND created_at < v_end;

  UPDATE public.profiles
  SET exam_type = v_exam_a
  WHERE id = v_user_id;

  PERFORM set_config('request.jwt.claim.sub', v_user_id::TEXT, TRUE);
  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_user_id::TEXT, 'role', 'authenticated')::TEXT,
    TRUE
  );

  -- 1. Daily 10 first: server profile establishes the shared scope and exactly
  --    one 10-question persisted set.
  v_result := public.get_or_create_daily_10_set();
  v_ids := ARRAY(
    SELECT jsonb_array_elements_text(v_result -> 'question_ids')::UUID
  );

  IF v_result ->> 'exam_type' <> v_exam_a
     OR v_result ->> 'profile_exam_type' <> v_exam_a
     OR COALESCE((v_result ->> 'scope_locked')::BOOLEAN, TRUE)
     OR cardinality(v_ids) <> 10
     OR (SELECT count(DISTINCT x) FROM unnest(v_ids) x) <> 10 THEN
    RAISE EXCEPTION 'Daily 10 first-use result is invalid: %', v_result;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.daily_10_sets
  WHERE user_id = v_user_id AND day_date = v_day;

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Daily 10 must persist exactly one set per user/day';
  END IF;

  -- 2. Profile switch cannot mint/reset the Daily 10 set.
  UPDATE public.profiles SET exam_type = v_exam_b WHERE id = v_user_id;
  v_result2 := public.get_or_create_daily_10_set();
  v_ids2 := ARRAY(
    SELECT jsonb_array_elements_text(v_result2 -> 'question_ids')::UUID
  );

  IF v_result2 ->> 'exam_type' <> v_exam_a
     OR v_result2 ->> 'profile_exam_type' <> v_exam_b
     OR NOT COALESCE((v_result2 ->> 'scope_locked')::BOOLEAN, FALSE)
     OR v_ids2 IS DISTINCT FROM v_ids THEN
    RAISE EXCEPTION 'profile switch changed Daily 10 authority: %', v_result2;
  END IF;

  -- 3. Daily 10 -> AI Coach must use the same already-locked exam scope.
  v_plan_result := public.get_or_create_global_daily_plan();

  IF v_plan_result ->> 'exam_type' <> v_exam_a THEN
    RAISE EXCEPTION 'AI Coach did not reuse Daily 10 scope: %', v_plan_result;
  END IF;

  SELECT b.plan_id
  INTO v_plan_id
  FROM public.daily_plan_day_bindings b
  WHERE b.user_id = v_user_id AND b.plan_date = v_day;

  IF v_plan_id IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.daily_plans dp
    JOIN public.daily_free_access_scopes s
      ON s.user_id = dp.user_id
     AND s.access_date = dp.plan_date
     AND s.exam_type = UPPER(BTRIM(dp.exam_type))
    WHERE dp.id = v_plan_id
      AND dp.user_id = v_user_id
      AND dp.plan_date = v_day
      AND UPPER(BTRIM(dp.exam_type)) = v_exam_a
  ) THEN
    RAISE EXCEPTION 'authoritative AI Coach binding is invalid';
  END IF;

  -- 4. Scope identity, Daily10->scope FK, binding guard and bound-plan guard
  --    must reject cross-exam/date mutations.
  BEGIN
    UPDATE public.daily_free_access_scopes
    SET exam_type = v_exam_b
    WHERE user_id = v_user_id AND access_date = v_day;
    RAISE EXCEPTION 'scope mutation unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'scope mutation unexpectedly succeeded' THEN RAISE; END IF;
  END;

  BEGIN
    UPDATE public.daily_10_sets
    SET exam_type = v_exam_b
    WHERE user_id = v_user_id AND day_date = v_day;
    RAISE EXCEPTION 'Daily 10 cross-scope mutation unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'Daily 10 cross-scope mutation unexpectedly succeeded' THEN RAISE; END IF;
  END;

  BEGIN
    UPDATE public.daily_plan_day_bindings
    SET plan_date = v_day - 1
    WHERE user_id = v_user_id AND plan_date = v_day;
    RAISE EXCEPTION 'binding date mutation unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'binding date mutation unexpectedly succeeded' THEN RAISE; END IF;
  END;

  BEGIN
    UPDATE public.daily_plans
    SET exam_type = v_exam_b
    WHERE id = v_plan_id;
    RAISE EXCEPTION 'bound plan exam mutation unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'bound plan exam mutation unexpectedly succeeded' THEN RAISE; END IF;
  END;

  -- 5. Reset inside the verification transaction and test the reverse order:
  --    AI Coach first -> profile switch -> Daily 10 must reuse AI scope.
  DELETE FROM public.daily_plan_day_bindings
  WHERE user_id = v_user_id AND plan_date = v_day;
  DELETE FROM public.daily_plans
  WHERE user_id = v_user_id AND plan_date = v_day;
  DELETE FROM public.daily_10_sets
  WHERE user_id = v_user_id AND day_date = v_day;
  DELETE FROM public.daily_free_access_scopes
  WHERE user_id = v_user_id AND access_date = v_day;

  UPDATE public.profiles SET exam_type = v_exam_b WHERE id = v_user_id;

  v_plan_result := public.get_or_create_global_daily_plan();

  IF v_plan_result ->> 'exam_type' <> v_exam_b THEN
    RAISE EXCEPTION 'AI Coach first-use did not use server profile exam: %', v_plan_result;
  END IF;

  UPDATE public.profiles SET exam_type = v_exam_a WHERE id = v_user_id;
  v_result := public.get_or_create_daily_10_set();

  IF v_result ->> 'exam_type' <> v_exam_b
     OR v_result ->> 'profile_exam_type' <> v_exam_a
     OR NOT COALESCE((v_result ->> 'scope_locked')::BOOLEAN, FALSE)
     OR jsonb_array_length(v_result -> 'question_ids') <> 10 THEN
    RAISE EXCEPTION 'Daily 10 did not reuse AI Coach first-use scope: %', v_result;
  END IF;

  -- 6. Fault injection: if Daily 10 persistence fails after scope resolution,
  --    the RPC statement must roll back the newly-created scope as well.
  DELETE FROM public.daily_plan_day_bindings
  WHERE user_id = v_user_id AND plan_date = v_day;
  DELETE FROM public.daily_plans
  WHERE user_id = v_user_id AND plan_date = v_day;
  DELETE FROM public.daily_10_sets
  WHERE user_id = v_user_id AND day_date = v_day;
  DELETE FROM public.daily_free_access_scopes
  WHERE user_id = v_user_id AND access_date = v_day;

  UPDATE public.profiles SET exam_type = v_exam_a WHERE id = v_user_id;
  PERFORM set_config('teosfer.verify_daily10_fail', 'on', TRUE);

  BEGIN
    PERFORM public.get_or_create_daily_10_set();
    RAISE EXCEPTION 'fault injection unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    v_error := SQLERRM;
    IF v_error = 'fault injection unexpectedly succeeded' THEN
      RAISE;
    END IF;
    IF v_error NOT ILIKE '%TEOSFER_VERIFY_DAILY10_FAULT%' THEN
      RAISE EXCEPTION 'fault injection returned unexpected error: %', v_error;
    END IF;
  END;

  PERFORM set_config('teosfer.verify_daily10_fail', 'off', TRUE);

  IF EXISTS (
    SELECT 1 FROM public.daily_free_access_scopes
    WHERE user_id = v_user_id AND access_date = v_day
  ) OR EXISTS (
    SELECT 1 FROM public.daily_10_sets
    WHERE user_id = v_user_id AND day_date = v_day
  ) THEN
    RAISE EXCEPTION 'Daily 10 failure left a partial scope/set row';
  END IF;

  RAISE NOTICE 'daily_free_scope_authority_completion_verify: PASS';
END;
$$;

DROP TRIGGER IF EXISTS teosfer_verify_daily10_fail_trigger ON public.daily_10_sets;
DROP FUNCTION IF EXISTS public.teosfer_verify_daily10_fail();

ROLLBACK;

-- Manual concurrency smoke test (two authenticated sessions, same test user):
-- run get_or_create_daily_10_set() and get_or_create_global_daily_plan() at the
-- same time after clearing that test user's day inside a disposable environment.
-- Expected: one shared scope row, one Daily 10 row, one AI binding, same exam.
