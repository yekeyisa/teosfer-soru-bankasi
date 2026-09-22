-- TEOSFER Phase 1 — Model C Leitner / Error Notebook authority hardening.
--
-- Goals:
--   * canonical notebook identity: (user_id, normalized exam_type, question_id)
--   * one canonical advisory-lock order for every notebook mutation
--   * server-authoritative Model C transitions
--   * calendar-day due semantics for Europe/Istanbul
--   * preserve existing Daily 10 / formal scoring / AI Coach contracts
--
-- This migration is intentionally non-destructive to user rows. It reconciles
-- UNIQUE constraints, creates/replaces functions, and tightens EXECUTE grants.

-- ---------------------------------------------------------------------------
-- 1. Reconcile error_notebook uniqueness by actual constrained columns.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_constraint RECORD;
  v_triple_exists BOOLEAN := FALSE;
BEGIN
  FOR v_constraint IN
    SELECT
      c.conname,
      array_agg(a.attname ORDER BY u.ord)::TEXT[] AS columns
    FROM pg_constraint c
    JOIN pg_class t
      ON t.oid = c.conrelid
    JOIN pg_namespace n
      ON n.oid = t.relnamespace
    JOIN LATERAL unnest(c.conkey) WITH ORDINALITY u(attnum, ord)
      ON TRUE
    JOIN pg_attribute a
      ON a.attrelid = t.oid
     AND a.attnum = u.attnum
    WHERE n.nspname = 'public'
      AND t.relname = 'error_notebook'
      AND c.contype = 'u'
    GROUP BY c.oid, c.conname
  LOOP
    IF v_constraint.columns = ARRAY['user_id', 'question_id']::TEXT[] THEN
      EXECUTE format(
        'ALTER TABLE public.error_notebook DROP CONSTRAINT %I',
        v_constraint.conname
      );
    ELSIF v_constraint.columns = ARRAY['user_id', 'exam_type', 'question_id']::TEXT[] THEN
      v_triple_exists := TRUE;
    END IF;
  END LOOP;

  IF NOT v_triple_exists THEN
    ALTER TABLE public.error_notebook
      ADD CONSTRAINT error_notebook_user_exam_question_key
      UNIQUE (user_id, exam_type, question_id);
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Single internal state-transition helper.
--
-- Canonical lock order:
--   1) advisory lock on user:normalized-exam:question
--   2) error_notebook row FOR UPDATE
--   3) eligibility / due / event validation
--   4) transition
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.transition_error_notebook_internal(
  p_user_id UUID,
  p_exam_type VARCHAR,
  p_question_id UUID,
  p_event_type VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_norm_exam VARCHAR(20) := UPPER(BTRIM(COALESCE(p_exam_type, '')));
  v_event VARCHAR(32) := UPPER(BTRIM(COALESCE(p_event_type, '')));
  v_notebook_row RECORD;
  v_now TIMESTAMPTZ := NOW();
  v_today DATE := (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE;
  v_tomorrow_start TIMESTAMPTZ;
  v_changed BOOLEAN := FALSE;
BEGIN
  IF p_user_id IS NULL OR p_question_id IS NULL THEN
    RAISE EXCEPTION 'Notebook transition requires user and question.'
      USING ERRCODE = '22023';
  END IF;

  IF v_norm_exam NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Invalid exam scope: %', p_exam_type
      USING ERRCODE = '22000';
  END IF;

  IF v_event NOT IN (
    'LEITNER_CORRECT',
    'LEITNER_WRONG',
    'DUE_REVIEW_CORRECT',
    'EXTERNAL_WRONG'
  ) THEN
    RAISE EXCEPTION 'Invalid notebook event: %', p_event_type
      USING ERRCODE = '22023';
  END IF;

  -- 1. Canonical advisory lock FIRST.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      p_user_id::TEXT || ':' || v_norm_exam || ':' || p_question_id::TEXT,
      0
    )
  );

  -- 2. Canonical row lock SECOND. Missing rows are allowed for selected events.
  SELECT id, stage, consecutive_correct, next_review_at, is_resolved
  INTO v_notebook_row
  FROM public.error_notebook
  WHERE user_id = p_user_id
    AND UPPER(BTRIM(exam_type)) = v_norm_exam
    AND question_id = p_question_id
  FOR UPDATE;

  -- 3. Defense-in-depth exam eligibility AFTER canonical locks.
  IF NOT EXISTS (
    SELECT 1
    FROM public.question_exam_eligibility qee
    WHERE qee.question_id = p_question_id
      AND UPPER(BTRIM(qee.exam_type)) = v_norm_exam
  ) THEN
    RAISE EXCEPTION 'Question % is not eligible for exam scope %',
      p_question_id,
      v_norm_exam
      USING ERRCODE = '22000';
  END IF;

  v_tomorrow_start :=
    ((v_today + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul');

  -- External wrong answers create, reset, or reopen unconditionally.
  IF v_event = 'EXTERNAL_WRONG' THEN
    IF v_notebook_row.id IS NULL THEN
      INSERT INTO public.error_notebook (
        user_id,
        exam_type,
        question_id,
        stage,
        next_review_at,
        is_resolved,
        consecutive_correct,
        updated_at
      ) VALUES (
        p_user_id,
        v_norm_exam,
        p_question_id,
        1,
        v_now + INTERVAL '1 day',
        FALSE,
        0,
        v_now
      );
    ELSE
      UPDATE public.error_notebook
      SET
        exam_type = v_norm_exam,
        stage = 1,
        next_review_at = v_now + INTERVAL '1 day',
        is_resolved = FALSE,
        consecutive_correct = 0,
        updated_at = v_now
      WHERE id = v_notebook_row.id;
    END IF;

    RETURN jsonb_build_object(
      'changed', TRUE,
      'event', v_event,
      'stage', 1,
      'is_resolved', FALSE
    );
  END IF;

  -- AI Coach correct is a deliberate no-op unless an active row is due today.
  IF v_event = 'DUE_REVIEW_CORRECT' THEN
    IF v_notebook_row.id IS NULL
       OR COALESCE(v_notebook_row.is_resolved, FALSE)
       OR v_notebook_row.next_review_at IS NULL
       OR v_notebook_row.next_review_at >= v_tomorrow_start THEN
      RETURN jsonb_build_object(
        'changed', FALSE,
        'event', v_event,
        'reason', 'not_active_or_not_due'
      );
    END IF;
  ELSE
    -- Explicit Leitner review is fail-closed.
    IF v_notebook_row.id IS NULL THEN
      RAISE EXCEPTION 'Question is not active in error notebook.'
        USING ERRCODE = '42501';
    END IF;

    IF COALESCE(v_notebook_row.is_resolved, FALSE) THEN
      RAISE EXCEPTION 'Question is already resolved in error notebook.'
        USING ERRCODE = '55000';
    END IF;

    IF v_notebook_row.next_review_at IS NULL
       OR v_notebook_row.next_review_at >= v_tomorrow_start THEN
      RAISE EXCEPTION 'Question review is not due yet.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF v_event = 'LEITNER_WRONG' THEN
    UPDATE public.error_notebook
    SET
      exam_type = v_norm_exam,
      stage = 1,
      next_review_at = v_now + INTERVAL '1 day',
      is_resolved = FALSE,
      consecutive_correct = 0,
      updated_at = v_now
    WHERE id = v_notebook_row.id;

    RETURN jsonb_build_object(
      'changed', TRUE,
      'event', v_event,
      'stage', 1,
      'is_resolved', FALSE
    );
  END IF;

  -- LEITNER_CORRECT and DUE_REVIEW_CORRECT share the same advancement.
  IF v_notebook_row.stage = 1 THEN
    UPDATE public.error_notebook
    SET
      exam_type = v_norm_exam,
      stage = 2,
      next_review_at = v_now + INTERVAL '3 days',
      is_resolved = FALSE,
      consecutive_correct = 1,
      updated_at = v_now
    WHERE id = v_notebook_row.id;
    v_changed := TRUE;
  ELSIF v_notebook_row.stage = 2 THEN
    UPDATE public.error_notebook
    SET
      exam_type = v_norm_exam,
      stage = 3,
      next_review_at = v_now + INTERVAL '7 days',
      is_resolved = FALSE,
      consecutive_correct = 2,
      updated_at = v_now
    WHERE id = v_notebook_row.id;
    v_changed := TRUE;
  ELSIF v_notebook_row.stage = 3 THEN
    -- Stage 3 resolution intentionally preserves next_review_at.
    UPDATE public.error_notebook
    SET
      exam_type = v_norm_exam,
      is_resolved = TRUE,
      consecutive_correct = 3,
      updated_at = v_now
    WHERE id = v_notebook_row.id;
    v_changed := TRUE;
  ELSE
    RAISE EXCEPTION 'Invalid error notebook stage: %', v_notebook_row.stage
      USING ERRCODE = '22000';
  END IF;

  RETURN jsonb_build_object(
    'changed', v_changed,
    'event', v_event
  );
END;
$$;

REVOKE ALL ON FUNCTION public.transition_error_notebook_internal(UUID, VARCHAR, UUID, VARCHAR)
  FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Practice answer authority.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_practice_answer(
  p_question_id UUID,
  p_selected_option VARCHAR,
  p_source_type VARCHAR,
  p_client_answer_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_correct_answer VARCHAR(10);
  v_explanation TEXT;
  v_subject VARCHAR(64);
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

  PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
  v_day := CURRENT_DATE;
  v_tomorrow_start :=
    ((v_day + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul');

  -- Binding-only pre-check. No answer key is read here.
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
    SELECT dp.id, UPPER(BTRIM(dp.exam_type))
    INTO v_plan_id, v_answer_exam_type
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp
      ON dp.id = b.plan_id
    WHERE b.user_id = v_user_id
      AND b.plan_date = v_day
      AND p_question_id = ANY(dp.question_ids)
    LIMIT 1;

    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'Bu soru bugunku ucretsiz AI Koc erisiminde degil.'
        USING ERRCODE = '42501';
    END IF;

    IF v_answer_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
      RAISE EXCEPTION 'Gecersiz plan sinav kapsami.'
        USING ERRCODE = '22000';
    END IF;

    -- Re-check after authoritative scope validation.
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

      SELECT q.correct_answer, q.explanation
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
        'duplicate', TRUE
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

    -- Canonical lock order for explicit review authorization.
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

    -- Exact duplicate re-check is intentionally before mutable resolved/due guards.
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

      SELECT q.correct_answer, q.explanation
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
        'duplicate', TRUE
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

  SELECT q.correct_answer, q.explanation, q.subject
  INTO v_correct_answer, v_explanation, v_subject
  FROM public.questions q
  WHERE q.id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Soru bulunamadi.';
  END IF;

  v_is_correct := (p_selected_option = v_correct_answer);

  INSERT INTO public.user_performance (
    user_id,
    question_id,
    is_correct,
    topic_name,
    source_type,
    client_answer_id,
    created_at
  ) VALUES (
    v_user_id,
    p_question_id,
    v_is_correct,
    v_subject,
    p_source_type,
    p_client_answer_id,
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
      completed_ids = array_append(completed_ids, p_question_id),
      status = CASE
        WHEN cardinality(array_append(completed_ids, p_question_id)) >= cardinality(question_ids)
          THEN 'completed'
        ELSE 'in_progress'
      END
    WHERE id = v_plan_id
      AND p_question_id = ANY(question_ids)
      AND NOT (p_question_id = ANY(completed_ids));

    IF EXISTS (
      SELECT 1
      FROM public.daily_plans
      WHERE id = v_plan_id
        AND status = 'completed'
    ) THEN
      UPDATE public.profiles
      SET
        streak_days = CASE
          WHEN last_study_date = v_day - 1 THEN streak_days + 1
          WHEN last_study_date = v_day THEN streak_days
          ELSE 1
        END,
        last_study_date = v_day
      WHERE id = v_user_id
        AND last_study_date IS DISTINCT FROM v_day;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'is_correct', v_is_correct,
    'correct_answer', v_correct_answer,
    'explanation', v_explanation,
    'duplicate', FALSE
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_practice_answer(UUID, VARCHAR, VARCHAR, UUID)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_practice_answer(UUID, VARCHAR, VARCHAR, UUID)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Daily 10 — preserve the live contract, replace only notebook mutation.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.daily_10_verify_answer(
  p_question_id UUID,
  p_selected_option TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_day DATE;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_exam_type VARCHAR(20);
  v_question_ids UUID[];
  v_selected_option TEXT := UPPER(BTRIM(COALESCE(p_selected_option, '')));
  v_correct_answer TEXT;
  v_explanation TEXT;
  v_subject TEXT;
  v_options JSONB;
  v_is_correct BOOLEAN;
  v_existing_is_correct BOOLEAN;
  v_existing_performance_id UUID;
  v_stage SMALLINT;
  v_consecutive SMALLINT;
  v_solved_count INTEGER;
  v_total_count INTEGER;
  v_completed BOOLEAN;
  v_streak JSONB := NULL;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum acmaniz gerekiyor.';
  END IF;

  IF p_question_id IS NULL THEN
    RAISE EXCEPTION 'Soru kimligi zorunludur.';
  END IF;

  IF v_selected_option NOT IN ('A', 'B', 'C', 'D', 'E') THEN
    RAISE EXCEPTION 'Gecersiz cevap secenegi.';
  END IF;

  PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
  v_day := CURRENT_DATE;
  v_start := v_day::TIMESTAMP AT TIME ZONE 'Europe/Istanbul';
  v_end := (v_day + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul';

  SELECT UPPER(BTRIM(d10.exam_type)), d10.question_ids
  INTO v_exam_type, v_question_ids
  FROM public.daily_10_sets d10
  JOIN public.daily_free_access_scopes s
    ON s.user_id = d10.user_id
   AND s.access_date = d10.day_date
   AND UPPER(BTRIM(s.exam_type)) = UPPER(BTRIM(d10.exam_type))
  WHERE d10.user_id = v_user_id
    AND d10.day_date = v_day
  LIMIT 1;

  IF v_exam_type IS NULL OR v_question_ids IS NULL THEN
    RAISE EXCEPTION 'Bugunun ucretsiz seti once acilmalidir.';
  END IF;

  v_total_count := cardinality(v_question_ids);

  IF v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') OR v_total_count <> 10 THEN
    RAISE EXCEPTION 'Gunluk ucretsiz set gecersiz.';
  END IF;

  IF NOT (p_question_id = ANY(v_question_ids)) THEN
    RAISE EXCEPTION 'Bu soru bugunun ucretsiz setinde degil.';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      v_user_id::TEXT || ':' || v_day::TEXT || ':' || p_question_id::TEXT || ':daily10-answer',
      0
    )
  );

  SELECT q.subject, UPPER(BTRIM(q.correct_answer)), q.explanation, q.options
  INTO v_subject, v_correct_answer, v_explanation, v_options
  FROM public.questions q
  WHERE q.id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Soru bulunamadi.';
  END IF;

  IF jsonb_typeof(v_options) IS DISTINCT FROM 'object'
     OR NOT (v_options ? v_selected_option)
     OR BTRIM(COALESCE(v_options ->> v_selected_option, '')) = '' THEN
    RAISE EXCEPTION 'Gecersiz cevap secenegi.';
  END IF;

  IF v_correct_answer NOT IN ('A', 'B', 'C', 'D', 'E')
     OR NOT (v_options ? v_correct_answer) THEN
    RAISE EXCEPTION 'Sorunun dogru cevap verisi gecersiz.';
  END IF;

  SELECT up.id, up.is_correct
  INTO v_existing_performance_id, v_existing_is_correct
  FROM public.user_performance up
  WHERE up.user_id = v_user_id
    AND up.question_id = p_question_id
    AND up.source_type = 'daily_10'
    AND up.created_at >= v_start
    AND up.created_at < v_end
  ORDER BY up.created_at ASC, up.id ASC
  LIMIT 1;

  IF v_existing_performance_id IS NOT NULL THEN
    SELECT count(DISTINCT up.question_id)::INTEGER
    INTO v_solved_count
    FROM public.user_performance up
    WHERE up.user_id = v_user_id
      AND up.source_type = 'daily_10'
      AND up.created_at >= v_start
      AND up.created_at < v_end
      AND up.question_id = ANY(v_question_ids);

    v_solved_count := COALESCE(v_solved_count, 0);
    v_completed := v_solved_count >= v_total_count;

    IF v_completed THEN
      v_streak := public.complete_daily_10_streak(v_user_id);
    END IF;

    RETURN jsonb_build_object(
      'success', TRUE,
      'alreadyAnswered', TRUE,
      'correct', v_existing_is_correct,
      'correctAnswer', v_correct_answer,
      'explanation', v_explanation,
      'examType', v_exam_type,
      'progress', jsonb_build_object(
        'solvedCount', v_solved_count,
        'total', v_total_count,
        'completed', v_completed
      ),
      'streak', v_streak
    );
  END IF;

  v_is_correct := (v_selected_option = v_correct_answer);

  INSERT INTO public.user_performance (
    user_id,
    question_id,
    is_correct,
    topic_name,
    source_type,
    exam_type,
    created_at
  ) VALUES (
    v_user_id,
    p_question_id,
    v_is_correct,
    v_subject,
    'daily_10',
    v_exam_type,
    now()
  );

  -- Model C: Daily 10 correct is a notebook NOOP; wrong is EXTERNAL_WRONG.
  IF NOT v_is_correct THEN
    PERFORM public.transition_error_notebook_internal(
      v_user_id,
      v_exam_type,
      p_question_id,
      'EXTERNAL_WRONG'
    );
  END IF;

  SELECT count(DISTINCT up.question_id)::INTEGER
  INTO v_solved_count
  FROM public.user_performance up
  WHERE up.user_id = v_user_id
    AND up.source_type = 'daily_10'
    AND up.created_at >= v_start
    AND up.created_at < v_end
    AND up.question_id = ANY(v_question_ids);

  v_solved_count := COALESCE(v_solved_count, 0);
  v_completed := v_solved_count >= v_total_count;

  IF v_completed THEN
    v_streak := public.complete_daily_10_streak(v_user_id);
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'alreadyAnswered', FALSE,
    'correct', v_is_correct,
    'correctAnswer', v_correct_answer,
    'explanation', v_explanation,
    'examType', v_exam_type,
    'progress', jsonb_build_object(
      'solvedCount', v_solved_count,
      'total', v_total_count,
      'completed', v_completed
    ),
    'streak', v_streak
  );
END;
$$;

REVOKE ALL ON FUNCTION public.daily_10_verify_answer(UUID, TEXT)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.daily_10_verify_answer(UUID, TEXT)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Formal completion — preserve scoring/history; notebook writes only on wrong.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_test_session(p_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;

  v_status TEXT;
  v_exam_type TEXT;
  v_session_type TEXT;

  v_total_questions INTEGER;
  v_answered_questions INTEGER;
  v_correct_count INTEGER;
  v_wrong_count INTEGER;
  v_empty_count INTEGER;

  v_net_score NUMERIC;

  v_attempt RECORD;
  v_stage SMALLINT;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.';
  END IF;

  SELECT status, exam_type, session_type
  INTO v_status, v_exam_type, v_session_type
  FROM public.test_sessions
  WHERE id = p_session_id
    AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test oturumu bulunamadı veya kullanıcıya ait değil.';
  END IF;

  v_exam_type := UPPER(TRIM(COALESCE(v_exam_type, '')));

  IF v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Test oturumunda geçerli bir sınav tipi bulunamadı.';
  END IF;

  IF v_status = 'completed' THEN
    RETURN (
      SELECT jsonb_build_object(
        'success', TRUE,
        'already_completed', TRUE,
        'session_id', id,
        'total_questions', correct_count + wrong_count + empty_count,
        'correct_count', correct_count,
        'wrong_count', wrong_count,
        'empty_count', empty_count,
        'net_score', net_score,
        'score', score
      )
      FROM public.test_sessions
      WHERE id = p_session_id
        AND user_id = v_user_id
    );
  END IF;

  IF v_status <> 'in_progress' THEN
    RAISE EXCEPTION 'Bu test artık tamamlanamaz. Mevcut durum: %.', v_status;
  END IF;

  SELECT count(*)
  INTO v_total_questions
  FROM public.test_session_questions
  WHERE session_id = p_session_id;

  IF v_total_questions = 0 THEN
    RAISE EXCEPTION 'Test oturumunda soru bulunmuyor.';
  END IF;

  SELECT
    count(*) FILTER (WHERE is_correct = TRUE),
    count(*) FILTER (WHERE is_correct = FALSE),
    count(*)
  INTO v_correct_count, v_wrong_count, v_answered_questions
  FROM public.question_attempts
  WHERE test_session_id = p_session_id
    AND user_id = v_user_id;

  v_empty_count := v_total_questions - v_answered_questions;

  IF v_empty_count < 0 THEN
    RAISE EXCEPTION 'Cevap kayıtları test soru sayısından fazla.';
  END IF;

  v_net_score := round(
    v_correct_count - (v_wrong_count / 4.0),
    2
  );

  UPDATE public.test_sessions
  SET
    status = 'completed',
    completed_at = now(),
    correct_count = v_correct_count,
    wrong_count = v_wrong_count,
    empty_count = v_empty_count,
    net_score = v_net_score,
    score = v_net_score,
    updated_at = now()
  WHERE id = p_session_id
    AND user_id = v_user_id
    AND status = 'in_progress';

  IF NOT FOUND THEN
    SELECT status
    INTO v_status
    FROM public.test_sessions
    WHERE id = p_session_id
      AND user_id = v_user_id;

    IF v_status = 'completed' THEN
      RETURN (
        SELECT jsonb_build_object(
          'success', TRUE,
          'already_completed', TRUE,
          'session_id', id,
          'total_questions', correct_count + wrong_count + empty_count,
          'correct_count', correct_count,
          'wrong_count', wrong_count,
          'empty_count', empty_count,
          'net_score', net_score,
          'score', score
        )
        FROM public.test_sessions
        WHERE id = p_session_id
          AND user_id = v_user_id
      );
    END IF;

    RAISE EXCEPTION 'Test tamamlanırken session güncellenemedi.';
  END IF;

  INSERT INTO public.user_performance (
    user_id,
    exam_type,
    question_id,
    is_correct,
    topic_name,
    source_type,
    test_session_id
  )
  SELECT
    v_user_id,
    v_exam_type,
    qa.question_id,
    qa.is_correct,
    q.subject,
    v_session_type,
    p_session_id
  FROM public.question_attempts qa
  JOIN public.questions q
    ON q.id = qa.question_id
  WHERE qa.test_session_id = p_session_id
    AND qa.user_id = v_user_id
  ON CONFLICT DO NOTHING;

  -- Correct formal answers are notebook NOOP. Wrong answers are external wrongs.
  -- Sorting guarantees deterministic advisory-lock acquisition for multi-question
  -- completion and prevents reverse-order deadlocks across overlapping sessions.
  FOR v_attempt IN
    SELECT qa.question_id, qa.is_correct
    FROM public.question_attempts qa
    WHERE qa.test_session_id = p_session_id
      AND qa.user_id = v_user_id
    ORDER BY qa.question_id ASC
  LOOP
    IF v_attempt.is_correct = FALSE THEN
      PERFORM public.transition_error_notebook_internal(
        v_user_id,
        v_exam_type,
        v_attempt.question_id,
        'EXTERNAL_WRONG'
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', TRUE,
    'already_completed', FALSE,
    'session_id', p_session_id,
    'total_questions', v_total_questions,
    'answered_questions', v_answered_questions,
    'correct_count', v_correct_count,
    'wrong_count', v_wrong_count,
    'empty_count', v_empty_count,
    'net_score', v_net_score,
    'score', v_net_score
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_test_session(UUID)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_test_session(UUID)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. AI Coach plan — exact live algorithm with Istanbul calendar-day due cutoff.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_daily_plan(p_exam_type VARCHAR)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_today DATE := (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE;
  v_tomorrow_start TIMESTAMPTZ := (((NOW() AT TIME ZONE 'Europe/Istanbul')::DATE + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul');
  v_error_ids UUID[];
  v_error_count INT;
  v_weak_subject VARCHAR(64);
  v_weak_ids UUID[];
  v_weak_count INT;
  v_weak_limit INT;
  v_strong_subject VARCHAR(64);
  v_moral_ids UUID[];
  v_final_ids UUID[];
  v_free_ids UUID[];
  v_locked_ids UUID[];
  v_rationale TEXT;
  v_plan_id UUID;
  v_total_count INT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Yetkisiz erisim.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.daily_plans
    WHERE user_id = v_user_id
      AND exam_type = p_exam_type
      AND plan_date = v_today
  ) THEN
    RETURN (
      SELECT jsonb_build_object(
        'question_ids', dp.question_ids,
        'completed_ids', dp.completed_ids,
        'ai_rationale', dp.ai_rationale,
        'status', dp.status,
        'cached', TRUE,
        'no_questions_available', cardinality(dp.question_ids) = 0,
        'total_question_count', COALESCE(dlq.total_question_count, cardinality(dp.question_ids)),
        'free_question_limit', cardinality(dp.question_ids),
        'locked_question_count', GREATEST(
          COALESCE(dlq.total_question_count, cardinality(dp.question_ids))
          - cardinality(dp.question_ids),
          0
        )
      )
      FROM public.daily_plans dp
      LEFT JOIN public.daily_plan_locked_questions dlq
        ON dlq.plan_id = dp.id
      WHERE dp.user_id = v_user_id
        AND dp.exam_type = p_exam_type
        AND dp.plan_date = v_today
    );
  END IF;

  SELECT array_agg(question_id), count(*)
  INTO v_error_ids, v_error_count
  FROM (
    SELECT question_id
    FROM public.error_notebook
    WHERE user_id = v_user_id
      AND exam_type = p_exam_type
      AND is_resolved = FALSE
      AND next_review_at < v_tomorrow_start
    ORDER BY next_review_at ASC
    LIMIT 6
  ) sub;

  v_error_ids := COALESCE(v_error_ids, '{}');
  v_error_count := COALESCE(v_error_count, 0);

  SELECT subject INTO v_weak_subject
  FROM (
    SELECT q.subject,
           COALESCE(AVG(CASE WHEN up.is_correct THEN 100 ELSE 0 END), 0) AS success_rate
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND qee.exam_type = p_exam_type
    LEFT JOIN public.user_performance up
      ON up.question_id = q.id
     AND up.user_id = v_user_id
     AND up.created_at >= NOW() - INTERVAL '14 days'
    WHERE q.is_active = TRUE
    GROUP BY q.subject
    ORDER BY success_rate ASC
    LIMIT 1
  ) sub;

  IF v_weak_subject IS NULL THEN
    SELECT q.subject INTO v_weak_subject
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND qee.exam_type = p_exam_type
    WHERE q.is_active = TRUE
    ORDER BY random()
    LIMIT 1;
  END IF;

  v_weak_limit := GREATEST(1, 25 - (6 - v_error_count));

  SELECT array_agg(id), count(*)
  INTO v_weak_ids, v_weak_count
  FROM (
    SELECT q.id
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND qee.exam_type = p_exam_type
    WHERE q.is_active = TRUE
      AND q.subject = v_weak_subject
      AND q.id <> ALL(v_error_ids)
      AND q.id NOT IN (
        SELECT question_id
        FROM public.user_performance
        WHERE user_id = v_user_id
          AND created_at >= NOW() - INTERVAL '30 days'
      )
    ORDER BY random()
    LIMIT v_weak_limit
  ) sub;

  v_weak_ids := COALESCE(v_weak_ids, '{}');
  v_weak_count := COALESCE(v_weak_count, 0);

  IF v_weak_count < 10 THEN
    SELECT array_cat(v_weak_ids, COALESCE(array_agg(id), '{}'))
    INTO v_weak_ids
    FROM (
      SELECT q.id
      FROM public.questions q
      JOIN public.question_exam_eligibility qee
        ON qee.question_id = q.id
       AND qee.exam_type = p_exam_type
      WHERE q.is_active = TRUE
        AND q.subject = v_weak_subject
        AND q.id <> ALL(v_error_ids)
        AND q.id <> ALL(v_weak_ids)
        AND q.id IN (
          SELECT question_id
          FROM public.user_performance
          WHERE user_id = v_user_id
            AND created_at < NOW() - INTERVAL '45 days'
        )
        AND q.id NOT IN (
          SELECT question_id
          FROM public.error_notebook
          WHERE user_id = v_user_id
            AND is_resolved = FALSE
        )
      LIMIT (10 - v_weak_count)
    ) sub;
  END IF;

  SELECT subject INTO v_strong_subject
  FROM (
    SELECT q.subject,
           COALESCE(AVG(CASE WHEN up.is_correct THEN 100 ELSE 0 END), 0) AS success_rate
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND qee.exam_type = p_exam_type
    LEFT JOIN public.user_performance up
      ON up.question_id = q.id
     AND up.user_id = v_user_id
     AND up.created_at >= NOW() - INTERVAL '14 days'
    WHERE q.is_active = TRUE
    GROUP BY q.subject
    ORDER BY success_rate DESC
    LIMIT 1
  ) sub;

  SELECT array_agg(id) INTO v_moral_ids
  FROM (
    SELECT q.id
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND qee.exam_type = p_exam_type
    WHERE q.is_active = TRUE
      AND q.subject = v_strong_subject
    ORDER BY random()
    LIMIT 10
  ) sub;

  v_moral_ids := COALESCE(v_moral_ids, '{}');
  v_final_ids := v_error_ids || v_weak_ids || v_moral_ids;

  IF cardinality(v_final_ids) = 0 THEN
    SELECT array_agg(id) INTO v_final_ids
    FROM (
      SELECT q.id
      FROM public.questions q
      JOIN public.question_exam_eligibility qee
        ON qee.question_id = q.id
       AND qee.exam_type = p_exam_type
      WHERE q.is_active = TRUE
      ORDER BY random()
      LIMIT 20
    ) sub;

    v_rationale := format(
      'Bugun %s icin ozel bir zayif brans tespit edilemedi; genel karma bir tekrar hazirladik.',
      p_exam_type
    );
  ELSE
    v_rationale := format(
      'Bugun %s (%s) bransina agirlik verdik cunku son 14 gundeki basarin en dusuk bu alanda. Yanina %s aktif hatani ve moralini taze tutmak icin %s bolumunden sorular ekledik.',
      COALESCE(v_weak_subject, 'genel tekrar'),
      p_exam_type,
      v_error_count,
      COALESCE(v_strong_subject, 'karma')
    );
  END IF;

  IF cardinality(v_final_ids) = 0 THEN
    RETURN jsonb_build_object(
      'question_ids', '{}'::UUID[],
      'completed_ids', '{}'::UUID[],
      'ai_rationale', format('%s sinavi icin sistemde henuz aktif soru bulunamadi.', p_exam_type),
      'status', 'pending',
      'cached', FALSE,
      'no_questions_available', TRUE,
      'total_question_count', 0,
      'free_question_limit', 0,
      'locked_question_count', 0
    );
  END IF;

  v_total_count := cardinality(v_final_ids);
  v_free_ids := v_final_ids[1:10];
  v_locked_ids := CASE
    WHEN v_total_count > 10 THEN v_final_ids[11:v_total_count]
    ELSE '{}'::UUID[]
  END;

  INSERT INTO public.daily_plans
    (user_id, exam_type, plan_date, question_ids, completed_ids,
     total_duration_minutes, ai_rationale, status)
  VALUES
    (v_user_id, p_exam_type, v_today, v_free_ids, '{}',
     COALESCE(
       (SELECT daily_minutes_target FROM public.profiles WHERE id = v_user_id),
       40
     ),
     v_rationale, 'pending')
  RETURNING id INTO v_plan_id;

  INSERT INTO public.daily_plan_locked_questions
    (plan_id, question_ids, completed_ids, total_question_count)
  VALUES
    (v_plan_id, v_locked_ids, '{}'::UUID[], v_total_count);

  RETURN jsonb_build_object(
    'question_ids', v_free_ids,
    'completed_ids', '{}'::UUID[],
    'ai_rationale', v_rationale,
    'status', 'pending',
    'cached', FALSE,
    'no_questions_available', FALSE,
    'total_question_count', v_total_count,
    'free_question_limit', cardinality(v_free_ids),
    'locked_question_count', cardinality(v_locked_ids)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.generate_daily_plan(VARCHAR)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_daily_plan(VARCHAR)
  TO service_role;
