-- TEOSFER 3B-1 verification
--
-- This file is intentionally safe/read-only with respect to application data.
-- It validates the deployed catalog, security contract, exam isolation and
-- duplicate-prevention implementation. Behavioral session-creation smoke tests
-- should additionally be run under a real authenticated test user in staging.

DO $$
DECLARE
  v_check_def text;
  v_session_def text;
  v_check_config text;
  v_session_config text;
  v_dhbt_blueprint_id uuid;
  v_dhbt_required integer;
  v_dhbt_total integer;
  v_dhbt_insufficient integer;
BEGIN
  -- 1. RPC existence + stable signatures.
  IF to_regprocedure('public.check_blueprint_question_availability(uuid)') IS NULL THEN
    RAISE EXCEPTION 'check_blueprint_question_availability(uuid) RPC missing';
  END IF;

  IF to_regprocedure('public.generate_test_session(uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION 'generate_test_session(uuid,uuid) RPC missing';
  END IF;

  -- 2. SECURITY DEFINER must remain enabled.
  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.oid = 'public.check_blueprint_question_availability(uuid)'::regprocedure
      AND p.prosecdef = true
  ) THEN
    RAISE EXCEPTION 'availability RPC is not SECURITY DEFINER';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.oid = 'public.generate_test_session(uuid,uuid)'::regprocedure
      AND p.prosecdef = true
  ) THEN
    RAISE EXCEPTION 'generate_test_session RPC is not SECURITY DEFINER';
  END IF;

  -- 3. Hardened search_path must include public + pg_temp.
  SELECT array_to_string(p.proconfig, ',')
  INTO v_check_config
  FROM pg_proc p
  WHERE p.oid = 'public.check_blueprint_question_availability(uuid)'::regprocedure;

  SELECT array_to_string(p.proconfig, ',')
  INTO v_session_config
  FROM pg_proc p
  WHERE p.oid = 'public.generate_test_session(uuid,uuid)'::regprocedure;

  IF coalesce(v_check_config, '') NOT ILIKE '%search_path=public, pg_temp%' THEN
    RAISE EXCEPTION 'availability RPC search_path is not public, pg_temp: %', v_check_config;
  END IF;

  IF coalesce(v_session_config, '') NOT ILIKE '%search_path=public, pg_temp%' THEN
    RAISE EXCEPTION 'generate_test_session search_path is not public, pg_temp: %', v_session_config;
  END IF;

  SELECT pg_get_functiondef(
    'public.check_blueprint_question_availability(uuid)'::regprocedure
  ) INTO v_check_def;

  SELECT pg_get_functiondef(
    'public.generate_test_session(uuid,uuid)'::regprocedure
  ) INTO v_session_def;

  -- 4. Availability must be exam isolated through question_exam_eligibility.
  IF v_check_def NOT ILIKE '%question_exam_eligibility%'
     OR v_check_def NOT ILIKE '%qee.exam_type%'
     OR v_check_def NOT ILIKE '%exam_type%' THEN
    RAISE EXCEPTION 'availability RPC does not enforce exam eligibility';
  END IF;

  -- 5. Session generation must be exam isolated too.
  IF v_session_def NOT ILIKE '%question_exam_eligibility%'
     OR v_session_def NOT ILIKE '%qee.exam_type%'
     OR v_session_def NOT ILIKE '%v_exam_type%' THEN
    RAISE EXCEPTION 'generate_test_session does not enforce exam eligibility';
  END IF;

  -- 6. Caller identity binding must remain server-authoritative.
  IF v_session_def NOT ILIKE '%auth.uid()%'
     OR v_session_def NOT ILIKE '%p_user_id <> v_auth_user_id%' THEN
    RAISE EXCEPTION 'generate_test_session lost auth.uid()/p_user_id ownership binding';
  END IF;

  -- Allocation tie-break must be stable and independent of display topic_name.
  -- This keeps later academic display-name corrections from changing question
  -- allocation and aligns student sessions with generate_exam_tests.
  IF v_check_def ILIKE '%ORDER BY remainder DESC, topic_name%'
     OR v_session_def ILIKE '%ORDER BY remainder DESC, topic_name%'
     OR v_check_def NOT ILIKE '%ORDER BY remainder DESC, blueprint_topic_id%'
     OR v_session_def NOT ILIKE '%ORDER BY remainder DESC, blueprint_topic_id%' THEN
    RAISE EXCEPTION 'blueprint allocation tie-break is still topic_name-dependent';
  END IF;

  -- 7. Same-session duplicate prevention must be explicit before INSERT.
  IF v_session_def NOT ILIKE '%NOT EXISTS%'
     OR v_session_def NOT ILIKE '%test_session_questions%'
     OR v_session_def NOT ILIKE '%existing.session_id = v_session_id%'
     OR v_session_def NOT ILIKE '%existing.question_id = q.id%' THEN
    RAISE EXCEPTION 'generate_test_session lacks same-session duplicate exclusion';
  END IF;

  -- The DB unique constraint remains the final defense-in-depth layer.
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'test_session_questions'
      AND indexdef ILIKE '%UNIQUE%'
      AND indexdef ILIKE '%(session_id, question_id)%'
  ) THEN
    RAISE EXCEPTION 'test_session_questions unique(session_id, question_id) missing';
  END IF;

  -- 8. Current active DHBT blueprint must still allocate exactly 40 questions
  --    and every topic must be sufficient after exam isolation.
  SELECT eb.id, eb.total_questions
  INTO v_dhbt_blueprint_id, v_dhbt_total
  FROM public.exam_blueprints eb
  WHERE lower(trim(eb.exam_type)) = 'dhbt'
    AND eb.is_active = true
  ORDER BY eb.year DESC
  LIMIT 1;

  IF v_dhbt_blueprint_id IS NULL THEN
    RAISE EXCEPTION 'active DHBT blueprint missing';
  END IF;

  SELECT
    coalesce(sum(required_questions), 0),
    count(*) FILTER (WHERE is_sufficient IS NOT TRUE)
  INTO
    v_dhbt_required,
    v_dhbt_insufficient
  FROM public.check_blueprint_question_availability(v_dhbt_blueprint_id);

  IF v_dhbt_required <> v_dhbt_total OR v_dhbt_total <> 40 THEN
    RAISE EXCEPTION
      'DHBT allocation changed unexpectedly. blueprint=%, required=%',
      v_dhbt_total,
      v_dhbt_required;
  END IF;

  IF v_dhbt_insufficient <> 0 THEN
    RAISE EXCEPTION
      'DHBT contains % insufficient blueprint topic(s) after exam isolation',
      v_dhbt_insufficient;
  END IF;

  -- 9. All active blueprints must keep section totals and topic percentages valid.
  IF EXISTS (
    SELECT 1
    FROM public.exam_blueprints eb
    LEFT JOIN (
      SELECT blueprint_id, sum(question_count)::integer AS section_total
      FROM public.blueprint_sections
      GROUP BY blueprint_id
    ) s ON s.blueprint_id = eb.id
    WHERE eb.is_active = true
      AND coalesce(s.section_total, 0) <> eb.total_questions
  ) THEN
    RAISE EXCEPTION 'active blueprint section total mismatch';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.blueprint_sections bs
    JOIN public.exam_blueprints eb ON eb.id = bs.blueprint_id
    LEFT JOIN (
      SELECT section_id, sum(percentage)::integer AS percentage_total
      FROM public.blueprint_topics
      GROUP BY section_id
    ) t ON t.section_id = bs.id
    WHERE eb.is_active = true
      AND coalesce(t.percentage_total, 0) <> 100
  ) THEN
    RAISE EXCEPTION 'active blueprint topic percentages do not total 100';
  END IF;
END;
$$;

SELECT 'blueprint_session_exam_isolation_verify: PASS' AS result;

-- ---------------------------------------------------------------------------
-- Staging behavioral smoke-test checklist (requires a real authenticated user)
-- ---------------------------------------------------------------------------
-- A) Generate a DHBT session and assert exactly 40 rows in
--    public.test_session_questions for the returned session_id.
-- B) Assert count(*) = count(distinct question_id) for that session.
-- C) Assert every selected question has a DHBT row in
--    public.question_exam_eligibility.
-- D) Temporarily make one required topic insufficient inside an explicit
--    BEGIN/ROLLBACK test transaction; generate_test_session must fail and no
--    persistent test_sessions/test_session_questions rows may remain.
-- E) Call generate_test_session with p_user_id different from auth.uid(); it
--    must reject the call.
-- F) Repeat A-C for active DKAB and MBSTS blueprints to confirm no regression.
