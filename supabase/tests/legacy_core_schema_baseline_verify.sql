-- Verifies that the reconstructed pre-0100 core schema exists after a fresh
-- repository migration replay. Read-only / assertion-only.
DO $$
DECLARE
  v_missing TEXT[];
BEGIN
  SELECT array_agg(name ORDER BY name)
  INTO v_missing
  FROM unnest(ARRAY[
    'profiles','subjects','questions','exam_attempts','question_exam_eligibility',
    'credit_packages','credit_transactions','purchases','premium_plans',
    'premium_subscriptions','exam_blueprints','blueprint_sections','blueprint_topics',
    'topic_subject_mappings','exam_templates','test_categories','exam_tests',
    'exam_test_questions','test_sessions','test_session_questions',
    'test_session_question_snapshots','question_attempts','user_performance'
  ]) AS name
  WHERE to_regclass('public.' || name) IS NULL;

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'legacy baseline tables missing: %', v_missing;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='profiles' AND column_name='exam_type'
  ) THEN
    RAISE EXCEPTION 'profiles.exam_type missing after migration replay';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='user_performance' AND column_name='test_session_id'
  ) THEN
    RAISE EXCEPTION 'user_performance.test_session_id missing from legacy baseline';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='user_performance' AND column_name='exam_type'
  ) THEN
    RAISE EXCEPTION 'user_performance.exam_type missing from legacy baseline';
  END IF;

  IF to_regprocedure('public.complete_credit_purchase(uuid,text,text,numeric)') IS NULL THEN
    RAISE EXCEPTION 'legacy complete_credit_purchase prerequisite missing';
  END IF;

  IF to_regprocedure('public.complete_premium_purchase(uuid,text,text,numeric)') IS NULL THEN
    RAISE EXCEPTION 'legacy complete_premium_purchase prerequisite missing';
  END IF;

  IF to_regprocedure('public.spend_user_credits(uuid,integer,text)') IS NULL THEN
    RAISE EXCEPTION 'legacy spend_user_credits prerequisite missing';
  END IF;

  IF to_regprocedure('public.complete_daily_10_streak(uuid)') IS NULL THEN
    RAISE EXCEPTION 'legacy complete_daily_10_streak prerequisite missing';
  END IF;

  IF has_function_privilege('service_role', 'public.complete_credit_purchase(uuid,text,text,numeric)', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.complete_premium_purchase(uuid,text,text,numeric)', 'EXECUTE') THEN
    RAISE EXCEPTION 'commerce pass2 must revoke service_role from legacy completion RPCs';
  END IF;

  IF to_regclass('public.error_notebook') IS NULL THEN
    RAISE EXCEPTION 'tracked migration 0102 did not create error_notebook';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.conrelid = 'public.error_notebook'::regclass
      AND c.contype = 'u'
      AND (
        SELECT array_agg(a.attname ORDER BY u.ord)
        FROM unnest(c.conkey) WITH ORDINALITY u(attnum, ord)
        JOIN pg_attribute a
          ON a.attrelid = c.conrelid AND a.attnum = u.attnum
      ) = ARRAY['user_id','exam_type','question_id']::name[]
  ) THEN
    RAISE EXCEPTION 'final canonical error_notebook triple unique missing';
  END IF;
END;
$$;

SELECT 'legacy_core_schema_baseline_verify: PASS' AS result;
