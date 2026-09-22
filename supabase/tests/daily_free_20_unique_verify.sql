-- TEOSFER
-- Verification for:
--   Daily 10 = 10 distinct free questions
--   AI Coach = 10 additional distinct free questions
--   same Europe/Istanbul day + same locked exam scope
--
-- This script is intentionally transactional and ends with ROLLBACK.
-- It temporarily clears today's records for one eligible user, runs both
-- first-open orders, then restores everything automatically via rollback.
--
-- Run against a local/test PostgreSQL/Supabase database.
-- Do not treat this as a production data migration.

BEGIN;

DO $verify_static$
DECLARE
  v_daily10_def TEXT;
  v_ai_wrapper_def TEXT;
  v_ai_generator_def TEXT;
  v_scope_def TEXT;
  v_count INT;
BEGIN
  SELECT pg_get_functiondef(p.oid)
  INTO v_daily10_def
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'get_or_create_daily_10_set'
    AND p.prokind = 'f'
  LIMIT 1;

  SELECT pg_get_functiondef(p.oid)
  INTO v_ai_wrapper_def
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'get_or_create_global_daily_plan'
    AND p.prokind = 'f'
  LIMIT 1;

  SELECT pg_get_functiondef(p.oid)
  INTO v_ai_generator_def
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'generate_daily_plan'
    AND p.prokind = 'f'
  LIMIT 1;

  SELECT pg_get_functiondef(p.oid)
  INTO v_scope_def
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'resolve_daily_free_scope_for_user'
    AND p.prokind = 'f'
  LIMIT 1;

  IF v_daily10_def IS NULL
     OR v_ai_wrapper_def IS NULL
     OR v_ai_generator_def IS NULL
     OR v_scope_def IS NULL THEN
    RAISE EXCEPTION 'Required daily free-access functions are missing.';
  END IF;

  IF position(
    'resolve_daily_free_scope_for_user'
    IN v_daily10_def
  ) = 0 THEN
    RAISE EXCEPTION
      'Daily 10 no longer uses the shared daily scope resolver.';
  END IF;

  IF position(
    'resolve_daily_free_scope_for_user'
    IN v_ai_wrapper_def
  ) = 0 THEN
    RAISE EXCEPTION
      'AI Coach no longer uses the shared daily scope resolver.';
  END IF;

  IF position(
    'pg_advisory_xact_lock'
    IN v_scope_def
  ) = 0 THEN
    RAISE EXCEPTION
      'Shared daily scope resolver lost its transaction advisory lock.';
  END IF;

  IF position(
    'Europe/Istanbul'
    IN v_scope_def
  ) = 0
     AND position(
       'Europe/Istanbul'
       IN v_daily10_def
     ) = 0 THEN
    RAISE EXCEPTION
      'Europe/Istanbul day authority could not be verified.';
  END IF;

  IF position(
    'daily_plan_day_bindings'
    IN v_daily10_def
  ) = 0
     OR position(
       'v_ai_free_ids'
       IN v_daily10_def
     ) = 0 THEN
    RAISE EXCEPTION
      'Daily 10 does not exclude the persisted AI Coach free set.';
  END IF;

  IF position(
    'daily_10_sets'
    IN v_ai_generator_def
  ) = 0
     OR position(
       'v_daily_10_ids'
       IN v_ai_generator_def
     ) = 0 THEN
    RAISE EXCEPTION
      'AI Coach does not exclude the persisted Daily 10 set.';
  END IF;

  IF position(
    '10 benzersiz'
    IN v_ai_generator_def
  ) = 0 THEN
    RAISE EXCEPTION
      'AI Coach exact-ten uniqueness fail-closed guard is missing.';
  END IF;

  SELECT COUNT(*)
  INTO v_count
  FROM pg_indexes
  WHERE schemaname = 'public'
    AND tablename = 'test_sessions'
    AND indexname = 'uq_daily_10_per_user_day';

  IF v_count <> 1 THEN
    RAISE EXCEPTION
      'uq_daily_10_per_user_day index is missing.';
  END IF;

  SELECT COUNT(*)
  INTO v_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = 'daily_10_sets'
    AND c.contype = 'p'
    AND pg_get_constraintdef(c.oid)
        ILIKE '%PRIMARY KEY (user_id, day_date)%';

  IF v_count <> 1 THEN
    RAISE EXCEPTION
      'daily_10_sets user/day primary key is missing.';
  END IF;

  SELECT COUNT(*)
  INTO v_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = 'daily_free_access_scopes'
    AND c.contype = 'p'
    AND pg_get_constraintdef(c.oid)
        ILIKE '%PRIMARY KEY (user_id, access_date)%';

  IF v_count <> 1 THEN
    RAISE EXCEPTION
      'daily_free_access_scopes user/day primary key is missing.';
  END IF;

  RAISE NOTICE 'Static daily-free invariants: PASS';
END;
$verify_static$;


DO $verify_behavior$
DECLARE
  v_user_id UUID;
  v_exam_type TEXT;
  v_day DATE :=
    (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE;

  v_daily JSONB;
  v_daily_retry JSONB;
  v_ai JSONB;
  v_ai_retry JSONB;

  v_daily_ids UUID[];
  v_daily_retry_ids UUID[];
  v_ai_ids UUID[];
  v_ai_retry_ids UUID[];

  v_overlap INT;
  v_union_count INT;
  v_distinct_count INT;
BEGIN
  /*
   * Pick one real testable profile whose active exam contains at least
   * twenty eligible active questions. Every mutation below is rolled back.
   */
  SELECT
    p.id,
    UPPER(BTRIM(p.exam_type))
  INTO
    v_user_id,
    v_exam_type
  FROM public.profiles p
  WHERE UPPER(BTRIM(p.exam_type))
        IN ('DKAB', 'DHBT', 'MBSTS')
    AND (
      SELECT COUNT(DISTINCT q.id)
      FROM public.questions q
      WHERE q.is_active = TRUE
        AND EXISTS (
          SELECT 1
          FROM public.question_exam_eligibility qee
          WHERE qee.question_id = q.id
            AND UPPER(BTRIM(qee.exam_type)) =
                UPPER(BTRIM(p.exam_type))
        )
    ) >= 20
  ORDER BY p.id
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION
      'Behavior test requires at least one profile with 20 eligible active questions.';
  END IF;

  PERFORM set_config(
    'request.jwt.claim.sub',
    v_user_id::TEXT,
    TRUE
  );
  PERFORM set_config(
    'request.jwt.claim.role',
    'authenticated',
    TRUE
  );

  /*
   * ------------------------------------------------------------------
   * Scenario A: Daily 10 first -> AI Coach second
   * ------------------------------------------------------------------
   */
  DELETE FROM public.daily_plan_day_bindings
  WHERE user_id = v_user_id
    AND plan_date = v_day;

  DELETE FROM public.daily_plans
  WHERE user_id = v_user_id
    AND plan_date = v_day;

  DELETE FROM public.daily_10_sets
  WHERE user_id = v_user_id
    AND day_date = v_day;

  DELETE FROM public.daily_free_access_scopes
  WHERE user_id = v_user_id
    AND access_date = v_day;

  v_daily :=
    public.get_or_create_daily_10_set();

  v_ai :=
    public.get_or_create_global_daily_plan();

  SELECT COALESCE(
    array_agg(x::UUID),
    '{}'::UUID[]
  )
  INTO v_daily_ids
  FROM jsonb_array_elements_text(
    v_daily -> 'question_ids'
  ) AS j(x);

  SELECT COALESCE(
    array_agg(x::UUID),
    '{}'::UUID[]
  )
  INTO v_ai_ids
  FROM jsonb_array_elements_text(
    v_ai -> 'question_ids'
  ) AS j(x);

  IF cardinality(v_daily_ids) <> 10 THEN
    RAISE EXCEPTION
      'Daily10-first: Daily 10 cardinality is %, expected 10.',
      cardinality(v_daily_ids);
  END IF;

  IF cardinality(v_ai_ids) <> 10 THEN
    RAISE EXCEPTION
      'Daily10-first: AI Coach cardinality is %, expected 10.',
      cardinality(v_ai_ids);
  END IF;

  SELECT COUNT(DISTINCT x)
  INTO v_distinct_count
  FROM unnest(v_daily_ids) AS u(x);

  IF v_distinct_count <> 10 THEN
    RAISE EXCEPTION
      'Daily10-first: Daily 10 contains duplicate question IDs.';
  END IF;

  SELECT COUNT(DISTINCT x)
  INTO v_distinct_count
  FROM unnest(v_ai_ids) AS u(x);

  IF v_distinct_count <> 10 THEN
    RAISE EXCEPTION
      'Daily10-first: AI Coach contains duplicate question IDs.';
  END IF;

  SELECT COUNT(*)
  INTO v_overlap
  FROM unnest(v_daily_ids) AS d(question_id)
  JOIN unnest(v_ai_ids) AS a(question_id)
    USING (question_id);

  IF v_overlap <> 0 THEN
    RAISE EXCEPTION
      'Daily10-first: overlap is %, expected 0.',
      v_overlap;
  END IF;

  SELECT COUNT(DISTINCT x)
  INTO v_union_count
  FROM unnest(v_daily_ids || v_ai_ids) AS u(x);

  IF v_union_count <> 20 THEN
    RAISE EXCEPTION
      'Daily10-first: union cardinality is %, expected 20.',
      v_union_count;
  END IF;

  /*
   * Retry / refresh / another device must return the same persisted sets.
   */
  v_daily_retry :=
    public.get_or_create_daily_10_set();

  v_ai_retry :=
    public.get_or_create_global_daily_plan();

  SELECT COALESCE(
    array_agg(x::UUID),
    '{}'::UUID[]
  )
  INTO v_daily_retry_ids
  FROM jsonb_array_elements_text(
    v_daily_retry -> 'question_ids'
  ) AS j(x);

  SELECT COALESCE(
    array_agg(x::UUID),
    '{}'::UUID[]
  )
  INTO v_ai_retry_ids
  FROM jsonb_array_elements_text(
    v_ai_retry -> 'question_ids'
  ) AS j(x);

  IF v_daily_retry_ids IS DISTINCT FROM v_daily_ids THEN
    RAISE EXCEPTION
      'Daily 10 retry produced a different set.';
  END IF;

  IF v_ai_retry_ids IS DISTINCT FROM v_ai_ids THEN
    RAISE EXCEPTION
      'AI Coach retry produced a different set.';
  END IF;

  RAISE NOTICE
    'Daily10-first + retry/refresh/device persistence: PASS';

  /*
   * ------------------------------------------------------------------
   * Scenario B: AI Coach first -> Daily 10 second
   * ------------------------------------------------------------------
   */
  DELETE FROM public.daily_plan_day_bindings
  WHERE user_id = v_user_id
    AND plan_date = v_day;

  DELETE FROM public.daily_plans
  WHERE user_id = v_user_id
    AND plan_date = v_day;

  DELETE FROM public.daily_10_sets
  WHERE user_id = v_user_id
    AND day_date = v_day;

  DELETE FROM public.daily_free_access_scopes
  WHERE user_id = v_user_id
    AND access_date = v_day;

  v_ai :=
    public.get_or_create_global_daily_plan();

  v_daily :=
    public.get_or_create_daily_10_set();

  SELECT COALESCE(
    array_agg(x::UUID),
    '{}'::UUID[]
  )
  INTO v_ai_ids
  FROM jsonb_array_elements_text(
    v_ai -> 'question_ids'
  ) AS j(x);

  SELECT COALESCE(
    array_agg(x::UUID),
    '{}'::UUID[]
  )
  INTO v_daily_ids
  FROM jsonb_array_elements_text(
    v_daily -> 'question_ids'
  ) AS j(x);

  IF cardinality(v_ai_ids) <> 10
     OR cardinality(v_daily_ids) <> 10 THEN
    RAISE EXCEPTION
      'AI-first: both free sets must contain exactly 10 questions.';
  END IF;

  SELECT COUNT(DISTINCT x)
  INTO v_distinct_count
  FROM unnest(v_ai_ids) AS u(x);

  IF v_distinct_count <> 10 THEN
    RAISE EXCEPTION
      'AI-first: AI Coach contains duplicate question IDs.';
  END IF;

  SELECT COUNT(DISTINCT x)
  INTO v_distinct_count
  FROM unnest(v_daily_ids) AS u(x);

  IF v_distinct_count <> 10 THEN
    RAISE EXCEPTION
      'AI-first: Daily 10 contains duplicate question IDs.';
  END IF;

  SELECT COUNT(*)
  INTO v_overlap
  FROM unnest(v_daily_ids) AS d(question_id)
  JOIN unnest(v_ai_ids) AS a(question_id)
    USING (question_id);

  IF v_overlap <> 0 THEN
    RAISE EXCEPTION
      'AI-first: overlap is %, expected 0.',
      v_overlap;
  END IF;

  SELECT COUNT(DISTINCT x)
  INTO v_union_count
  FROM unnest(v_daily_ids || v_ai_ids) AS u(x);

  IF v_union_count <> 20 THEN
    RAISE EXCEPTION
      'AI-first: union cardinality is %, expected 20.',
      v_union_count;
  END IF;

  RAISE NOTICE 'AI-first disjointness: PASS';

  /*
   * Structural concurrency assertion:
   * both public creation RPCs call the same resolver, whose
   * pg_advisory_xact_lock is held until the outer transaction ends.
   *
   * A true two-connection race test still requires two independent
   * PostgreSQL sessions; this single-session SQL file cannot manufacture
   * real concurrent commits.
   */
  RAISE NOTICE
    'Concurrency structure verified statically; run the two-session race test in integration CI.';

  /*
   * Tomorrow rollover is driven exclusively by Europe/Istanbul CURRENT_DATE.
   * A deterministic next-day functional test requires a controllable database
   * clock/test harness; the static checks above ensure the authority remains
   * server-side and Istanbul-scoped.
   */
  RAISE NOTICE
    'Tomorrow rollover requires a controllable-clock integration test.';

  /*
   * All temporary deletes/inserts/updates from both scenarios are reverted
   * by the ROLLBACK below, preserving existing answers, plans and sessions.
   */
END;
$verify_behavior$;

ROLLBACK;
