-- TEOSFER runtime-completeness verification.
-- Intended for a fresh local database after all migrations have replayed.

DO $verify$
DECLARE
  missing text;
  policy_total integer;
BEGIN
  -- Relations referenced by the app or required by legacy runtime RPCs.
  SELECT string_agg(name, ', ' ORDER BY name) INTO missing
  FROM unnest(ARRAY[
    'admin_credit_adjustments','catalog_test_unlocks','daily_quotes','duel_answers','duel_question_snapshots',
    'duel_questions','duel_reward_results','duel_system_answers','duels','exam_template_questions','question_reports',
    'rewarded_ad_sessions','subject_notes','unlocked_tests'
  ]) AS x(name)
  WHERE to_regclass('public.' || name) IS NULL;
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Missing legacy runtime relation(s): %', missing; END IF;

  IF to_regclass('public.current_catalog_test_unlocks') IS NULL THEN
    RAISE EXCEPTION 'Missing current_catalog_test_unlocks view';
  END IF;

  -- Every live source RPC must exist after fresh replay.
  SELECT string_agg(name, ', ' ORDER BY name) INTO missing
  FROM unnest(ARRAY[
    'activate_matched_duel','admin_bulk_import_questions','admin_save_question','advance_duel_timeouts',
    'apply_revenuecat_credit_event','apply_revenuecat_subscription_event_v3','cancel_waiting_duel',
    'complete_duel_rewarded_ad','complete_test_session','create_duel','current_catalog_access_cycle',
    'daily_10_verify_answer','find_duel_match','finish_duel_reward_authoritative','forfeit_duel',
    'generate_branch_tests','generate_exam_test_session','generate_exam_tests','get_duel_leaderboard',
    'get_duel_questions','get_duel_scores','get_duel_state_authoritative','get_duel_timing',
    'get_global_daily_plan_free_questions','get_or_create_daily_10_set','get_or_create_global_daily_plan',
    'get_test_session_content','grant_due_premium_credits','refresh_user_premium','save_question_answer',
    'settle_iyzico_commerce_order','start_duel_rewarded_ad','start_duel_rewarded_ad_v2','grant_duel_rewarded_ad_verified','submit_duel_answer','submit_practice_answer','touch_duel_presence'
  ]) AS x(name)
  WHERE NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname=x.name
  );
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Missing live RPC(s): %', missing; END IF;

  -- Dependency closure needed by the legacy RPCs.
  SELECT string_agg(name, ', ' ORDER BY name) INTO missing
  FROM unnest(ARRAY[
    'normalize_question_text','handle_new_user','questions_set_normalized_text',
    'capture_test_session_question_snapshot','set_test_session_updated_at','set_exam_tests_updated_at',
    'prepare_duel_timestamps','capture_duel_question_snapshot','guard_duel_question_immutability',
    'prepare_authoritative_duel_question_set','advance_authoritative_duel_locked','start_system_duel_if_unmatched'
  ]) AS x(name)
  WHERE NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname=x.name
  );
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Missing runtime helper(s): %', missing; END IF;

  -- Legacy triggers which existed in production before the migration history began.
  SELECT string_agg(name, ', ' ORDER BY name) INTO missing
  FROM unnest(ARRAY[
    'on_auth_user_created','trg_questions_set_normalized_text','trg_capture_test_session_question_snapshot',
    'trg_test_session_updated_at','trg_exam_tests_updated_at','trg_capture_duel_question_snapshot',
    'trg_guard_duel_questions_immutable','trg_prepare_duel_timestamps'
  ]) AS x(name)
  WHERE NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgname=x.name AND NOT t.tgisinternal);
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Missing runtime trigger(s): %', missing; END IF;

  -- All runtime tables that relied on legacy policies must still be protected by RLS.
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO missing
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public'
    AND c.relname = ANY(ARRAY[
      'profiles','subjects','questions','exam_attempts','question_exam_eligibility','credit_packages',
      'credit_transactions','purchases','premium_plans','premium_subscriptions','exam_blueprints','blueprint_sections',
      'exam_templates','test_categories','exam_tests','exam_test_questions','test_sessions','test_session_questions',
      'question_attempts','catalog_test_unlocks','duels','duel_questions','duel_answers','rewarded_ad_sessions',
      'subject_notes','unlocked_tests','question_reports','exam_template_questions'
    ])
    AND NOT c.relrowsecurity;
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'RLS disabled on runtime table(s): %', missing; END IF;

  SELECT count(*) INTO policy_total FROM pg_policies WHERE schemaname='public';
  IF policy_total < 51 THEN
    RAISE EXCEPTION 'Runtime policy set incomplete: expected at least 51 public policies, got %', policy_total;
  END IF;

  -- Representative security-sensitive policy checks.
  SELECT string_agg(req.policyname, ', ' ORDER BY req.policyname) INTO missing
  FROM (VALUES
    ('profiles','Kullanıcılar sadece zararsız alanları güncelleyebilir'),
    ('questions','Admins can view questions'),
    ('question_exam_eligibility','Adminler soru sınav uygunluğu ekleyebilir'),
    ('catalog_test_unlocks','users_read_own_catalog_test_unlocks'),
    ('duels','Users can read their own duels'),
    ('duel_questions','Players can read duel questions'),
    ('test_sessions','Users can view own test sessions'),
    ('question_reports','Kullanıcılar soru hatası bildirebilir')
  ) AS req(tablename,policyname)
  WHERE NOT EXISTS (
    SELECT 1 FROM pg_policies p
    WHERE p.schemaname='public' AND p.tablename=req.tablename AND p.policyname=req.policyname
  );
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Missing required policy/policies: %', missing; END IF;

  -- Hardening D: duplicate permissive policies must stay removed and auth.uid()
  -- must be init-plan wrapped through SELECT in all surviving public policies.
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND (tablename, policyname) IN (
      ('credit_transactions','Kullanıcılar kendi kredi hareketlerini görebilir'),
      ('profiles','Kullanıcılar kendi profilini görebilir'),
      ('profiles','Users can update own profile'),
      ('test_sessions','Users can view own sessions'),
      ('unlocked_tests','Kullanıcılar kendi açtığı testleri görebilir')
    )
  ) THEN
    RAISE EXCEPTION 'Hardening D duplicate policy unexpectedly present';
  END IF;

  -- pg_policies still contains the text auth.uid() after a correct init-plan
  -- rewrite because PostgreSQL pretty-prints `(select auth.uid())` as e.g.
  -- `(SELECT auth.uid() AS uid)`. Strip scalar SELECT-wrapped occurrences first;
  -- only a remaining auth.uid() is an actual unwrapped call.
  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname='public'
      AND (
        replace(
          regexp_replace(lower(coalesce(qual,'')), '[[:space:]]+', '', 'g'),
          'selectauth.uid()',
          ''
        ) LIKE '%auth.uid()%'
        OR replace(
          regexp_replace(lower(coalesce(with_check,'')), '[[:space:]]+', '', 'g'),
          'selectauth.uid()',
          ''
        ) LIKE '%auth.uid()%'
      )
  ) THEN
    RAISE EXCEPTION 'Hardening D found unwrapped auth.uid() in public policy';
  END IF;
END
$verify$;


DO $perf_indexes$
DECLARE
  v_indexdef text;
BEGIN
  IF to_regclass('public.idx_error_notebook_question_id') IS NULL THEN
    RAISE EXCEPTION 'missing idx_error_notebook_question_id';
  END IF;
  IF to_regclass('public.idx_user_performance_question_id') IS NULL THEN
    RAISE EXCEPTION 'missing idx_user_performance_question_id';
  END IF;

  -- DB Performance Hardening E: keep the three workload-justified indexes present
  -- with the intended leading columns/order so they also cover the FK lookup path.
  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_blueprint_topics_blueprint_id';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.blueprint_topicsusingbtree(blueprint_id)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_blueprint_topics_blueprint_id';
  END IF;

  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_premium_subscriptions_user_ends_at';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.premium_subscriptionsusingbtree(user_id,ends_atdesc)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_premium_subscriptions_user_ends_at';
  END IF;

  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_question_reports_user_question_status';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.question_reportsusingbtree(user_id,question_id,status)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_question_reports_user_question_status';
  END IF;


  -- DB Performance Hardening F: keep the seven production-approved indexes
  -- present with the intended leading columns/order. These cover high-growth
  -- question/duel/commerce FK paths and the purchases lookup path.
  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_question_attempts_question_id';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.question_attemptsusingbtree(question_id)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_question_attempts_question_id';
  END IF;

  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_duel_question_snapshots_question_id';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.duel_question_snapshotsusingbtree(question_id)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_duel_question_snapshots_question_id';
  END IF;

  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_duel_system_answers_question_id';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.duel_system_answersusingbtree(question_id)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_duel_system_answers_question_id';
  END IF;

  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_duel_reward_results_user_id';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.duel_reward_resultsusingbtree(user_id)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_duel_reward_results_user_id';
  END IF;

  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_duels_winner_id';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.duelsusingbtree(winner_id)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_duels_winner_id';
  END IF;

  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_commerce_provider_events_user_id';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.commerce_provider_eventsusingbtree(user_id)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_commerce_provider_events_user_id';
  END IF;

  SELECT indexdef INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND indexname='idx_purchases_user_status_created_at';
  IF v_indexdef IS NULL
     OR regexp_replace(lower(v_indexdef), '[[:space:]]+', '', 'g')
        NOT LIKE '%onpublic.purchasesusingbtree(user_id,status,created_atdesc)%' THEN
    RAISE EXCEPTION 'missing or malformed idx_purchases_user_status_created_at';
  END IF;
END
$perf_indexes$;

DO $acl$
DECLARE
  v_activate_def text;
  v_prepare_def text;
BEGIN
  -- RevenueCat webhook mutation must never be callable by normal clients.
  IF has_function_privilege('authenticated',
      'public.apply_revenuecat_subscription_event_v3(text,uuid,text,text,text,text,text,text,timestamptz,timestamptz,timestamptz,timestamptz,timestamptz)',
      'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated unexpectedly has RevenueCat v3 EXECUTE';
  END IF;
  IF NOT has_function_privilege('service_role',
      'public.apply_revenuecat_subscription_event_v3(text,uuid,text,text,text,text,text,text,timestamptz,timestamptz,timestamptz,timestamptz,timestamptz)',
      'EXECUTE') THEN
    RAISE EXCEPTION 'service_role missing RevenueCat v3 EXECUTE';
  END IF;

  IF NOT has_function_privilege('authenticated','public.create_duel(integer)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated missing create_duel EXECUTE';
  END IF;
  IF NOT has_function_privilege('authenticated','public.get_test_session_content(uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated missing get_test_session_content EXECUTE';
  END IF;

  -- Security Hardening A: these SECURITY DEFINER RPCs must not be anonymously callable.
  IF has_function_privilege('anon','public.activate_matched_duel(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has activate_matched_duel EXECUTE';
  END IF;
  IF has_function_privilege('anon','public.admin_bulk_import_questions(jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has admin_bulk_import_questions EXECUTE';
  END IF;
  IF has_function_privilege('anon','public.cancel_waiting_duel(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has cancel_waiting_duel EXECUTE';
  END IF;
  IF has_function_privilege('anon','public.complete_duel_rewarded_ad(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has complete_duel_rewarded_ad EXECUTE';
  END IF;
  IF to_regprocedure('public.create_admin_question(text,uuid,text,text,jsonb,character varying,text,text,text[])') IS NOT NULL
     AND has_function_privilege('anon','public.create_admin_question(text,uuid,text,text,jsonb,character varying,text,text,text[])','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has create_admin_question EXECUTE';
  END IF;
  IF has_function_privilege('anon','public.forfeit_duel(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has forfeit_duel EXECUTE';
  END IF;
  IF has_function_privilege('anon','public.get_duel_leaderboard(integer)','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has get_duel_leaderboard EXECUTE';
  END IF;
  IF has_function_privilege('anon','public.start_duel_rewarded_ad()','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has start_duel_rewarded_ad EXECUTE';
  END IF;


  -- Security Hardening G cutover: legacy rewarded-ad entrypoints must be fully
  -- inaccessible after the verified SSV path is live.
  IF has_function_privilege('authenticated','public.start_duel_rewarded_ad()','EXECUTE')
     OR has_function_privilege('service_role','public.start_duel_rewarded_ad()','EXECUTE')
     OR has_function_privilege('authenticated','public.complete_duel_rewarded_ad(uuid)','EXECUTE')
     OR has_function_privilege('service_role','public.complete_duel_rewarded_ad(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Legacy rewarded-ad RPC cutover ACL mismatch';
  END IF;

  -- Duel Ready-State Hardening P1: human duels require fresh readiness from
  -- both players and the active transition must not fabricate presence.
  SELECT lower(pg_get_functiondef(to_regprocedure('public.activate_matched_duel(uuid)'))) INTO v_activate_def;
  SELECT lower(pg_get_functiondef(to_regprocedure('public.prepare_duel_timestamps()'))) INTO v_prepare_def;

  IF v_activate_def NOT LIKE '%player_one_last_seen_at >= v_ready_cutoff%'
     OR v_activate_def NOT LIKE '%player_two_last_seen_at >= v_ready_cutoff%'
     OR v_activate_def NOT LIKE '%for update%' THEN
    RAISE EXCEPTION 'Duel ready-state hardening incomplete';
  END IF;

  IF v_prepare_def LIKE '%if new.player_one_last_seen_at is null then%'
     OR v_prepare_def LIKE '%if new.player_two_id is not null and new.player_two_last_seen_at is null then%' THEN
    RAISE EXCEPTION 'Duel active transition still fabricates presence';
  END IF;

  -- Security Hardening G foundation: SSV session creation is authenticated,
  -- while verified reward grants are service-role only.
  IF to_regprocedure('public.start_duel_rewarded_ad_v2()') IS NULL THEN
    RAISE EXCEPTION 'start_duel_rewarded_ad_v2 missing';
  END IF;
  IF NOT has_function_privilege('authenticated','public.start_duel_rewarded_ad_v2()','EXECUTE')
     OR has_function_privilege('anon','public.start_duel_rewarded_ad_v2()','EXECUTE') THEN
    RAISE EXCEPTION 'start_duel_rewarded_ad_v2 ACL mismatch';
  END IF;

  IF to_regprocedure('public.grant_duel_rewarded_ad_verified(uuid,uuid,text,text,bigint,text,bigint,bigint)') IS NULL THEN
    RAISE EXCEPTION 'grant_duel_rewarded_ad_verified missing';
  END IF;
  IF has_function_privilege('authenticated','public.grant_duel_rewarded_ad_verified(uuid,uuid,text,text,bigint,text,bigint,bigint)','EXECUTE')
     OR has_function_privilege('anon','public.grant_duel_rewarded_ad_verified(uuid,uuid,text,text,bigint,text,bigint,bigint)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.grant_duel_rewarded_ad_verified(uuid,uuid,text,text,bigint,text,bigint,bigint)','EXECUTE') THEN
    RAISE EXCEPTION 'grant_duel_rewarded_ad_verified ACL mismatch';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema='public' AND table_name='rewarded_ad_sessions' AND column_name='ssv_token'
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname='public' AND tablename='rewarded_ad_sessions'
      AND indexname='rewarded_ad_sessions_provider_transaction_key'
  ) THEN
    RAISE EXCEPTION 'Rewarded ad SSV schema hardening incomplete';
  END IF;
  IF to_regprocedure('public.submit_exam_attempt(text,uuid[],jsonb,text)') IS NOT NULL
     AND has_function_privilege('anon','public.submit_exam_attempt(text,uuid[],jsonb,text)','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has submit_exam_attempt EXECUTE';
  END IF;

  -- Security Hardening B-P0: the legacy exam-attempt endpoint can expose answer keys
  -- through SECURITY DEFINER, so normal signed-in clients must not execute it.
  IF to_regprocedure('public.submit_exam_attempt(text,uuid[],jsonb,text)') IS NOT NULL THEN
    IF has_function_privilege('authenticated','public.submit_exam_attempt(text,uuid[],jsonb,text)','EXECUTE') THEN
      RAISE EXCEPTION 'authenticated unexpectedly has submit_exam_attempt EXECUTE';
    END IF;
    IF NOT has_function_privilege('service_role','public.submit_exam_attempt(text,uuid[],jsonb,text)','EXECUTE') THEN
      RAISE EXCEPTION 'service_role missing submit_exam_attempt EXECUTE';
    END IF;
  END IF;

  IF has_function_privilege('anon','public.check_blueprint_question_availability(uuid)','EXECUTE')
     OR has_function_privilege('authenticated','public.check_blueprint_question_availability(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'blueprint availability helper unexpectedly client-callable';
  END IF;
  IF NOT has_function_privilege('service_role','public.check_blueprint_question_availability(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'service_role missing blueprint availability helper EXECUTE';
  END IF;

  -- Security Hardening B-Legacy: unused legacy SECURITY DEFINER RPCs, when present,
  -- must not be executable by normal clients and must remain available to service_role.
  IF to_regprocedure('public.admin_delete_exam_test(uuid)') IS NOT NULL THEN
    IF has_function_privilege('anon','public.admin_delete_exam_test(uuid)','EXECUTE')
       OR has_function_privilege('authenticated','public.admin_delete_exam_test(uuid)','EXECUTE') THEN
      RAISE EXCEPTION 'legacy admin_delete_exam_test unexpectedly client-callable';
    END IF;
    IF NOT has_function_privilege('service_role','public.admin_delete_exam_test(uuid)','EXECUTE') THEN
      RAISE EXCEPTION 'service_role missing legacy admin_delete_exam_test EXECUTE';
    END IF;
  END IF;

  IF to_regprocedure('public.admin_set_exam_test_status(uuid,boolean)') IS NOT NULL THEN
    IF has_function_privilege('anon','public.admin_set_exam_test_status(uuid,boolean)','EXECUTE')
       OR has_function_privilege('authenticated','public.admin_set_exam_test_status(uuid,boolean)','EXECUTE') THEN
      RAISE EXCEPTION 'legacy admin_set_exam_test_status unexpectedly client-callable';
    END IF;
    IF NOT has_function_privilege('service_role','public.admin_set_exam_test_status(uuid,boolean)','EXECUTE') THEN
      RAISE EXCEPTION 'service_role missing legacy admin_set_exam_test_status EXECUTE';
    END IF;
  END IF;

  IF to_regprocedure('public.create_admin_question(text,uuid,text,text,jsonb,character varying,text,text,text[])') IS NOT NULL THEN
    IF has_function_privilege('anon','public.create_admin_question(text,uuid,text,text,jsonb,character varying,text,text,text[])','EXECUTE')
       OR has_function_privilege('authenticated','public.create_admin_question(text,uuid,text,text,jsonb,character varying,text,text,text[])','EXECUTE') THEN
      RAISE EXCEPTION 'legacy create_admin_question unexpectedly client-callable';
    END IF;
    IF NOT has_function_privilege('service_role','public.create_admin_question(text,uuid,text,text,jsonb,character varying,text,text,text[])','EXECUTE') THEN
      RAISE EXCEPTION 'service_role missing legacy create_admin_question EXECUTE';
    END IF;
  END IF;

  IF to_regprocedure('public.finish_duel_reward(uuid)') IS NOT NULL THEN
    IF has_function_privilege('anon','public.finish_duel_reward(uuid)','EXECUTE')
       OR has_function_privilege('authenticated','public.finish_duel_reward(uuid)','EXECUTE') THEN
      RAISE EXCEPTION 'legacy finish_duel_reward unexpectedly client-callable';
    END IF;
    IF NOT has_function_privilege('service_role','public.finish_duel_reward(uuid)','EXECUTE') THEN
      RAISE EXCEPTION 'service_role missing legacy finish_duel_reward EXECUTE';
    END IF;
  END IF;

  IF to_regprocedure('public.get_active_session_questions(uuid)') IS NOT NULL THEN
    IF has_function_privilege('anon','public.get_active_session_questions(uuid)','EXECUTE')
       OR has_function_privilege('authenticated','public.get_active_session_questions(uuid)','EXECUTE') THEN
      RAISE EXCEPTION 'legacy get_active_session_questions unexpectedly client-callable';
    END IF;
    IF NOT has_function_privilege('service_role','public.get_active_session_questions(uuid)','EXECUTE') THEN
      RAISE EXCEPTION 'service_role missing legacy get_active_session_questions EXECUTE';
    END IF;
  END IF;

  IF to_regprocedure('public.get_duel_state(uuid)') IS NOT NULL THEN
    IF has_function_privilege('anon','public.get_duel_state(uuid)','EXECUTE')
       OR has_function_privilege('authenticated','public.get_duel_state(uuid)','EXECUTE') THEN
      RAISE EXCEPTION 'legacy get_duel_state unexpectedly client-callable';
    END IF;
    IF NOT has_function_privilege('service_role','public.get_duel_state(uuid)','EXECUTE') THEN
      RAISE EXCEPTION 'service_role missing legacy get_duel_state EXECUTE';
    END IF;
  END IF;

  IF to_regprocedure('public.require_active_premium()') IS NOT NULL THEN
    IF has_function_privilege('anon','public.require_active_premium()','EXECUTE')
       OR has_function_privilege('authenticated','public.require_active_premium()','EXECUTE') THEN
      RAISE EXCEPTION 'legacy require_active_premium unexpectedly client-callable';
    END IF;
    IF NOT has_function_privilege('service_role','public.require_active_premium()','EXECUTE') THEN
      RAISE EXCEPTION 'service_role missing legacy require_active_premium EXECUTE';
    END IF;
  END IF;
END
$acl$;

DO $search_path$
DECLARE
  missing text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY p.oid::regprocedure::text)
  INTO missing
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.oid::regprocedure::text = ANY (ARRAY[
      'handle_new_user()',
      'normalize_question_text(text)',
      'questions_set_normalized_text()',
      'set_exam_tests_updated_at()',
      'add_user_credits(uuid,integer,text)',
      'add_user_credits(uuid,integer,text,text)'
    ])
    AND NOT ('search_path=public, pg_temp' = ANY(COALESCE(p.proconfig, ARRAY[]::text[])));

  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'Security Hardening A search_path missing on: %', missing;
  END IF;
END
$search_path$;

SELECT 'runtime_completeness_verify: PASS' AS result;
