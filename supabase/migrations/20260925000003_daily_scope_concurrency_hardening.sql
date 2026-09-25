BEGIN;

-- ============================================================================
-- TEOSFER — Daily Scope / Exam Preference Concurrency Hardening
--
-- Canonical lock order for the current Istanbul day:
--
--   1. public.profiles(user) FOR UPDATE
--   2. user/day ':daily-free-scope' pg_advisory_xact_lock
--   3. public.daily_plan_day_bindings FOR UPDATE
--   4. public.daily_plans FOR UPDATE
--   5. public.daily_plan_locked_questions FOR UPDATE, when relevant
--
-- The profile exam-preference trigger is a BEFORE UPDATE trigger. PostgreSQL
-- already owns the target profile row lock when that trigger runs, therefore
-- the trigger starts at step 2. All RPC entry points explicitly acquire step 1
-- before the shared advisory lock.
-- ============================================================================

-- ============================================================================
-- 1. Internal canonical lock helper
-- ============================================================================

CREATE OR REPLACE FUNCTION public.acquire_daily_scope_authority_lock(
  p_user_id UUID,
  p_access_date DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_locked_user_id UUID;
BEGIN
  IF p_user_id IS NULL OR p_access_date IS NULL THEN
    RAISE EXCEPTION 'Gunluk kapsam kilidi icin kullanici ve tarih zorunludur.'
      USING ERRCODE = '23502';
  END IF;

  -- Step 1: profile row authority.
  SELECT p.id
  INTO v_locked_user_id
  FROM public.profiles p
  WHERE p.id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kullanici profili bulunamadi.'
      USING ERRCODE = 'P0002';
  END IF;

  -- Step 2: same user + same Istanbul day serialization.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      p_user_id::TEXT
      || ':'
      || p_access_date::TEXT
      || ':daily-free-scope',
      0
    )
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.acquire_daily_scope_authority_lock(UUID, DATE)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.acquire_daily_scope_authority_lock(UUID, DATE)
TO postgres;


-- ============================================================================
-- 2. Daily scope resolver
--
-- get_or_create_global_daily_plan() calls this resolver before it reads or
-- mutates the canonical daily-plan state. Row locks and advisory xact locks are
-- transaction scoped, so the profile + advisory locks remain held throughout
-- the outer get_or_create_global_daily_plan() call.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.resolve_daily_free_scope_for_user(
  p_user_id UUID,
  p_access_date DATE
)
RETURNS CHARACTER VARYING
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_exam_type VARCHAR(20);
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
BEGIN
  IF p_user_id IS NULL OR p_access_date IS NULL THEN
    RAISE EXCEPTION 'Gunluk ucretsiz erisim icin kullanici ve tarih zorunludur.';
  END IF;

  -- Canonical order: profiles -> daily advisory lock.
  PERFORM public.acquire_daily_scope_authority_lock(
    p_user_id,
    p_access_date
  );

  SELECT UPPER(BTRIM(s.exam_type))
  INTO v_exam_type
  FROM public.daily_free_access_scopes s
  WHERE s.user_id = p_user_id
    AND s.access_date = p_access_date;

  IF v_exam_type IS NOT NULL THEN
    RETURN v_exam_type;
  END IF;

  -- Preserve any already-persisted Daily 10 set created before this migration.
  SELECT UPPER(BTRIM(d10.exam_type))
  INTO v_exam_type
  FROM public.daily_10_sets d10
  WHERE d10.user_id = p_user_id
    AND d10.day_date = p_access_date;

  -- Preserve a same-day Daily 10 answer created by older code even if no set row
  -- was persisted yet.
  IF v_exam_type IS NULL THEN
    v_start := p_access_date::TIMESTAMP AT TIME ZONE 'Europe/Istanbul';
    v_end := (p_access_date + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul';

    SELECT UPPER(BTRIM(up.exam_type))
    INTO v_exam_type
    FROM public.user_performance up
    WHERE up.user_id = p_user_id
      AND up.source_type = 'daily_10'
      AND up.exam_type IS NOT NULL
      AND up.created_at >= v_start
      AND up.created_at < v_end
      AND UPPER(BTRIM(up.exam_type)) IN ('DKAB', 'DHBT', 'MBSTS')
    ORDER BY up.created_at ASC, up.id ASC
    LIMIT 1;
  END IF;

  -- Preserve an already-authoritative AI Coach binding.
  IF v_exam_type IS NULL THEN
    SELECT UPPER(BTRIM(dp.exam_type))
    INTO v_exam_type
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp
      ON dp.id = b.plan_id
    WHERE b.user_id = p_user_id
      AND b.plan_date = p_access_date
    LIMIT 1;
  END IF;

  -- Compatibility for a plan created earlier the same day by older code.
  IF v_exam_type IS NULL THEN
    SELECT UPPER(BTRIM(dp.exam_type))
    INTO v_exam_type
    FROM public.daily_plans dp
    WHERE dp.user_id = p_user_id
      AND dp.plan_date = p_access_date
      AND UPPER(BTRIM(dp.exam_type)) IN ('DKAB', 'DHBT', 'MBSTS')
    ORDER BY dp.created_at ASC, dp.id ASC
    LIMIT 1;
  END IF;

  -- The profile row is already locked by acquire_daily_scope_authority_lock().
  IF v_exam_type IS NULL THEN
    SELECT UPPER(BTRIM(p.exam_type))
    INTO v_exam_type
    FROM public.profiles p
    WHERE p.id = p_user_id;
  END IF;

  IF v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Gecerli profil sinav secimi bulunamadi.';
  END IF;

  INSERT INTO public.daily_free_access_scopes (
    user_id,
    access_date,
    exam_type
  )
  VALUES (
    p_user_id,
    p_access_date,
    v_exam_type
  )
  ON CONFLICT (user_id, access_date) DO NOTHING;

  SELECT UPPER(BTRIM(s.exam_type))
  INTO v_exam_type
  FROM public.daily_free_access_scopes s
  WHERE s.user_id = p_user_id
    AND s.access_date = p_access_date;

  IF v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Gunluk ucretsiz sinav kapsami olusturulamadi.';
  END IF;

  RETURN v_exam_type;
END;
$function$;

REVOKE ALL
ON FUNCTION public.resolve_daily_free_scope_for_user(UUID, DATE)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.resolve_daily_free_scope_for_user(UUID, DATE)
TO postgres, service_role;


-- ============================================================================
-- 3. Profile exam-preference synchronization
--
-- The outer UPDATE already owns the profile row lock before this BEFORE UPDATE
-- trigger is entered. The trigger therefore acquires the shared user/day lock,
-- then explicitly locks binding -> plan -> premium tail before deciding whether
-- today's entitlement can be invalidated.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_profile_exam_change_with_daily_scope()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_old_exam VARCHAR(20);
  v_new_exam VARCHAR(20);

  v_day DATE;
  v_day_start TIMESTAMPTZ;
  v_day_end TIMESTAMPTZ;

  v_bound_plan_id UUID;
  v_scope_exam VARCHAR(20);
  v_bound_plan_exam VARCHAR(20);

  v_has_daily_answer BOOLEAN := FALSE;
  v_recheck_has_progress BOOLEAN := FALSE;
BEGIN
  v_old_exam := UPPER(BTRIM(COALESCE(OLD.exam_type, '')));
  v_new_exam := UPPER(BTRIM(COALESCE(NEW.exam_type, '')));

  IF v_new_exam NOT IN (
    'DKAB',
    'DHBT',
    'MBSTS'
  ) THEN
    RAISE EXCEPTION
      'Gecerli bir sinav tercihi secilmelidir.'
      USING ERRCODE = '23514';
  END IF;

  IF v_old_exam = v_new_exam THEN
    RETURN NEW;
  END IF;

  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );

  v_day := CURRENT_DATE;

  v_day_start :=
    v_day::TIMESTAMP
    AT TIME ZONE 'Europe/Istanbul';

  v_day_end :=
    (v_day + 1)::TIMESTAMP
    AT TIME ZONE 'Europe/Istanbul';

  -- Step 1 (profiles) is already held by the UPDATE that fired this trigger.
  -- Step 2: shared user/day serialization lock.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      NEW.id::TEXT
      || ':'
      || v_day::TEXT
      || ':daily-free-scope',
      0
    )
  );

  -- Step 3: lock the canonical day binding, if one exists.
  SELECT b.plan_id
  INTO v_bound_plan_id
  FROM public.daily_plan_day_bindings b
  WHERE b.user_id = NEW.id
    AND b.plan_date = v_day
  LIMIT 1
  FOR UPDATE;

  -- Step 4: lock every same-day daily plan that could be invalidated.
  -- This also protects compatibility rows that pre-date canonical binding.
  PERFORM dp.id
  FROM public.daily_plans dp
  WHERE dp.user_id = NEW.id
    AND dp.plan_date = v_day
  ORDER BY dp.id
  FOR UPDATE;

  -- Step 5: lock any Premium continuation state attached to today's plans.
  PERFORM dlq.plan_id
  FROM public.daily_plan_locked_questions dlq
  JOIN public.daily_plans dp
    ON dp.id = dlq.plan_id
  WHERE dp.user_id = NEW.id
    AND dp.plan_date = v_day
  ORDER BY dlq.plan_id
  FOR UPDATE OF dlq;

  -- Lock the persisted scope row as part of the same critical section.
  SELECT UPPER(BTRIM(s.exam_type))
  INTO v_scope_exam
  FROM public.daily_free_access_scopes s
  WHERE s.user_id = NEW.id
    AND s.access_date = v_day
  FOR UPDATE;

  -- Canonical plan progress under row lock.
  IF v_bound_plan_id IS NOT NULL THEN
    SELECT
      UPPER(BTRIM(dp.exam_type)),
      cardinality(
        COALESCE(
          dp.completed_ids,
          '{}'::UUID[]
        )
      ) > 0
    INTO
      v_bound_plan_exam,
      v_has_daily_answer
    FROM public.daily_plans dp
    WHERE dp.id = v_bound_plan_id
      AND dp.user_id = NEW.id
      AND dp.plan_date = v_day;

    IF v_scope_exam IS NULL
       AND v_bound_plan_exam IN ('DKAB', 'DHBT', 'MBSTS') THEN
      v_scope_exam := v_bound_plan_exam;
    END IF;
  END IF;

  -- Premium continuation progress also counts as a started day.
  IF NOT v_has_daily_answer THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.daily_plan_locked_questions dlq
      JOIN public.daily_plans dp
        ON dp.id = dlq.plan_id
      WHERE dp.user_id = NEW.id
        AND dp.plan_date = v_day
        AND cardinality(
          COALESCE(
            dlq.completed_ids,
            '{}'::UUID[]
          )
        ) > 0
    )
    INTO v_has_daily_answer;
  END IF;

  -- Any committed same-day Daily 10 / daily-plan answer freezes today's
  -- entitlement. This is intentionally broader than the old legacy fallback:
  -- once value has been consumed, preference changes are future-facing only.
  IF NOT v_has_daily_answer THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.user_performance up
      WHERE up.user_id = NEW.id
        AND up.created_at >= v_day_start
        AND up.created_at < v_day_end
        AND up.source_type IN (
          'daily_10',
          'daily_plan'
        )
        AND UPPER(
          BTRIM(
            COALESCE(
              up.exam_type,
              ''
            )
          )
        ) IN (
          'DKAB',
          'DHBT',
          'MBSTS'
        )
    )
    INTO v_has_daily_answer;
  END IF;

  -- Started day: preference may change, but today's canonical entitlement stays.
  IF v_has_daily_answer THEN
    RETURN NEW;
  END IF;

  -- Final progress re-check while profile/advisory/plan/tail locks are still held.
  -- This is the deletion barrier requested by the hardening design.
  SELECT
    EXISTS (
      SELECT 1
      FROM public.daily_plans dp
      WHERE dp.user_id = NEW.id
        AND dp.plan_date = v_day
        AND cardinality(
          COALESCE(
            dp.completed_ids,
            '{}'::UUID[]
          )
        ) > 0
    )
    OR EXISTS (
      SELECT 1
      FROM public.daily_plan_locked_questions dlq
      JOIN public.daily_plans dp
        ON dp.id = dlq.plan_id
      WHERE dp.user_id = NEW.id
        AND dp.plan_date = v_day
        AND cardinality(
          COALESCE(
            dlq.completed_ids,
            '{}'::UUID[]
          )
        ) > 0
    )
    OR EXISTS (
      SELECT 1
      FROM public.user_performance up
      WHERE up.user_id = NEW.id
        AND up.created_at >= v_day_start
        AND up.created_at < v_day_end
        AND up.source_type IN (
          'daily_10',
          'daily_plan'
        )
        AND UPPER(
          BTRIM(
            COALESCE(
              up.exam_type,
              ''
            )
          )
        ) IN (
          'DKAB',
          'DHBT',
          'MBSTS'
        )
    )
  INTO v_recheck_has_progress;

  IF v_recheck_has_progress THEN
    RETURN NEW;
  END IF;

  -- Truly untouched day only: invalidate today's entitlement metadata so that
  -- the next open may regenerate from NEW.exam_type.
  DELETE FROM public.daily_plans dp
  WHERE dp.user_id = NEW.id
    AND dp.plan_date = v_day;

  DELETE FROM public.daily_free_access_scopes s
  WHERE s.user_id = NEW.id
    AND s.access_date = v_day;

  DELETE FROM public.daily_10_sets d10
  WHERE d10.user_id = NEW.id
    AND d10.day_date = v_day;

  RETURN NEW;
END;
$function$;

REVOKE ALL
ON FUNCTION public.sync_profile_exam_change_with_daily_scope()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.sync_profile_exam_change_with_daily_scope()
TO postgres, service_role;


-- ============================================================================
-- 4. Daily streak authority
--
-- Old order checked the plan and then locked profiles. New order is:
--   profiles -> advisory -> binding -> plan
-- ============================================================================

CREATE OR REPLACE FUNCTION public.complete_daily_10_streak(
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_authenticated_user UUID := auth.uid();
  v_today DATE;
  v_yesterday DATE;

  v_plan_id UUID;
  v_plan_status TEXT;
  v_question_count INTEGER;
  v_completed_count INTEGER;

  v_current_streak INTEGER;
  v_last_study_date DATE;
  v_new_streak INTEGER;
  v_reward INTEGER := 0;
  v_new_balance INTEGER;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanici kimligi zorunludur.'
      USING ERRCODE = '23502';
  END IF;

  IF v_authenticated_user IS NOT NULL
     AND v_authenticated_user IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Baska kullanici icin seri tamamlanamaz.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );

  v_today := CURRENT_DATE;
  v_yesterday := v_today - 1;

  -- Step 1 + 2: profile -> shared user/day advisory lock.
  PERFORM public.acquire_daily_scope_authority_lock(
    p_user_id,
    v_today
  );

  -- Step 3: canonical binding.
  SELECT b.plan_id
  INTO v_plan_id
  FROM public.daily_plan_day_bindings b
  WHERE b.user_id = p_user_id
    AND b.plan_date = v_today
  LIMIT 1
  FOR UPDATE;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Bugunun gunluk plani tamamlanmadi.'
      USING ERRCODE = '23514';
  END IF;

  -- Step 4: canonical plan progress.
  SELECT
    dp.status,
    cardinality(
      COALESCE(
        dp.question_ids,
        '{}'::UUID[]
      )
    ),
    cardinality(
      COALESCE(
        dp.completed_ids,
        '{}'::UUID[]
      )
    )
  INTO
    v_plan_status,
    v_question_count,
    v_completed_count
  FROM public.daily_plans dp
  WHERE dp.id = v_plan_id
    AND dp.user_id = p_user_id
    AND dp.plan_date = v_today
  FOR UPDATE;

  IF NOT FOUND
     OR v_plan_status <> 'completed'
     OR COALESCE(v_question_count, 0) <= 0
     OR COALESCE(v_completed_count, 0) < COALESCE(v_question_count, 0) THEN
    RAISE EXCEPTION 'Bugunun gunluk plani tamamlanmadi.'
      USING ERRCODE = '23514';
  END IF;

  -- The profile row is already locked by acquire_daily_scope_authority_lock().
  SELECT
    COALESCE(p.streak_days, 0),
    p.last_study_date,
    COALESCE(p.credits, 0)
  INTO
    v_current_streak,
    v_last_study_date,
    v_new_balance
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kullanici profili bulunamadi.';
  END IF;

  IF v_last_study_date = v_today THEN
    RETURN jsonb_build_object(
      'success', TRUE,
      'already_processed', TRUE,
      'streak_days', v_current_streak,
      'reward_credits', 0,
      'balance', v_new_balance
    );
  END IF;

  IF v_last_study_date = v_yesterday THEN
    v_new_streak := v_current_streak + 1;
  ELSE
    v_new_streak := 1;
  END IF;

  v_reward := CASE v_new_streak
    WHEN 3 THEN 2
    WHEN 7 THEN 5
    WHEN 14 THEN 8
    WHEN 30 THEN 15
    ELSE 0
  END;

  UPDATE public.profiles p
  SET
    streak_days = v_new_streak,
    last_study_date = v_today,
    credits = COALESCE(p.credits, 0) + v_reward,
    updated_at = NOW()
  WHERE p.id = p_user_id
  RETURNING p.credits
  INTO v_new_balance;

  IF v_reward > 0 THEN
    INSERT INTO public.credit_transactions (
      user_id,
      amount,
      balance_after,
      transaction_type,
      description
    )
    VALUES (
      p_user_id,
      v_reward,
      v_new_balance,
      'streak_reward',
      v_new_streak || ' gunluk seri odulu'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'already_processed', FALSE,
    'streak_days', v_new_streak,
    'reward_credits', v_reward,
    'balance', v_new_balance
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.complete_daily_10_streak(UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.complete_daily_10_streak(UUID)
TO postgres, service_role;


-- ============================================================================
-- 5. Shared practice answer authority
--
-- Daily-plan branch now acquires:
--   profiles -> advisory -> binding -> plan
-- before it performs duplicate/progress mutations.
--
-- Leitner-review branch remains functionally unchanged.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.submit_practice_answer(
  p_question_id UUID,
  p_selected_option CHARACTER VARYING,
  p_source_type CHARACTER VARYING,
  p_client_answer_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_selected_option VARCHAR(10) := UPPER(BTRIM(COALESCE(p_selected_option, '')));
  v_correct_answer VARCHAR(10);
  v_explanation TEXT;
  v_subject VARCHAR(64);
  v_options JSONB;
  v_selected_option_valid BOOLEAN := FALSE;
  v_correct_answer_valid BOOLEAN := FALSE;
  v_is_correct BOOLEAN;
  v_plan_id UUID;
  v_answer_exam_type VARCHAR(20);
  v_user_profile_exam VARCHAR(20);
  v_day DATE;
  v_tomorrow_start TIMESTAMPTZ;
  v_dup_qid UUID;
  v_dup_source VARCHAR;
  v_existing_correct BOOLEAN;
  v_notebook_row RECORD;
  v_streak JSONB := NULL;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Yetkisiz erisim.';
  END IF;

  IF p_source_type NOT IN ('daily_plan', 'leitner_review') THEN
    RAISE EXCEPTION 'Gecersiz source_type: %', p_source_type;
  END IF;

  IF p_client_answer_id IS NULL THEN
    RAISE EXCEPTION 'client_answer_id zorunludur.'
      USING ERRCODE = '23502';
  END IF;

  IF v_selected_option NOT IN ('A', 'B', 'C', 'D', 'E') THEN
    RAISE EXCEPTION 'Gecersiz cevap secenegi.'
      USING ERRCODE = '22000';
  END IF;

  PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
  v_day := CURRENT_DATE;
  v_tomorrow_start := ((v_day + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul');

  SELECT up.question_id, up.source_type, up.is_correct
  INTO v_dup_qid, v_dup_source, v_existing_correct
  FROM public.user_performance up
  WHERE up.user_id = v_user_id
    AND up.client_answer_id = p_client_answer_id
  LIMIT 1;

  IF FOUND THEN
    IF v_dup_qid IS DISTINCT FROM p_question_id
       OR v_dup_source IS DISTINCT FROM p_source_type THEN
      RAISE EXCEPTION 'client_answer_id already used for different question/source'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  IF p_source_type = 'daily_plan' THEN
    -- Step 1 + 2: profile -> same user/day advisory lock.
    PERFORM public.acquire_daily_scope_authority_lock(
      v_user_id,
      v_day
    );

    -- Step 3: canonical binding.
    SELECT b.plan_id
    INTO v_plan_id
    FROM public.daily_plan_day_bindings b
    WHERE b.user_id = v_user_id
      AND b.plan_date = v_day
    LIMIT 1
    FOR UPDATE;

    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'Bu soru bugunku ucretsiz AI Koc erisiminde degil.'
        USING ERRCODE = '42501';
    END IF;

    -- Step 4: canonical plan.
    SELECT UPPER(BTRIM(dp.exam_type))
    INTO v_answer_exam_type
    FROM public.daily_plans dp
    WHERE dp.id = v_plan_id
      AND dp.user_id = v_user_id
      AND dp.plan_date = v_day
      AND p_question_id = ANY(dp.question_ids)
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Bu soru bugunku ucretsiz AI Koc erisiminde degil.'
        USING ERRCODE = '42501';
    END IF;

    IF v_answer_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
      RAISE EXCEPTION 'Gecersiz plan sinav kapsami.'
        USING ERRCODE = '22000';
    END IF;

    SELECT up.question_id, up.source_type, up.is_correct
    INTO v_dup_qid, v_dup_source, v_existing_correct
    FROM public.user_performance up
    WHERE up.user_id = v_user_id
      AND up.client_answer_id = p_client_answer_id
    LIMIT 1;

    IF FOUND THEN
      IF v_dup_qid IS DISTINCT FROM p_question_id
         OR v_dup_source IS DISTINCT FROM p_source_type THEN
        RAISE EXCEPTION 'client_answer_id already used for different question/source'
          USING ERRCODE = '23505';
      END IF;

      SELECT UPPER(BTRIM(q.correct_answer)), q.explanation
      INTO v_correct_answer, v_explanation
      FROM public.questions q
      WHERE q.id = p_question_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Soru bulunamadi.';
      END IF;

      RETURN jsonb_build_object(
        'is_correct', v_existing_correct,
        'correct_answer', v_correct_answer,
        'explanation', v_explanation,
        'duplicate', TRUE,
        'streak', NULL
      );
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.daily_plans dp
      WHERE dp.id = v_plan_id
        AND p_question_id = ANY(COALESCE(dp.completed_ids, '{}'::UUID[]))
    ) THEN
      SELECT up.is_correct
      INTO v_existing_correct
      FROM public.user_performance up
      WHERE up.user_id = v_user_id
        AND up.question_id = p_question_id
        AND up.source_type = 'daily_plan'
        AND up.created_at >= (v_day::TIMESTAMP AT TIME ZONE 'Europe/Istanbul')
        AND up.created_at < v_tomorrow_start
      ORDER BY up.created_at ASC, up.id ASC
      LIMIT 1;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'AI Koc tamamlanmis soru durumu cevap kaydiyla tutarsiz.'
          USING ERRCODE = '55000';
      END IF;

      SELECT UPPER(BTRIM(q.correct_answer)), q.explanation
      INTO v_correct_answer, v_explanation
      FROM public.questions q
      WHERE q.id = p_question_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Soru bulunamadi.';
      END IF;

      RETURN jsonb_build_object(
        'is_correct', v_existing_correct,
        'correct_answer', v_correct_answer,
        'explanation', v_explanation,
        'duplicate', TRUE,
        'streak', NULL
      );
    END IF;

  ELSE
    SELECT UPPER(BTRIM(p.exam_type))
    INTO v_user_profile_exam
    FROM public.profiles p
    WHERE p.id = v_user_id;

    IF v_user_profile_exam IS NULL
       OR v_user_profile_exam NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
      RAISE EXCEPTION 'Valid profile exam scope required for leitner review'
        USING ERRCODE = '22000';
    END IF;

    v_answer_exam_type := v_user_profile_exam;

    PERFORM pg_advisory_xact_lock(
      hashtextextended(
        v_user_id::TEXT || ':' || v_user_profile_exam || ':' || p_question_id::TEXT,
        0
      )
    );

    SELECT id, stage, consecutive_correct, next_review_at, exam_type, is_resolved
    INTO v_notebook_row
    FROM public.error_notebook
    WHERE user_id = v_user_id
      AND UPPER(BTRIM(exam_type)) = v_user_profile_exam
      AND question_id = p_question_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Question not active in error notebook'
        USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.question_exam_eligibility qee
      WHERE qee.question_id = p_question_id
        AND UPPER(BTRIM(qee.exam_type)) = v_user_profile_exam
    ) THEN
      RAISE EXCEPTION 'Cross-exam scope contamination detected'
        USING ERRCODE = '22000';
    END IF;

    SELECT up.question_id, up.source_type, up.is_correct
    INTO v_dup_qid, v_dup_source, v_existing_correct
    FROM public.user_performance up
    WHERE up.user_id = v_user_id
      AND up.client_answer_id = p_client_answer_id
    LIMIT 1;

    IF FOUND THEN
      IF v_dup_qid IS DISTINCT FROM p_question_id
         OR v_dup_source IS DISTINCT FROM p_source_type THEN
        RAISE EXCEPTION 'client_answer_id already used for different question/source'
          USING ERRCODE = '23505';
      END IF;

      SELECT UPPER(BTRIM(q.correct_answer)), q.explanation
      INTO v_correct_answer, v_explanation
      FROM public.questions q
      WHERE q.id = p_question_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Soru bulunamadi.';
      END IF;

      RETURN jsonb_build_object(
        'is_correct', v_existing_correct,
        'correct_answer', v_correct_answer,
        'explanation', v_explanation,
        'duplicate', TRUE,
        'streak', NULL
      );
    END IF;

    IF COALESCE(v_notebook_row.is_resolved, FALSE) THEN
      RAISE EXCEPTION 'Question is already resolved in error notebook'
        USING ERRCODE = '55000';
    END IF;

    IF v_notebook_row.next_review_at IS NULL
       OR v_notebook_row.next_review_at >= v_tomorrow_start THEN
      RAISE EXCEPTION 'Question review is not due yet'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  SELECT
    UPPER(BTRIM(q.correct_answer)),
    q.explanation,
    q.subject,
    q.options
  INTO
    v_correct_answer,
    v_explanation,
    v_subject,
    v_options
  FROM public.questions q
  WHERE q.id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Soru bulunamadi.';
  END IF;

  IF jsonb_typeof(v_options) = 'object' THEN
    SELECT EXISTS (
      SELECT 1
      FROM jsonb_each(v_options) AS option_entry(option_key, option_value)
      WHERE UPPER(BTRIM(option_key)) = v_selected_option
        AND BTRIM(
          COALESCE(
            CASE
              WHEN jsonb_typeof(option_value) = 'string'
                THEN option_value #>> '{}'
              WHEN jsonb_typeof(option_value) = 'object'
                THEN option_value ->> 'text'
              ELSE NULL
            END,
            ''
          )
        ) <> ''
    ) INTO v_selected_option_valid;

    SELECT EXISTS (
      SELECT 1
      FROM jsonb_each(v_options) AS option_entry(option_key, option_value)
      WHERE UPPER(BTRIM(option_key)) = v_correct_answer
        AND BTRIM(
          COALESCE(
            CASE
              WHEN jsonb_typeof(option_value) = 'string'
                THEN option_value #>> '{}'
              WHEN jsonb_typeof(option_value) = 'object'
                THEN option_value ->> 'text'
              ELSE NULL
            END,
            ''
          )
        ) <> ''
    ) INTO v_correct_answer_valid;

  ELSIF jsonb_typeof(v_options) = 'array' THEN
    SELECT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_options) WITH ORDINALITY
        AS option_entry(option_value, option_position)
      WHERE (
        jsonb_typeof(option_value) = 'object'
        AND UPPER(BTRIM(COALESCE(option_value ->> 'key', ''))) = v_selected_option
        AND BTRIM(COALESCE(option_value ->> 'text', '')) <> ''
      ) OR (
        jsonb_typeof(option_value) = 'string'
        AND option_position BETWEEN 1 AND 5
        AND CHR(64 + option_position::INTEGER) = v_selected_option
        AND BTRIM(COALESCE(option_value #>> '{}', '')) <> ''
      )
    ) INTO v_selected_option_valid;

    SELECT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_options) WITH ORDINALITY
        AS option_entry(option_value, option_position)
      WHERE (
        jsonb_typeof(option_value) = 'object'
        AND UPPER(BTRIM(COALESCE(option_value ->> 'key', ''))) = v_correct_answer
        AND BTRIM(COALESCE(option_value ->> 'text', '')) <> ''
      ) OR (
        jsonb_typeof(option_value) = 'string'
        AND option_position BETWEEN 1 AND 5
        AND CHR(64 + option_position::INTEGER) = v_correct_answer
        AND BTRIM(COALESCE(option_value #>> '{}', '')) <> ''
      )
    ) INTO v_correct_answer_valid;
  END IF;

  IF NOT v_selected_option_valid THEN
    RAISE EXCEPTION 'Gecersiz cevap secenegi.'
      USING ERRCODE = '22000';
  END IF;

  IF v_correct_answer NOT IN ('A', 'B', 'C', 'D', 'E')
     OR NOT v_correct_answer_valid THEN
    RAISE EXCEPTION 'Sorunun dogru cevap verisi gecersiz.'
      USING ERRCODE = '22000';
  END IF;

  v_is_correct := (v_selected_option = v_correct_answer);

  INSERT INTO public.user_performance (
    user_id,
    question_id,
    is_correct,
    topic_name,
    source_type,
    client_answer_id,
    exam_type,
    created_at
  ) VALUES (
    v_user_id,
    p_question_id,
    v_is_correct,
    v_subject,
    p_source_type,
    p_client_answer_id,
    v_answer_exam_type,
    NOW()
  );

  IF p_source_type = 'daily_plan' THEN
    IF v_is_correct THEN
      PERFORM public.transition_error_notebook_internal(
        v_user_id,
        v_answer_exam_type,
        p_question_id,
        'DUE_REVIEW_CORRECT'
      );
    ELSE
      PERFORM public.transition_error_notebook_internal(
        v_user_id,
        v_answer_exam_type,
        p_question_id,
        'EXTERNAL_WRONG'
      );
    END IF;
  ELSE
    IF v_is_correct THEN
      PERFORM public.transition_error_notebook_internal(
        v_user_id,
        v_answer_exam_type,
        p_question_id,
        'LEITNER_CORRECT'
      );
    ELSE
      PERFORM public.transition_error_notebook_internal(
        v_user_id,
        v_answer_exam_type,
        p_question_id,
        'LEITNER_WRONG'
      );
    END IF;
  END IF;

  IF p_source_type = 'daily_plan' THEN
    UPDATE public.daily_plans
    SET
      completed_ids = array_append(
        COALESCE(completed_ids, '{}'::UUID[]),
        p_question_id
      ),
      status = CASE
        WHEN cardinality(
          array_append(
            COALESCE(completed_ids, '{}'::UUID[]),
            p_question_id
          )
        ) >= cardinality(COALESCE(question_ids, '{}'::UUID[]))
          THEN 'completed'
        ELSE 'in_progress'
      END
    WHERE id = v_plan_id
      AND p_question_id = ANY(question_ids)
      AND NOT (
        p_question_id = ANY(COALESCE(completed_ids, '{}'::UUID[]))
      );

    IF EXISTS (
      SELECT 1
      FROM public.daily_plans
      WHERE id = v_plan_id
        AND status = 'completed'
    ) THEN
      v_streak := public.complete_daily_10_streak(v_user_id);
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'is_correct', v_is_correct,
    'correct_answer', v_correct_answer,
    'explanation', v_explanation,
    'duplicate', FALSE,
    'streak', v_streak
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.submit_practice_answer(
  UUID,
  CHARACTER VARYING,
  CHARACTER VARYING,
  UUID
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.submit_practice_answer(
  UUID,
  CHARACTER VARYING,
  CHARACTER VARYING,
  UUID
)
TO postgres, authenticated, service_role;


-- ============================================================================
-- 6. Documentation only for transitive lock-order coverage
--
-- get_or_create_global_daily_plan():
--   calls resolve_daily_free_scope_for_user() before daily-plan mutation, so it
--   holds profile + user/day advisory locks for its entire outer transaction.
--
-- ensure_premium_daily_plan_tail():
--   calls get_or_create_global_daily_plan() before it locks daily_plans and
--   daily_plan_locked_questions, so Premium continuation follows:
--     profile -> advisory -> plan -> premium tail
--
-- submit_premium_daily_plan_answer():
--   calls ensure_premium_daily_plan_tail() before its own plan/tail FOR UPDATE
--   statements; the transaction-scoped locks therefore remain held throughout
--   the Premium answer write.
-- ============================================================================

COMMENT ON FUNCTION public.acquire_daily_scope_authority_lock(UUID, DATE) IS
  'Internal daily concurrency authority. Locks profiles(user) first, then the canonical user/day daily-free-scope advisory transaction lock.';

COMMENT ON FUNCTION public.resolve_daily_free_scope_for_user(UUID, DATE) IS
  'Resolves the immutable daily free exam scope after acquiring canonical profile -> user/day advisory locks. Outer plan-generation transactions retain these locks until commit.';

COMMENT ON FUNCTION public.sync_profile_exam_change_with_daily_scope() IS
  'Profile exam-change trigger. With the profile row already locked by UPDATE, serializes on the user/day advisory lock, locks daily plan state, and deletes only a truly untouched day after a final locked progress re-check.';

COMMENT ON FUNCTION public.complete_daily_10_streak(UUID) IS
  'Daily streak authority using canonical profile -> user/day advisory -> binding -> plan lock order.';

COMMENT ON FUNCTION public.submit_practice_answer(
  UUID,
  CHARACTER VARYING,
  CHARACTER VARYING,
  UUID
) IS
  'Shared practice answer authority. Daily-plan answers use canonical profile -> user/day advisory -> binding -> plan lock order while preserving answer validation and idempotency.';

COMMIT;