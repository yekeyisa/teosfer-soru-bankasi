-- TEOSFER 3B-1 verification
--
-- This file is intentionally safe/read-only with respect to application data.
-- It validates:
-- - blueprint availability isolation,
-- - retirement of the legacy generate_test_session entrypoint,
-- - generate_exam_test_session as the sole catalog session authority,
-- - caller binding, ACL, credit/unlock and idempotency safeguards,
-- - catalog-session database invariants.
--
-- Behavioral purchase/session smoke tests should additionally be run under a
-- real authenticated test user in staging.

DO $$
DECLARE
  v_check_def text;
  v_authority_def text;
  v_check_config text;
  v_authority_config text;
  v_dhbt_blueprint_id uuid;
  v_dhbt_required integer;
  v_dhbt_total integer;
  v_dhbt_insufficient integer;
BEGIN
  -- 1. Blueprint helper must exist.
  IF to_regprocedure('public.check_blueprint_question_availability(uuid)') IS NULL THEN
    RAISE EXCEPTION 'check_blueprint_question_availability(uuid) RPC missing';
  END IF;

  -- 2. Legacy blueprint session creator must be completely retired.
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'generate_test_session'
  ) THEN
    RAISE EXCEPTION 'legacy generate_test_session RPC still exists';
  END IF;

  -- 3. New catalog session authority must exist with the expected signature.
  IF to_regprocedure('public.generate_exam_test_session(uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION 'generate_exam_test_session(uuid,uuid) RPC missing';
  END IF;

  -- 4. SECURITY DEFINER contract must remain explicit for the two privileged
  --    database functions that cross normal RLS boundaries.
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
      AND p.oid = 'public.generate_exam_test_session(uuid,uuid)'::regprocedure
      AND p.prosecdef = true
  ) THEN
    RAISE EXCEPTION 'generate_exam_test_session RPC is not SECURITY DEFINER';
  END IF;

  -- 5. SECURITY DEFINER functions must pin search_path.
  SELECT array_to_string(p.proconfig, ',')
  INTO v_check_config
  FROM pg_proc p
  WHERE p.oid = 'public.check_blueprint_question_availability(uuid)'::regprocedure;

  SELECT array_to_string(p.proconfig, ',')
  INTO v_authority_config
  FROM pg_proc p
  WHERE p.oid = 'public.generate_exam_test_session(uuid,uuid)'::regprocedure;

  IF coalesce(v_check_config, '') NOT ILIKE '%search_path=public, pg_temp%' THEN
    RAISE EXCEPTION 'availability RPC search_path is not public, pg_temp: %', v_check_config;
  END IF;

  IF coalesce(v_authority_config, '') NOT ILIKE '%search_path=public%' THEN
    RAISE EXCEPTION 'generate_exam_test_session search_path is not pinned to public: %', v_authority_config;
  END IF;

  SELECT pg_get_functiondef(
    'public.check_blueprint_question_availability(uuid)'::regprocedure
  ) INTO v_check_def;

  SELECT pg_get_functiondef(
    'public.generate_exam_test_session(uuid,uuid)'::regprocedure
  ) INTO v_authority_def;

  -- 6. Availability must remain exam-isolated through question_exam_eligibility.
  IF v_check_def NOT ILIKE '%question_exam_eligibility%'
     OR v_check_def NOT ILIKE '%qee.exam_type%'
     OR v_check_def NOT ILIKE '%exam_type%' THEN
    RAISE EXCEPTION 'availability RPC does not enforce exam eligibility';
  END IF;

  -- Allocation tie-break must remain deterministic and independent of the
  -- display topic_name. Academic display-name edits must not change allocation.
  IF v_check_def ILIKE '%ORDER BY remainder DESC, topic_name%'
     OR v_check_def NOT ILIKE '%ORDER BY remainder DESC, blueprint_topic_id%' THEN
    RAISE EXCEPTION 'blueprint allocation tie-break is topic_name-dependent';
  END IF;

  -- 7. generate_exam_test_session must bind the supplied user id to auth.uid().
  IF v_authority_def NOT ILIKE '%auth.uid()%'
     OR v_authority_def NOT ILIKE '%p_user_id <> v_auth_user_id%' THEN
    RAISE EXCEPTION 'generate_exam_test_session lost auth.uid()/p_user_id ownership binding';
  END IF;

  -- 8. Only signed-in callers and service_role may execute the supported
  --    session authority. anon must not inherit EXECUTE through PUBLIC.
  IF has_function_privilege(
       'anon',
       'public.generate_exam_test_session(uuid,uuid)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'anon unexpectedly has generate_exam_test_session EXECUTE';
  END IF;

  IF NOT has_function_privilege(
       'authenticated',
       'public.generate_exam_test_session(uuid,uuid)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'authenticated is missing generate_exam_test_session EXECUTE';
  END IF;

  IF NOT has_function_privilege(
       'service_role',
       'public.generate_exam_test_session(uuid,uuid)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'service_role is missing generate_exam_test_session EXECUTE';
  END IF;

  -- 9. The supported authority must be catalog-driven and copy only the fixed
  --    question set assigned to the chosen exam_test.
  IF v_authority_def NOT ILIKE '%from public.exam_tests%'
     OR v_authority_def NOT ILIKE '%exam_test_questions%'
     OR v_authority_def NOT ILIKE '%exam_test_id%'
     OR v_authority_def NOT ILIKE '%test_session_questions%' THEN
    RAISE EXCEPTION 'generate_exam_test_session is not catalog/fixed-question driven';
  END IF;

  -- 10. Credit/unlock enforcement must remain inside the same privileged RPC.
  --     This is the control that the retired generate_test_session path lacked.
  IF v_authority_def NOT ILIKE '%current_catalog_access_cycle()%'
     OR v_authority_def NOT ILIKE '%catalog_test_unlocks%'
     OR v_authority_def NOT ILIKE '%v_test.credit_cost%'
     OR v_authority_def NOT ILIKE '%from public.profiles p%'
     OR v_authority_def NOT ILIKE '%for update%'
     OR v_authority_def NOT ILIKE '%credit_transactions%'
     OR v_authority_def NOT ILIKE '%''exam_fee''%'
     OR v_authority_def NOT ILIKE '%insert into public.catalog_test_unlocks%' THEN
    RAISE EXCEPTION 'generate_exam_test_session credit/unlock authority is incomplete';
  END IF;

  -- 11. Start must be idempotent/concurrency-safe before any second charge.
  IF v_authority_def NOT ILIKE '%pg_advisory_xact_lock%'
     OR v_authority_def NOT ILIKE '%status = ''in_progress''%'
     OR v_authority_def NOT ILIKE '%for update%' THEN
    RAISE EXCEPTION 'generate_exam_test_session concurrency/idempotency guard is incomplete';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'test_sessions'
      AND indexname = 'uq_test_sessions_one_active_catalog_test_per_user'
      AND indexdef ILIKE '%UNIQUE%'
      AND indexdef ILIKE '%user_id%'
      AND indexdef ILIKE '%exam_test_id%'
      AND indexdef ILIKE '%in_progress%'
  ) THEN
    RAISE EXCEPTION 'unique active catalog-session invariant is missing';
  END IF;

  -- 12. A session itself must still reject duplicate question ids.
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

  -- 13. Current active DHBT blueprint must still allocate exactly 40 questions
  --     and every topic must remain sufficient after exam isolation.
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

  -- 14. All active blueprints must keep section totals and topic percentages valid.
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
-- A) Confirm public.generate_test_session does not exist and cannot be called.
-- B) Pick an active catalog exam_test and call generate_exam_test_session with
--    p_user_id different from auth.uid(); the call must be rejected.
-- C) For a paid locked exam_test with insufficient credits, start must fail and
--    no test_sessions, catalog_test_unlocks or credit_transactions row may be
--    persisted by that failed call.
-- D) For a paid locked exam_test with sufficient credits, first start must:
--      1. debit exactly credit_cost once,
--      2. create one exam_fee credit transaction,
--      3. create one catalog_test_unlocks row for the current access cycle,
--      4. create one in_progress test_session,
--      5. copy exactly the exam_test_questions fixed set into the session.
-- E) Call generate_exam_test_session again for the same user + exam_test while
--    that session is still in_progress; it must return the same session_id and
--    must not debit credits or create a second unlock/transaction.
-- F) Assert count(*) = count(distinct question_id) for the returned session.
-- G) Complete/abandon the active attempt, then explicitly start again and verify
--    the catalog unlock prevents a second charge within the same access cycle.
-- H) Repeat representative free/paid cases for DKAB, DHBT and MBSTS catalog
--    tests to confirm no exam-type regression.