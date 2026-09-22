BEGIN;

-- ============================================================================
-- TEOSFER
-- Premium Daily Plan Continuation
--
-- Product contract:
-- - The canonical free daily entitlement remains EXACTLY 10 questions.
-- - Daily 10 and AI Coach keep using the existing canonical free plan.
-- - Active Premium users may access up to one 10-question continuation
--   attached to the same bound daily plan.
-- - Premium continuation questions never change free completion/streak state.
-- - Premium authorization is server-authoritative.
--
-- This migration intentionally DOES NOT rewrite old migrations and DOES NOT
-- replace get_or_create_global_daily_plan(), generate_daily_plan(), or the
-- existing free submit_practice_answer() flow.
-- ============================================================================


-- ============================================================================
-- 1. INTERNAL PREMIUM AUTHORITY
-- ============================================================================
--
-- Require both:
--   1) server-maintained profiles.is_premium
--   2) a non-expired premium_subscriptions entitlement
--
-- The subscription status model already treats expired/refunded/revoked/
-- inactive as non-entitled states. A cancelled-but-still-paid-through-period
-- subscription is therefore allowed until ends_at.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.has_active_premium_daily_plan_access()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    auth.uid() IS NOT NULL

    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_premium = TRUE
    )

    AND EXISTS (
      SELECT 1
      FROM public.premium_subscriptions ps
      WHERE ps.user_id = auth.uid()
        AND ps.ends_at > NOW()
        AND COALESCE(ps.started_at, NOW()) <= NOW()
        AND ps.status IS NOT NULL
        AND LOWER(BTRIM(ps.status)) NOT IN (
          'expired',
          'refunded',
          'revoked',
          'inactive'
        )
    );
$function$;

REVOKE ALL
ON FUNCTION public.has_active_premium_daily_plan_access()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.has_active_premium_daily_plan_access()
TO service_role;


-- ============================================================================
-- 2. INTERNAL TAIL NORMALIZER
-- ============================================================================
--
-- Existing generate_daily_plan() may already have produced a personalized
-- locked tail. Preserve it.
--
-- If the current bound plan has fewer than 10 locked questions, append only
-- the missing amount from active, exam-eligible questions while preserving:
-- - the canonical free 10
-- - any existing locked IDs
-- - same-day already answered IDs
--
-- The free question_ids array is NEVER changed here.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.ensure_premium_daily_plan_tail()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_day DATE;

  v_day_start TIMESTAMPTZ;
  v_day_end TIMESTAMPTZ;

  v_plan_id UUID;
  v_exam_type VARCHAR(20);
  v_free_ids UUID[];

  v_locked_ids UUID[] := '{}'::UUID[];
  v_completed_ids UUID[] := '{}'::UUID[];

  v_premium_ids UUID[] := '{}'::UUID[];
  v_premium_completed_ids UUID[] := '{}'::UUID[];

  v_fill_ids UUID[] := '{}'::UUID[];
  v_needed INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Yetkisiz erisim.'
      USING ERRCODE = '42501';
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

  -- Ensure the one canonical free entitlement exists first.
  PERFORM public.get_or_create_global_daily_plan();

  -- Lock the bound daily plan row.
  SELECT
    dp.id,
    UPPER(BTRIM(dp.exam_type)),
    dp.question_ids
  INTO
    v_plan_id,
    v_exam_type,
    v_free_ids
  FROM public.daily_plan_day_bindings b
  JOIN public.daily_plans dp
    ON dp.id = b.plan_id
  WHERE b.user_id = v_user_id
    AND b.plan_date = v_day
    AND dp.user_id = v_user_id
    AND dp.plan_date = v_day
  LIMIT 1
  FOR UPDATE OF dp;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Bugunun kanonik gunluk plani bulunamadi.'
      USING ERRCODE = '55000';
  END IF;

  IF v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Gecersiz gunluk plan sinav kapsami.'
      USING ERRCODE = '22000';
  END IF;

  IF v_free_ids IS NULL
     OR cardinality(v_free_ids) <> 10 THEN
    RAISE EXCEPTION 'Kanonik gunluk plan tam olarak 10 ucretsiz soru icermelidir.'
      USING ERRCODE = '55000';
  END IF;

  -- The row should already exist for normal generated plans, but create a
  -- defensive empty row for legacy/cutover plans that do not have one.
  SELECT
    COALESCE(dlq.question_ids, '{}'::UUID[]),
    COALESCE(dlq.completed_ids, '{}'::UUID[])
  INTO
    v_locked_ids,
    v_completed_ids
  FROM public.daily_plan_locked_questions dlq
  WHERE dlq.plan_id = v_plan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.daily_plan_locked_questions (
      plan_id,
      question_ids,
      completed_ids,
      total_question_count
    )
    VALUES (
      v_plan_id,
      '{}'::UUID[],
      '{}'::UUID[],
      10
    );

    v_locked_ids := '{}'::UUID[];
    v_completed_ids := '{}'::UUID[];
  END IF;

  -- Existing personalized locked questions always keep first priority.
  IF cardinality(v_locked_ids) >= 10 THEN
    v_premium_ids := v_locked_ids[1:10];

  ELSE
    v_needed :=
      10 - cardinality(v_locked_ids);

    /*
     * Compatibility filler only.
     *
     * The existing personalized tail is preserved unchanged. These candidates
     * are used only when an older/current-day plan has fewer than ten locked
     * items. Prefer questions not answered during the last 30 days; use a
     * deterministic Istanbul-day ordering after that so repeated calls cannot
     * reshuffle the continuation.
     */
    SELECT COALESCE(
      array_agg(
        candidate.id
        ORDER BY
          candidate.recently_seen,
          candidate.daily_rank,
          candidate.id
      ),
      '{}'::UUID[]
    )
    INTO v_fill_ids
    FROM (
      SELECT
        q.id,

        CASE
          WHEN EXISTS (
            SELECT 1
            FROM public.user_performance up_recent
            WHERE up_recent.user_id = v_user_id
              AND up_recent.question_id = q.id
              AND up_recent.created_at >= NOW() - INTERVAL '30 days'
          )
          THEN 1
          ELSE 0
        END AS recently_seen,

        encode(
          extensions.digest(
            v_day::TEXT
            || ':premium-daily-tail:'
            || q.id::TEXT,
            'sha256'
          ),
          'hex'
        ) AS daily_rank

      FROM public.questions q

      WHERE q.is_active = TRUE

        AND q.id <> ALL(
          COALESCE(
            v_free_ids,
            '{}'::UUID[]
          )
        )

        AND q.id <> ALL(
          COALESCE(
            v_locked_ids,
            '{}'::UUID[]
          )
        )

        AND EXISTS (
          SELECT 1
          FROM public.question_exam_eligibility qee
          WHERE qee.question_id = q.id
            AND UPPER(BTRIM(qee.exam_type)) =
                v_exam_type
        )

        -- Do not re-surface something already answered today through any
        -- daily-plan compatibility route.
        AND NOT EXISTS (
          SELECT 1
          FROM public.user_performance up_today
          WHERE up_today.user_id = v_user_id
            AND up_today.question_id = q.id
            AND up_today.created_at >= v_day_start
            AND up_today.created_at < v_day_end
            AND up_today.source_type IN (
              'daily_plan',
              'daily_10'
            )
        )

      ORDER BY
        recently_seen,
        daily_rank,
        q.id

      LIMIT v_needed
    ) AS candidate;

    IF cardinality(v_fill_ids) <> v_needed THEN
      RAISE EXCEPTION
        'Premium gunluk plan devaminda 10 benzersiz soru icin yeterli uygun soru bulunmuyor.'
        USING ERRCODE = '55000';
    END IF;

    v_locked_ids :=
      v_locked_ids ||
      v_fill_ids;

    UPDATE public.daily_plan_locked_questions
    SET
      question_ids = v_locked_ids,
      total_question_count = GREATEST(
        COALESCE(total_question_count, 0),
        20
      )
    WHERE plan_id = v_plan_id;

    v_premium_ids :=
      v_locked_ids[1:10];
  END IF;

  -- Defensive uniqueness and free/premium disjointness checks.
  IF cardinality(v_premium_ids) <> 10 THEN
    RAISE EXCEPTION
      'Premium gunluk plan devaminda tam olarak 10 soru bulunmalidir.'
      USING ERRCODE = '55000';
  END IF;

  IF (
    SELECT COUNT(DISTINCT x)
    FROM unnest(v_premium_ids) AS u(x)
  ) <> 10 THEN
    RAISE EXCEPTION
      'Premium gunluk plan devaminda tekrar eden soru bulundu.'
      USING ERRCODE = '55000';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(v_premium_ids) AS p(question_id)
    JOIN unnest(v_free_ids) AS f(question_id)
      USING (question_id)
  ) THEN
    RAISE EXCEPTION
      'Premium devam sorulari ucretsiz gunluk sorularla cakismamalidir.'
      USING ERRCODE = '55000';
  END IF;

  -- Return completed IDs only for the surfaced Premium ten.
  SELECT COALESCE(
    array_agg(
      premium.question_id
      ORDER BY premium.ordinality
    ),
    '{}'::UUID[]
  )
  INTO v_premium_completed_ids
  FROM unnest(v_premium_ids)
    WITH ORDINALITY AS premium(
      question_id,
      ordinality
    )
  WHERE premium.question_id = ANY(
    COALESCE(
      v_completed_ids,
      '{}'::UUID[]
    )
  );

  RETURN jsonb_build_object(
    'plan_id',
      v_plan_id,

    'exam_type',
      v_exam_type,

    'question_ids',
      v_premium_ids,

    'completed_ids',
      v_premium_completed_ids,

    'premium_question_count',
      10,

    'premium_completed_count',
      cardinality(v_premium_completed_ids),

    'premium_remaining_count',
      10 - cardinality(v_premium_completed_ids)
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.ensure_premium_daily_plan_tail()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.ensure_premium_daily_plan_tail()
TO service_role;


-- ============================================================================
-- 3. PREMIUM QUESTION VISIBILITY
-- ============================================================================
--
-- Correct answer and explanation are intentionally NOT exposed here.
-- Snapshot semantics match the canonical free plan: once a question ID has
-- been attached to today's plan, later questions.is_active changes do not
-- silently rewrite the user's same-day plan.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_premium_daily_plan_questions()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_day DATE;

  v_tail JSONB;

  v_plan_id UUID;
  v_exam_type VARCHAR(20);
  v_ai_rationale TEXT;

  v_question_ids UUID[] := '{}'::UUID[];
  v_completed_ids UUID[] := '{}'::UUID[];

  v_questions JSONB := '[]'::JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Yetkisiz erisim.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.has_active_premium_daily_plan_access() THEN
    RAISE EXCEPTION 'Aktif Premium uyelik gerekli.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );

  v_day := CURRENT_DATE;

  v_tail :=
    public.ensure_premium_daily_plan_tail();

  v_plan_id :=
    (v_tail ->> 'plan_id')::UUID;

  v_exam_type :=
    v_tail ->> 'exam_type';

  SELECT COALESCE(
    array_agg(value::UUID),
    '{}'::UUID[]
  )
  INTO v_question_ids
  FROM jsonb_array_elements_text(
    COALESCE(
      v_tail -> 'question_ids',
      '[]'::JSONB
    )
  );

  SELECT COALESCE(
    array_agg(value::UUID),
    '{}'::UUID[]
  )
  INTO v_completed_ids
  FROM jsonb_array_elements_text(
    COALESCE(
      v_tail -> 'completed_ids',
      '[]'::JSONB
    )
  );

  SELECT dp.ai_rationale
  INTO v_ai_rationale
  FROM public.daily_plans dp
  WHERE dp.id = v_plan_id
    AND dp.user_id = v_user_id
    AND dp.plan_date = v_day;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id',
          q.id,

        'subject',
          q.subject,

        'text',
          q.text,

        'options',
          q.options
      )
      ORDER BY array_position(
        v_question_ids,
        q.id
      )
    ),
    '[]'::JSONB
  )
  INTO v_questions
  FROM public.questions q
  WHERE q.id = ANY(v_question_ids);

  IF jsonb_array_length(v_questions) <> 10 THEN
    RAISE EXCEPTION
      'Premium gunluk plan soru icerigi eksik.'
      USING ERRCODE = '55000';
  END IF;

  RETURN jsonb_build_object(
    'plan_id',
      v_plan_id,

    'exam_type',
      v_exam_type,

    'question_ids',
      v_question_ids,

    'completed_ids',
      v_completed_ids,

    'ai_rationale',
      v_ai_rationale,

    'premium_question_count',
      10,

    'premium_completed_count',
      cardinality(v_completed_ids),

    'premium_remaining_count',
      10 - cardinality(v_completed_ids),

    'questions',
      v_questions
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.get_premium_daily_plan_questions()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.get_premium_daily_plan_questions()
TO authenticated, service_role;


-- ============================================================================
-- 4. PREMIUM ANSWER ENGINE
-- ============================================================================
--
-- This intentionally stays separate from submit_practice_answer():
-- - free Daily 10 / AI Coach behavior remains untouched;
-- - free completion and streak rules cannot accidentally include Premium tail;
-- - Premium membership + locked-tail membership are both enforced here.
--
-- Performance history still uses source_type = 'daily_plan' so existing
-- analytics/error-notebook behavior remains compatible.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.submit_premium_daily_plan_answer(
  p_question_id UUID,
  p_selected_option VARCHAR,
  p_client_answer_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();

  v_selected_option VARCHAR(10) :=
    UPPER(
      BTRIM(
        COALESCE(
          p_selected_option,
          ''
        )
      )
    );

  v_day DATE;

  v_plan_id UUID;
  v_exam_type VARCHAR(20);

  v_premium_ids UUID[] := '{}'::UUID[];
  v_completed_ids UUID[] := '{}'::UUID[];

  v_correct_answer VARCHAR(10);
  v_explanation TEXT;
  v_subject VARCHAR(64);
  v_options JSONB;

  v_is_correct BOOLEAN;

  v_dup_qid UUID;
  v_dup_source VARCHAR;
  v_existing_correct BOOLEAN;

  v_completed_count INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Yetkisiz erisim.'
      USING ERRCODE = '42501';
  END IF;

  IF p_question_id IS NULL THEN
    RAISE EXCEPTION 'Soru kimligi zorunludur.'
      USING ERRCODE = '23502';
  END IF;

  IF p_client_answer_id IS NULL THEN
    RAISE EXCEPTION 'client_answer_id zorunludur.'
      USING ERRCODE = '23502';
  END IF;

  IF v_selected_option NOT IN (
    'A',
    'B',
    'C',
    'D',
    'E'
  ) THEN
    RAISE EXCEPTION 'Gecersiz cevap secenegi.';
  END IF;

  IF NOT public.has_active_premium_daily_plan_access() THEN
    RAISE EXCEPTION 'Aktif Premium uyelik gerekli.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );

  v_day := CURRENT_DATE;

  -- Request-level idempotency pre-check.
  SELECT
    up.question_id,
    up.source_type,
    up.is_correct
  INTO
    v_dup_qid,
    v_dup_source,
    v_existing_correct
  FROM public.user_performance up
  WHERE up.user_id = v_user_id
    AND up.client_answer_id = p_client_answer_id
  LIMIT 1;

  IF FOUND THEN
    IF v_dup_qid IS DISTINCT FROM p_question_id
       OR v_dup_source IS DISTINCT FROM 'daily_plan' THEN
      RAISE EXCEPTION
        'client_answer_id already used for different question/source'
        USING ERRCODE = '23505';
    END IF;

    SELECT
      UPPER(BTRIM(q.correct_answer)),
      q.explanation
    INTO
      v_correct_answer,
      v_explanation
    FROM public.questions q
    WHERE q.id = p_question_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Soru bulunamadi.';
    END IF;

    RETURN jsonb_build_object(
      'is_correct',
        v_existing_correct,

      'correct_answer',
        v_correct_answer,

      'explanation',
        v_explanation,

      'duplicate',
        TRUE,

      'premium',
        TRUE,

      'streak',
        NULL
    );
  END IF;

  -- Ensure the current Premium continuation exists before membership checks.
  PERFORM public.ensure_premium_daily_plan_tail();

  -- Lock the canonical plan first.
  SELECT
    dp.id,
    UPPER(BTRIM(dp.exam_type))
  INTO
    v_plan_id,
    v_exam_type
  FROM public.daily_plan_day_bindings b
  JOIN public.daily_plans dp
    ON dp.id = b.plan_id
  WHERE b.user_id = v_user_id
    AND b.plan_date = v_day
    AND dp.user_id = v_user_id
    AND dp.plan_date = v_day
  LIMIT 1
  FOR UPDATE OF dp;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Bugunun kanonik gunluk plani bulunamadi.'
      USING ERRCODE = '55000';
  END IF;

  -- Lock the Premium tail row.
  SELECT
    (COALESCE(dlq.question_ids, '{}'::UUID[]))[1:10],
    COALESCE(dlq.completed_ids, '{}'::UUID[])
  INTO
    v_premium_ids,
    v_completed_ids
  FROM public.daily_plan_locked_questions dlq
  WHERE dlq.plan_id = v_plan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Premium gunluk plan devami bulunamadi.'
      USING ERRCODE = '55000';
  END IF;

  IF cardinality(v_premium_ids) <> 10 THEN
    RAISE EXCEPTION 'Premium gunluk plan devami eksik.'
      USING ERRCODE = '55000';
  END IF;

  IF NOT (
    p_question_id = ANY(v_premium_ids)
  ) THEN
    RAISE EXCEPTION
      'Bu soru bugunun Premium gunluk plan devaminda degil.'
      USING ERRCODE = '42501';
  END IF;

  -- Re-check idempotency after row locks.
  SELECT
    up.question_id,
    up.source_type,
    up.is_correct
  INTO
    v_dup_qid,
    v_dup_source,
    v_existing_correct
  FROM public.user_performance up
  WHERE up.user_id = v_user_id
    AND up.client_answer_id = p_client_answer_id
  LIMIT 1;

  IF FOUND THEN
    IF v_dup_qid IS DISTINCT FROM p_question_id
       OR v_dup_source IS DISTINCT FROM 'daily_plan' THEN
      RAISE EXCEPTION
        'client_answer_id already used for different question/source'
        USING ERRCODE = '23505';
    END IF;

    SELECT
      UPPER(BTRIM(q.correct_answer)),
      q.explanation
    INTO
      v_correct_answer,
      v_explanation
    FROM public.questions q
    WHERE q.id = p_question_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Soru bulunamadi.';
    END IF;

    RETURN jsonb_build_object(
      'is_correct',
        v_existing_correct,

      'correct_answer',
        v_correct_answer,

      'explanation',
        v_explanation,

      'duplicate',
        TRUE,

      'premium',
        TRUE,

      'streak',
        NULL
    );
  END IF;

  -- Plan-level duplicate barrier.
  IF p_question_id = ANY(
    COALESCE(
      v_completed_ids,
      '{}'::UUID[]
    )
  ) THEN

    SELECT up.is_correct
    INTO v_existing_correct
    FROM public.user_performance up
    WHERE up.user_id = v_user_id
      AND up.question_id = p_question_id
      AND up.source_type = 'daily_plan'
    ORDER BY up.created_at ASC, up.id ASC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION
        'Premium tamamlanmis soru durumu cevap kaydiyla tutarsiz.'
        USING ERRCODE = '55000';
    END IF;

    SELECT
      UPPER(BTRIM(q.correct_answer)),
      q.explanation
    INTO
      v_correct_answer,
      v_explanation
    FROM public.questions q
    WHERE q.id = p_question_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Soru bulunamadi.';
    END IF;

    RETURN jsonb_build_object(
      'is_correct',
        v_existing_correct,

      'correct_answer',
        v_correct_answer,

      'explanation',
        v_explanation,

      'duplicate',
        TRUE,

      'premium',
        TRUE,

      'premium_completed_count',
        cardinality(v_completed_ids),

      'premium_total_count',
        10,

      'premium_remaining_count',
        GREATEST(
          10 - cardinality(v_completed_ids),
          0
        ),

      'streak',
        NULL
    );
  END IF;

  -- Question + option validation.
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

  IF jsonb_typeof(v_options)
       IS DISTINCT FROM 'object'
     OR NOT (
       v_options ? v_selected_option
     )
     OR BTRIM(
       COALESCE(
         v_options ->> v_selected_option,
         ''
       )
     ) = '' THEN
    RAISE EXCEPTION 'Gecersiz cevap secenegi.';
  END IF;

  IF v_correct_answer NOT IN (
    'A',
    'B',
    'C',
    'D',
    'E'
  )
  OR NOT (
    v_options ? v_correct_answer
  ) THEN
    RAISE EXCEPTION 'Sorunun dogru cevap verisi gecersiz.';
  END IF;

  v_is_correct :=
    v_selected_option =
    v_correct_answer;

  -- Canonical performance history.
  INSERT INTO public.user_performance (
    user_id,
    question_id,
    is_correct,
    topic_name,
    source_type,
    client_answer_id,
    exam_type,
    created_at
  )
  VALUES (
    v_user_id,
    p_question_id,
    v_is_correct,
    v_subject,
    'daily_plan',
    p_client_answer_id,
    v_exam_type,
    NOW()
  );

  -- Keep the same Model C / Error Notebook behavior as ordinary daily_plan
  -- answers without touching free-plan completion/streak state.
  IF v_is_correct THEN
    PERFORM
      public.transition_error_notebook_internal(
        v_user_id,
        v_exam_type,
        p_question_id,
        'DUE_REVIEW_CORRECT'
      );
  ELSE
    PERFORM
      public.transition_error_notebook_internal(
        v_user_id,
        v_exam_type,
        p_question_id,
        'EXTERNAL_WRONG'
      );
  END IF;

  -- Premium progress is isolated from daily_plans.completed_ids.
  UPDATE public.daily_plan_locked_questions
  SET completed_ids =
    array_append(
      COALESCE(
        completed_ids,
        '{}'::UUID[]
      ),
      p_question_id
    )
  WHERE plan_id = v_plan_id
    AND p_question_id = ANY(
      question_ids[1:10]
    )
    AND NOT (
      p_question_id = ANY(
        COALESCE(
          completed_ids,
          '{}'::UUID[]
        )
      )
    );

  SELECT COUNT(*)::INTEGER
  INTO v_completed_count
  FROM unnest(
    (
      SELECT COALESCE(
        dlq.completed_ids,
        '{}'::UUID[]
      )
      FROM public.daily_plan_locked_questions dlq
      WHERE dlq.plan_id = v_plan_id
    )
  ) AS completed(question_id)
  WHERE completed.question_id = ANY(v_premium_ids);

  v_completed_count :=
    COALESCE(
      v_completed_count,
      0
    );

  RETURN jsonb_build_object(
    'is_correct',
      v_is_correct,

    'correct_answer',
      v_correct_answer,

    'explanation',
      v_explanation,

    'duplicate',
      FALSE,

    'premium',
      TRUE,

    'premium_completed_count',
      v_completed_count,

    'premium_total_count',
      10,

    'premium_remaining_count',
      GREATEST(
        10 - v_completed_count,
        0
      ),

    -- Premium continuation never grants the free Daily 10 streak.
    'streak',
      NULL
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.submit_premium_daily_plan_answer(
  UUID,
  VARCHAR,
  UUID
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.submit_premium_daily_plan_answer(
  UUID,
  VARCHAR,
  UUID
)
TO authenticated, service_role;


-- ============================================================================
-- 5. SECURITY / CONTRACT ASSERTIONS
-- ============================================================================

DO $$
BEGIN
  IF to_regprocedure(
    'public.has_active_premium_daily_plan_access()'
  ) IS NULL THEN
    RAISE EXCEPTION
      'has_active_premium_daily_plan_access() olusturulamadi.';
  END IF;

  IF to_regprocedure(
    'public.ensure_premium_daily_plan_tail()'
  ) IS NULL THEN
    RAISE EXCEPTION
      'ensure_premium_daily_plan_tail() olusturulamadi.';
  END IF;

  IF to_regprocedure(
    'public.get_premium_daily_plan_questions()'
  ) IS NULL THEN
    RAISE EXCEPTION
      'get_premium_daily_plan_questions() olusturulamadi.';
  END IF;

  IF to_regprocedure(
    'public.submit_premium_daily_plan_answer(uuid,character varying,uuid)'
  ) IS NULL THEN
    RAISE EXCEPTION
      'submit_premium_daily_plan_answer(uuid,varchar,uuid) olusturulamadi.';
  END IF;

  IF has_function_privilege(
    'authenticated',
    'public.has_active_premium_daily_plan_access()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'Internal Premium authority helper authenticated role tarafindan cagrilabilir olmamali.';
  END IF;

  IF has_function_privilege(
    'authenticated',
    'public.ensure_premium_daily_plan_tail()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'Internal Premium tail helper authenticated role tarafindan dogrudan cagrilabilir olmamali.';
  END IF;

  IF NOT has_function_privilege(
    'authenticated',
    'public.get_premium_daily_plan_questions()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'Authenticated role Premium daily-plan read RPC cagrisi yapabilmeli.';
  END IF;

  IF NOT has_function_privilege(
    'authenticated',
    'public.submit_premium_daily_plan_answer(uuid,character varying,uuid)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'Authenticated role Premium daily-plan answer RPC cagrisi yapabilmeli.';
  END IF;
END;
$$;

COMMIT;
