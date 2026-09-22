BEGIN;

-- ============================================================================
-- TEOSFER — UNIFIED DAILY 10 ENTITLEMENT
--
-- PRODUCT INVARIANT:
-- 1 user + 1 Europe/Istanbul calendar day
-- = 1 immutable exam scope
-- = 1 canonical daily plan
-- = exactly 10 FREE questions.
--
-- Daily 10 and AI Coach are two UI surfaces over the SAME canonical plan.
--
-- Historical:
-- - daily_10_sets
-- - daily_plans
-- - user_performance
-- rows are preserved.
-- ============================================================================


-- ============================================================================
-- 0. CUTOVER SAFETY CHECK
-- ============================================================================
--
-- If both legacy Daily 10 and the currently bound plan have answer activity
-- today, automatic merging is intentionally refused.
-- ============================================================================

DO $$
DECLARE
  v_day DATE :=
    (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE;

  v_start TIMESTAMPTZ :=
    (
      (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE
    )::TIMESTAMP
    AT TIME ZONE 'Europe/Istanbul';

  v_end TIMESTAMPTZ :=
    (
      (
        (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE
        + 1
      )::TIMESTAMP
      AT TIME ZONE 'Europe/Istanbul'
    );
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.daily_10_sets d10

    JOIN public.daily_plan_day_bindings b
      ON b.user_id = d10.user_id
     AND b.plan_date = d10.day_date

    JOIN public.daily_plans dp
      ON dp.id = b.plan_id

    WHERE d10.day_date = v_day

      AND EXISTS (
        SELECT 1
        FROM public.user_performance up
        WHERE up.user_id = d10.user_id
          AND up.source_type = 'daily_10'
          AND up.created_at >= v_start
          AND up.created_at < v_end
          AND up.question_id = ANY(d10.question_ids)
      )

      AND (
        COALESCE(
          cardinality(dp.completed_ids),
          0
        ) > 0

        OR EXISTS (
          SELECT 1
          FROM public.user_performance up
          WHERE up.user_id = dp.user_id
            AND up.source_type = 'daily_plan'
            AND up.created_at >= v_start
            AND up.created_at < v_end
            AND up.question_id = ANY(dp.question_ids)
        )
      )
  ) THEN
    RAISE EXCEPTION
      'Unified Daily 10 cutover stopped: today contains both Daily 10 and daily-plan answer activity. Manual reconciliation is required.';
  END IF;
END;
$$;


-- ============================================================================
-- 1. CANONICAL DAILY PLAN AUTHORITY
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_or_create_global_daily_plan()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID :=
    auth.uid();

  v_day DATE;

  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;

  v_profile_exam_type VARCHAR(20);
  v_exam_type VARCHAR(20);

  v_bound_plan_id UUID;

  v_candidate_plan_id UUID;
  v_candidate_question_ids UUID[];
  v_candidate_completed_ids UUID[] :=
    '{}'::UUID[];

  v_daily10_ids UUID[];

  v_daily10_completed_ids UUID[] :=
    '{}'::UUID[];

  v_daily10_answered INTEGER :=
    0;

  v_plan_answered INTEGER :=
    0;

  v_plan_completed_count INTEGER :=
    0;

  v_adopted_plan_id UUID;
  v_adopted_status TEXT;

  v_plan_matches_daily10 BOOLEAN :=
    FALSE;

  v_merged_completed_ids UUID[] :=
    '{}'::UUID[];

  v_result JSONB;
BEGIN

  -- --------------------------------------------------------------------------
  -- AUTH
  -- --------------------------------------------------------------------------

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION
      'Yetkisiz erisim.';
  END IF;


  -- --------------------------------------------------------------------------
  -- ISTANBUL DAY
  -- --------------------------------------------------------------------------

  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );

  v_day :=
    CURRENT_DATE;

  v_start :=
    v_day::TIMESTAMP
    AT TIME ZONE 'Europe/Istanbul';

  v_end :=
    (v_day + 1)::TIMESTAMP
    AT TIME ZONE 'Europe/Istanbul';


  -- --------------------------------------------------------------------------
  -- ONE IMMUTABLE EXAM SCOPE
  --
  -- Existing resolver also obtains the shared user/day advisory xact lock.
  -- --------------------------------------------------------------------------

  v_exam_type :=
    public.resolve_daily_free_scope_for_user(
      v_user_id,
      v_day
    );


  IF v_exam_type NOT IN (
    'DKAB',
    'DHBT',
    'MBSTS'
  ) THEN
    RAISE EXCEPTION
      'Gecersiz gunluk sinav kapsami.';
  END IF;


  SELECT
    UPPER(
      BTRIM(
        p.exam_type
      )
    )
  INTO
    v_profile_exam_type
  FROM public.profiles p
  WHERE p.id = v_user_id;


  IF v_profile_exam_type NOT IN (
    'DKAB',
    'DHBT',
    'MBSTS'
  ) THEN
    v_profile_exam_type :=
      v_exam_type;
  END IF;


  -- --------------------------------------------------------------------------
  -- LEGACY DAILY 10, IF IT ALREADY EXISTS TODAY
  -- --------------------------------------------------------------------------

  SELECT
    d10.question_ids
  INTO
    v_daily10_ids
  FROM public.daily_10_sets d10
  WHERE d10.user_id = v_user_id
    AND d10.day_date = v_day
    AND UPPER(
      BTRIM(
        d10.exam_type
      )
    ) = v_exam_type
  LIMIT 1;


  IF v_daily10_ids IS NOT NULL THEN

    IF cardinality(
      v_daily10_ids
    ) <> 10 THEN
      RAISE EXCEPTION
        'Mevcut Gunluk 10 seti tam olarak 10 soru icermiyor.';
    END IF;


    IF (
      SELECT COUNT(
        DISTINCT x
      )
      FROM unnest(
        v_daily10_ids
      ) AS u(x)
    ) <> 10 THEN
      RAISE EXCEPTION
        'Mevcut Gunluk 10 seti 10 benzersiz soru icermiyor.';
    END IF;


    -- Preserve actual legacy progress without rewriting user_performance.

    SELECT
      COALESCE(
        array_agg(
          answered.question_id
          ORDER BY
            answered.first_answered_at,
            answered.question_id
        ),
        '{}'::UUID[]
      ),

      COUNT(*)::INTEGER

    INTO
      v_daily10_completed_ids,
      v_daily10_answered

    FROM (
      SELECT
        up.question_id,
        MIN(
          up.created_at
        ) AS first_answered_at

      FROM public.user_performance up

      WHERE up.user_id = v_user_id

        AND up.source_type =
          'daily_10'

        AND up.created_at >=
          v_start

        AND up.created_at <
          v_end

        AND up.question_id =
          ANY(
            v_daily10_ids
          )

      GROUP BY
        up.question_id
    ) answered;


    v_daily10_completed_ids :=
      COALESCE(
        v_daily10_completed_ids,
        '{}'::UUID[]
      );


    v_daily10_answered :=
      COALESCE(
        v_daily10_answered,
        0
      );

  END IF;


  -- --------------------------------------------------------------------------
  -- CURRENT AUTHORITATIVE BINDING
  -- --------------------------------------------------------------------------

  SELECT
    b.plan_id
  INTO
    v_bound_plan_id
  FROM public.daily_plan_day_bindings b
  WHERE b.user_id =
      v_user_id
    AND b.plan_date =
      v_day;


  IF v_bound_plan_id IS NOT NULL THEN

    SELECT
      dp.question_ids,

      COALESCE(
        dp.completed_ids,
        '{}'::UUID[]
      )

    INTO
      v_candidate_question_ids,
      v_candidate_completed_ids

    FROM public.daily_plans dp

    WHERE dp.id =
        v_bound_plan_id

      AND dp.user_id =
        v_user_id

      AND dp.plan_date =
        v_day

      AND UPPER(
        BTRIM(
          dp.exam_type
        )
      ) =
        v_exam_type;


    IF NOT FOUND THEN
      RAISE EXCEPTION
        'Gunluk plan binding kullanici/tarih/sinav kapsamiyla eslesmiyor.';
    END IF;


    v_candidate_plan_id :=
      v_bound_plan_id;

  ELSE

    -- No binding yet: preserve the earliest same-day/same-scope plan.

    SELECT
      dp.id,

      dp.question_ids,

      COALESCE(
        dp.completed_ids,
        '{}'::UUID[]
      )

    INTO
      v_candidate_plan_id,
      v_candidate_question_ids,
      v_candidate_completed_ids

    FROM public.daily_plans dp

    WHERE dp.user_id =
        v_user_id

      AND dp.plan_date =
        v_day

      AND UPPER(
        BTRIM(
          dp.exam_type
        )
      ) =
        v_exam_type

    ORDER BY
      dp.created_at ASC,
      dp.id ASC

    LIMIT 1;

  END IF;


  -- --------------------------------------------------------------------------
  -- PLAN ACTIVITY
  -- --------------------------------------------------------------------------

  IF v_candidate_plan_id IS NOT NULL THEN

    v_plan_completed_count :=
      COALESCE(
        cardinality(
          v_candidate_completed_ids
        ),
        0
      );


    SELECT
      COUNT(
        DISTINCT up.question_id
      )::INTEGER

    INTO
      v_plan_answered

    FROM public.user_performance up

    WHERE up.user_id =
        v_user_id

      AND up.source_type =
        'daily_plan'

      AND up.created_at >=
        v_start

      AND up.created_at <
        v_end

      AND up.question_id =
        ANY(
          v_candidate_question_ids
        );


    v_plan_answered :=
      COALESCE(
        v_plan_answered,
        0
      );

  END IF;


  -- ==========================================================================
  -- CUTOVER DECISION
  -- ==========================================================================
  --
  -- CASE A
  -- Daily 10 has consumed entitlement:
  -- its ten questions become canonical.
  --
  -- CASE B
  -- Daily 10 exists but no plan exists:
  -- materialize a canonical plan from Daily 10.
  --
  -- CASE C
  -- Existing plan exists and Daily 10 has no consumed answers:
  -- plan wins.
  --
  -- CASE D
  -- Neither exists:
  -- create one personalized canonical plan.
  --
  -- IMPORTANT:
  -- daily_plans has UNIQUE (user_id, exam_type, plan_date). Therefore when an
  -- untouched same-day plan already exists, cutover REUSES that row instead of
  -- inserting a second plan. This preserves the existing plan id and binding.
  -- ==========================================================================


  IF v_daily10_ids IS NOT NULL
     AND v_candidate_plan_id IS NOT NULL THEN

    v_plan_matches_daily10 :=
      v_candidate_question_ids =
      v_daily10_ids;

  END IF;


  IF v_daily10_ids IS NOT NULL

     AND (
       v_daily10_answered > 0
       OR v_candidate_plan_id IS NULL
     ) THEN


    -- ------------------------------------------------------------------------
    -- LEGACY DAILY 10 BECOMES THE CANONICAL FREE SET
    -- ------------------------------------------------------------------------

    v_adopted_status :=
      CASE

        WHEN v_daily10_answered >= 10
          THEN 'completed'

        WHEN v_daily10_answered > 0
          THEN 'in_progress'

        ELSE 'pending'

      END;


    IF v_candidate_plan_id IS NOT NULL THEN


      -- ----------------------------------------------------------------------
      -- ALREADY UNIFIED / REPEATED CALL
      --
      -- After cutover, legacy daily_10 history and new daily_plan history may
      -- legitimately coexist for the SAME ten questions. Do not treat that as
      -- a second entitlement. Merge progress only within the canonical ten.
      -- ----------------------------------------------------------------------

      IF v_plan_matches_daily10 THEN

        SELECT
          COALESCE(
            array_agg(
              ordered.question_id
              ORDER BY ordered.ordinality
            ),
            '{}'::UUID[]
          )
        INTO
          v_merged_completed_ids
        FROM (
          SELECT
            q.question_id,
            q.ordinality
          FROM unnest(
            v_daily10_ids
          ) WITH ORDINALITY AS q(
            question_id,
            ordinality
          )
          WHERE q.question_id = ANY(
            COALESCE(
              v_candidate_completed_ids,
              '{}'::UUID[]
            )
          )
          OR q.question_id = ANY(
            COALESCE(
              v_daily10_completed_ids,
              '{}'::UUID[]
            )
          )
        ) AS ordered;


        v_adopted_status :=
          CASE

            WHEN cardinality(
              v_merged_completed_ids
            ) >= 10
              THEN 'completed'

            WHEN cardinality(
              v_merged_completed_ids
            ) > 0
              THEN 'in_progress'

            ELSE 'pending'

          END;


        UPDATE public.daily_plans

        SET
          completed_ids =
            v_merged_completed_ids,

          status =
            v_adopted_status

        WHERE id =
            v_candidate_plan_id

          AND user_id =
            v_user_id

          AND plan_date =
            v_day

          AND UPPER(
            BTRIM(
              exam_type
            )
          ) =
            v_exam_type;


        v_adopted_plan_id :=
          v_candidate_plan_id;


      ELSE


        -- --------------------------------------------------------------------
        -- TRUE CONFLICT -> FAIL CLOSED
        --
        -- Different ten-question sets may only be reconciled automatically
        -- when the existing plan is untouched.
        -- --------------------------------------------------------------------

        IF v_plan_answered > 0
           OR v_plan_completed_count > 0 THEN

          RAISE EXCEPTION
            'Bugun hem Gunluk 10 hem farkli bir gunluk plan cevap ilerlemesi var. Otomatik birlestirme yapilmadi.'
            USING ERRCODE =
              '55000';

        END IF;


        -- Reuse the existing untouched daily_plans row.
        -- This is required by UNIQUE (user_id, exam_type, plan_date).

        UPDATE public.daily_plans

        SET
          question_ids =
            v_daily10_ids,

          completed_ids =
            v_daily10_completed_ids,

          ai_rationale =
            'Bugunun 10 soruluk ucretsiz seti mevcut ilerleme korunarak tek gunluk plana baglandi.',

          status =
            v_adopted_status

        WHERE id =
            v_candidate_plan_id

          AND user_id =
            v_user_id

          AND plan_date =
            v_day

          AND UPPER(
            BTRIM(
              exam_type
            )
          ) =
            v_exam_type;


        IF NOT FOUND THEN
          RAISE EXCEPTION
            'Mevcut gunluk plan Daily 10 cutover icin guncellenemedi.'
            USING ERRCODE =
              '55000';
        END IF;


        v_adopted_plan_id :=
          v_candidate_plan_id;


        -- Preserve an existing premium/locked tail. If this old plan has no
        -- locked metadata, materialize an explicit 10-total / 0-locked row.

        INSERT INTO public.daily_plan_locked_questions AS dlq (
          plan_id,
          question_ids,
          completed_ids,
          total_question_count
        )
        VALUES (
          v_adopted_plan_id,
          '{}'::UUID[],
          '{}'::UUID[],
          10
        )
        ON CONFLICT (
          plan_id
        )
        DO UPDATE SET
          total_question_count =
            GREATEST(
              dlq.total_question_count,
              EXCLUDED.total_question_count
            );

      END IF;


    ELSE


      -- ----------------------------------------------------------------------
      -- DAILY10-ONLY LEGACY DAY
      --
      -- No same-day/same-scope daily_plans row exists, therefore inserting the
      -- canonical plan cannot violate the daily_plans unique key.
      -- ----------------------------------------------------------------------

      INSERT INTO public.daily_plans (
        user_id,
        exam_type,
        plan_date,
        question_ids,
        completed_ids,
        total_duration_minutes,
        ai_rationale,
        status
      )
      VALUES (
        v_user_id,
        v_exam_type,
        v_day,
        v_daily10_ids,
        v_daily10_completed_ids,

        COALESCE(
          (
            SELECT
              p.daily_minutes_target
            FROM public.profiles p
            WHERE p.id =
              v_user_id
          ),
          40
        ),

        'Bugunun 10 soruluk ucretsiz seti mevcut ilerleme korunarak tek gunluk plana baglandi.',

        v_adopted_status
      )
      RETURNING id
      INTO
        v_adopted_plan_id;


      INSERT INTO public.daily_plan_locked_questions (
        plan_id,
        question_ids,
        completed_ids,
        total_question_count
      )
      VALUES (
        v_adopted_plan_id,
        '{}'::UUID[],
        '{}'::UUID[],
        10
      )
      ON CONFLICT (
        plan_id
      )
      DO NOTHING;

    END IF;


    -- ------------------------------------------------------------------------
    -- BIND THE CANONICAL PLAN
    -- ------------------------------------------------------------------------

    INSERT INTO public.daily_plan_day_bindings (
      user_id,
      plan_date,
      plan_id
    )
    VALUES (
      v_user_id,
      v_day,
      v_adopted_plan_id
    )

    ON CONFLICT (
      user_id,
      plan_date
    )

    DO UPDATE SET
      plan_id =
        EXCLUDED.plan_id;


    v_bound_plan_id :=
      v_adopted_plan_id;


    -- Defensive completion repair.
    -- complete_daily_10_streak() is Istanbul-day idempotent.

    IF v_adopted_status =
       'completed' THEN

      PERFORM
        public.complete_daily_10_streak(
          v_user_id
        );

    END IF;


  ELSIF v_candidate_plan_id IS NOT NULL THEN


    -- ------------------------------------------------------------------------
    -- EXISTING PLAN WINS
    -- ------------------------------------------------------------------------

    IF v_bound_plan_id IS NULL THEN

      INSERT INTO public.daily_plan_day_bindings (
        user_id,
        plan_date,
        plan_id
      )
      VALUES (
        v_user_id,
        v_day,
        v_candidate_plan_id
      )

      ON CONFLICT (
        user_id,
        plan_date
      )
      DO NOTHING;


      SELECT
        b.plan_id
      INTO
        v_bound_plan_id
      FROM public.daily_plan_day_bindings b
      WHERE b.user_id =
          v_user_id
        AND b.plan_date =
          v_day;

    END IF;


  ELSE


    -- ------------------------------------------------------------------------
    -- FRESH DAY
    --
    -- Legacy personalized generator remains an internal constructor.
    -- No independent Daily 10 row is created anymore.
    -- Its first ten question_ids become THE shared free entitlement.
    -- ------------------------------------------------------------------------

    v_result :=
      public.generate_daily_plan(
        v_exam_type
      );


    SELECT
      dp.id
    INTO
      v_candidate_plan_id
    FROM public.daily_plans dp
    WHERE dp.user_id =
        v_user_id
      AND dp.plan_date =
        v_day
      AND UPPER(
        BTRIM(
          dp.exam_type
        )
      ) =
        v_exam_type
    ORDER BY
      dp.created_at ASC,
      dp.id ASC
    LIMIT 1;


    IF v_candidate_plan_id IS NULL THEN

      RETURN
        COALESCE(
          v_result,
          '{}'::JSONB
        )
        ||
        jsonb_build_object(
          'exam_type',
            v_exam_type,

          'profile_exam_type',
            v_profile_exam_type,

          'scope_locked',
            v_exam_type
            <> v_profile_exam_type,

          'global_daily_scope',
            TRUE,

          'unified_daily_entitlement',
            TRUE
        );

    END IF;


    INSERT INTO public.daily_plan_day_bindings (
      user_id,
      plan_date,
      plan_id
    )
    VALUES (
      v_user_id,
      v_day,
      v_candidate_plan_id
    )

    ON CONFLICT (
      user_id,
      plan_date
    )
    DO NOTHING;


    SELECT
      b.plan_id
    INTO
      v_bound_plan_id
    FROM public.daily_plan_day_bindings b
    WHERE b.user_id =
        v_user_id
      AND b.plan_date =
        v_day;

  END IF;


  -- ==========================================================================
  -- FINAL CANONICAL INVARIANTS
  -- ==========================================================================

  IF NOT EXISTS (
    SELECT 1
    FROM public.daily_plans dp
    WHERE dp.id =
        v_bound_plan_id

      AND dp.user_id =
        v_user_id

      AND dp.plan_date =
        v_day

      AND UPPER(
        BTRIM(
          dp.exam_type
        )
      ) =
        v_exam_type

      AND cardinality(
        dp.question_ids
      ) =
        10
  ) THEN

    RAISE EXCEPTION
      'Gunluk canonical plan tam olarak 10 soru icermelidir.';

  END IF;


  IF (
    SELECT
      COUNT(
        DISTINCT u.question_id
      )

    FROM public.daily_plans dp

    CROSS JOIN LATERAL
      unnest(
        dp.question_ids
      ) AS u(question_id)

    WHERE dp.id =
      v_bound_plan_id

  ) <> 10 THEN

    RAISE EXCEPTION
      'Gunluk canonical plan 10 benzersiz soru icermiyor.';

  END IF;


  -- ==========================================================================
  -- RESPONSE
  -- ==========================================================================

  RETURN (
    SELECT
      jsonb_build_object(

        'question_ids',
          dp.question_ids,

        'completed_ids',
          COALESCE(
            dp.completed_ids,
            '{}'::UUID[]
          ),

        'ai_rationale',
          dp.ai_rationale,

        'status',
          dp.status,

        'cached',
          TRUE,

        'no_questions_available',
          FALSE,

        'total_question_count',
          COALESCE(
            dlq.total_question_count,
            cardinality(
              dp.question_ids
            )
          ),

        'free_question_limit',
          cardinality(
            dp.question_ids
          ),

        'locked_question_count',
          GREATEST(
            COALESCE(
              dlq.total_question_count,
              cardinality(
                dp.question_ids
              )
            )
            -
            cardinality(
              dp.question_ids
            ),
            0
          ),

        'exam_type',
          UPPER(
            BTRIM(
              dp.exam_type
            )
          ),

        'profile_exam_type',
          v_profile_exam_type,

        'scope_locked',
          UPPER(
            BTRIM(
              dp.exam_type
            )
          )
          <>
          v_profile_exam_type,

        'global_daily_scope',
          TRUE,

        'unified_daily_entitlement',
          TRUE
      )

    FROM public.daily_plans dp

    LEFT JOIN public.daily_plan_locked_questions dlq
      ON dlq.plan_id =
        dp.id

    WHERE dp.id =
        v_bound_plan_id

      AND dp.user_id =
        v_user_id

      AND dp.plan_date =
        v_day

      AND UPPER(
        BTRIM(
          dp.exam_type
        )
      ) =
        v_exam_type
  );

END;
$$;


REVOKE ALL
ON FUNCTION public.get_or_create_global_daily_plan()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;


GRANT EXECUTE
ON FUNCTION public.get_or_create_global_daily_plan()
TO
  authenticated,
  service_role;



-- ============================================================================
-- 2. DAILY 10 COMPATIBILITY ENTRY POINT
-- ============================================================================
--
-- Existing /api/daily-question route can keep its current RPC contract.
-- It no longer creates an independent daily_10_sets entitlement.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_or_create_daily_10_set()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID :=
    auth.uid();

  v_day DATE;

  v_profile_exam_type VARCHAR(20);
  v_exam_type VARCHAR(20);

  v_question_ids UUID[];

  v_plan_result JSONB;
BEGIN

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION
      'Oturum acmaniz gerekiyor.';
  END IF;


  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );


  v_day :=
    CURRENT_DATE;


  -- Sole entitlement authority.

  v_plan_result :=
    public.get_or_create_global_daily_plan();


  SELECT
    UPPER(
      BTRIM(
        dp.exam_type
      )
    ),

    dp.question_ids

  INTO
    v_exam_type,
    v_question_ids

  FROM public.daily_plan_day_bindings b

  JOIN public.daily_plans dp
    ON dp.id =
      b.plan_id

  WHERE b.user_id =
      v_user_id

    AND b.plan_date =
      v_day

    AND dp.user_id =
      v_user_id

    AND dp.plan_date =
      v_day

  LIMIT 1;


  IF v_exam_type IS NULL
     OR v_question_ids IS NULL THEN

    IF COALESCE(
      (
        v_plan_result
        ->>
        'no_questions_available'
      )::BOOLEAN,
      FALSE
    ) THEN

      RAISE EXCEPTION
        'Gunluk 10 icin % sinavinda 10 uygun aktif soru bulunmuyor.',
        COALESCE(
          v_plan_result
          ->>
          'exam_type',
          'secilen'
        );

    END IF;


    RAISE EXCEPTION
      'Bugunun 10 soruluk gunluk plani olusturulamadi.';

  END IF;


  IF v_exam_type NOT IN (
    'DKAB',
    'DHBT',
    'MBSTS'
  ) THEN
    RAISE EXCEPTION
      'Gunluk plan sinav kapsami gecersiz.';
  END IF;


  IF cardinality(
    v_question_ids
  ) <> 10 THEN
    RAISE EXCEPTION
      'Gunluk plan tam olarak 10 ucretsiz soru icermelidir.';
  END IF;


  IF (
    SELECT
      COUNT(
        DISTINCT x
      )
    FROM unnest(
      v_question_ids
    ) AS u(x)
  ) <> 10 THEN
    RAISE EXCEPTION
      'Gunluk plan 10 benzersiz soru icermiyor.';
  END IF;


  SELECT
    UPPER(
      BTRIM(
        p.exam_type
      )
    )
  INTO
    v_profile_exam_type
  FROM public.profiles p
  WHERE p.id =
    v_user_id;


  IF v_profile_exam_type NOT IN (
    'DKAB',
    'DHBT',
    'MBSTS'
  ) THEN
    v_profile_exam_type :=
      v_exam_type;
  END IF;


  RETURN
    jsonb_build_object(

      'day_date',
        v_day,

      'exam_type',
        v_exam_type,

      'profile_exam_type',
        v_profile_exam_type,

      'scope_locked',
        v_exam_type
        <>
        v_profile_exam_type,

      'question_ids',
        v_question_ids,

      'unified_daily_entitlement',
        TRUE
    );

END;
$$;


REVOKE ALL
ON FUNCTION public.get_or_create_daily_10_set()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;


GRANT EXECUTE
ON FUNCTION public.get_or_create_daily_10_set()
TO
  authenticated,
  service_role;



-- ============================================================================
-- 3. SHARED ANSWER ENGINE
-- ============================================================================
--
-- Daily 10 and AI Coach both persist as source_type = daily_plan.
--
-- Preserves:
-- - client_answer_id idempotency
-- - canonical plan membership
-- - row locking
-- - Model C / Error Notebook
-- - completed_ids
--
-- Adds:
-- - legacy Daily10 adoption compatibility
-- - canonical streak/credit helper
-- ============================================================================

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

  v_user_id UUID :=
    auth.uid();


  v_selected_option VARCHAR(10) :=
    UPPER(
      BTRIM(
        COALESCE(
          p_selected_option,
          ''
        )
      )
    );


  v_correct_answer VARCHAR(10);
  v_explanation TEXT;
  v_subject VARCHAR(64);
  v_options JSONB;

  v_is_correct BOOLEAN;

  v_plan_id UUID;

  v_answer_exam_type VARCHAR(20);
  v_user_profile_exam VARCHAR(20);

  v_day DATE;

  v_day_start TIMESTAMPTZ;
  v_tomorrow_start TIMESTAMPTZ;

  v_dup_qid UUID;
  v_dup_source VARCHAR;
  v_existing_correct BOOLEAN;

  v_notebook_row RECORD;

  v_streak JSONB :=
    NULL;

BEGIN

  -- --------------------------------------------------------------------------
  -- BASIC VALIDATION
  -- --------------------------------------------------------------------------

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION
      'Yetkisiz erisim.';
  END IF;


  IF p_question_id IS NULL THEN
    RAISE EXCEPTION
      'Soru kimligi zorunludur.';
  END IF;


  IF p_source_type NOT IN (
    'daily_plan',
    'leitner_review'
  ) THEN
    RAISE EXCEPTION
      'Gecersiz source_type: %',
      p_source_type;
  END IF;


  IF p_client_answer_id IS NULL THEN
    RAISE EXCEPTION
      'client_answer_id zorunludur.'
      USING ERRCODE =
        '23502';
  END IF;


  IF v_selected_option NOT IN (
    'A',
    'B',
    'C',
    'D',
    'E'
  ) THEN
    RAISE EXCEPTION
      'Gecersiz cevap secenegi.';
  END IF;


  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );


  v_day :=
    CURRENT_DATE;


  v_day_start :=
    v_day::TIMESTAMP
    AT TIME ZONE 'Europe/Istanbul';


  v_tomorrow_start :=
    (
      v_day + 1
    )::TIMESTAMP
    AT TIME ZONE 'Europe/Istanbul';


  -- --------------------------------------------------------------------------
  -- REQUEST-ID IDEMPOTENCY PRE-CHECK
  -- --------------------------------------------------------------------------

  SELECT
    up.question_id,
    up.source_type,
    up.is_correct

  INTO
    v_dup_qid,
    v_dup_source,
    v_existing_correct

  FROM public.user_performance up

  WHERE up.user_id =
      v_user_id

    AND up.client_answer_id =
      p_client_answer_id

  LIMIT 1;


  IF FOUND THEN

    IF v_dup_qid
         IS DISTINCT FROM
         p_question_id

       OR v_dup_source
         IS DISTINCT FROM
         p_source_type THEN

      RAISE EXCEPTION
        'client_answer_id already used for different question/source'
        USING ERRCODE =
          '23505';

    END IF;

  END IF;


  -- ==========================================================================
  -- DAILY PLAN
  -- ==========================================================================

  IF p_source_type =
     'daily_plan' THEN


    -- ------------------------------------------------------------------------
    -- STALE-CLIENT CUTOVER PROTECTION
    --
    -- Even an already-open old AI Coach tab must first resolve the canonical
    -- entitlement before it can submit an answer.
    -- ------------------------------------------------------------------------

    PERFORM
      public.get_or_create_global_daily_plan();


    -- ------------------------------------------------------------------------
    -- AUTHORITATIVE PLAN MEMBERSHIP + ROW LOCK
    -- ------------------------------------------------------------------------

    SELECT
      dp.id,

      UPPER(
        BTRIM(
          dp.exam_type
        )
      )

    INTO
      v_plan_id,
      v_answer_exam_type

    FROM public.daily_plan_day_bindings b

    JOIN public.daily_plans dp
      ON dp.id =
        b.plan_id

    WHERE b.user_id =
        v_user_id

      AND b.plan_date =
        v_day

      AND dp.user_id =
        v_user_id

      AND dp.plan_date =
        v_day

      AND p_question_id =
        ANY(
          dp.question_ids
        )

    LIMIT 1

    FOR UPDATE OF dp;


    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION
        'Bu soru bugunun ucretsiz gunluk planinda degil.'
        USING ERRCODE =
          '42501';
    END IF;


    IF v_answer_exam_type NOT IN (
      'DKAB',
      'DHBT',
      'MBSTS'
    ) THEN
      RAISE EXCEPTION
        'Gecersiz plan sinav kapsami.'
        USING ERRCODE =
          '22000';
    END IF;


    -- ------------------------------------------------------------------------
    -- IDEMPOTENCY RE-CHECK AFTER PLAN LOCK
    -- ------------------------------------------------------------------------

    SELECT
      up.question_id,
      up.source_type,
      up.is_correct

    INTO
      v_dup_qid,
      v_dup_source,
      v_existing_correct

    FROM public.user_performance up

    WHERE up.user_id =
        v_user_id

      AND up.client_answer_id =
        p_client_answer_id

    LIMIT 1;


    IF FOUND THEN

      IF v_dup_qid
           IS DISTINCT FROM
           p_question_id

         OR v_dup_source
           IS DISTINCT FROM
           p_source_type THEN

        RAISE EXCEPTION
          'client_answer_id already used for different question/source'
          USING ERRCODE =
            '23505';

      END IF;


      SELECT
        UPPER(
          BTRIM(
            q.correct_answer
          )
        ),

        q.explanation

      INTO
        v_correct_answer,
        v_explanation

      FROM public.questions q

      WHERE q.id =
        p_question_id;


      IF NOT FOUND THEN
        RAISE EXCEPTION
          'Soru bulunamadi.';
      END IF;


      IF EXISTS (
        SELECT 1
        FROM public.daily_plans dp
        WHERE dp.id =
            v_plan_id
          AND dp.status =
            'completed'
      ) THEN

        v_streak :=
          public.complete_daily_10_streak(
            v_user_id
          );

      END IF;


      RETURN
        jsonb_build_object(

          'is_correct',
            v_existing_correct,

          'correct_answer',
            v_correct_answer,

          'explanation',
            v_explanation,

          'duplicate',
            TRUE,

          'streak',
            v_streak
        );

    END IF;


    -- ------------------------------------------------------------------------
    -- PLAN-LEVEL DUPLICATE BARRIER
    --
    -- The daily_10 fallback is only for a legacy Daily10 set adopted during
    -- same-day cutover.
    -- ------------------------------------------------------------------------

    IF EXISTS (
      SELECT 1
      FROM public.daily_plans dp
      WHERE dp.id =
          v_plan_id

        AND p_question_id =
          ANY(
            COALESCE(
              dp.completed_ids,
              '{}'::UUID[]
            )
          )
    ) THEN


      SELECT
        up.is_correct

      INTO
        v_existing_correct

      FROM public.user_performance up

      WHERE up.user_id =
          v_user_id

        AND up.question_id =
          p_question_id

        AND up.source_type IN (
          'daily_plan',
          'daily_10'
        )

        AND up.created_at >=
          v_day_start

        AND up.created_at <
          v_tomorrow_start

      ORDER BY

        CASE
          WHEN up.source_type =
               'daily_plan'
            THEN 0
          ELSE 1
        END,

        up.created_at ASC,

        up.id ASC

      LIMIT 1;


      IF NOT FOUND THEN
        RAISE EXCEPTION
          'Gunluk plan tamamlanmis soru durumu cevap kaydiyla tutarsiz.'
          USING ERRCODE =
            '55000';
      END IF;


      SELECT
        UPPER(
          BTRIM(
            q.correct_answer
          )
        ),

        q.explanation

      INTO
        v_correct_answer,
        v_explanation

      FROM public.questions q

      WHERE q.id =
        p_question_id;


      IF NOT FOUND THEN
        RAISE EXCEPTION
          'Soru bulunamadi.';
      END IF;


      IF EXISTS (
        SELECT 1
        FROM public.daily_plans dp
        WHERE dp.id =
            v_plan_id
          AND dp.status =
            'completed'
      ) THEN

        v_streak :=
          public.complete_daily_10_streak(
            v_user_id
          );

      END IF;


      RETURN
        jsonb_build_object(

          'is_correct',
            v_existing_correct,

          'correct_answer',
            v_correct_answer,

          'explanation',
            v_explanation,

          'duplicate',
            TRUE,

          'streak',
            v_streak
        );

    END IF;


  -- ==========================================================================
  -- EXPLICIT LEITNER REVIEW
  -- ==========================================================================

  ELSE


    SELECT
      UPPER(
        BTRIM(
          p.exam_type
        )
      )

    INTO
      v_user_profile_exam

    FROM public.profiles p

    WHERE p.id =
      v_user_id;


    IF v_user_profile_exam IS NULL

       OR v_user_profile_exam NOT IN (
         'DKAB',
         'DHBT',
         'MBSTS'
       ) THEN

      RAISE EXCEPTION
        'Valid profile exam scope required for leitner review'
        USING ERRCODE =
          '22000';

    END IF;


    v_answer_exam_type :=
      v_user_profile_exam;


    PERFORM
      pg_advisory_xact_lock(
        hashtextextended(
          v_user_id::TEXT
          || ':'
          || v_user_profile_exam
          || ':'
          || p_question_id::TEXT,
          0
        )
      );


    SELECT
      id,
      stage,
      consecutive_correct,
      next_review_at,
      exam_type,
      is_resolved

    INTO
      v_notebook_row

    FROM public.error_notebook

    WHERE user_id =
        v_user_id

      AND UPPER(
        BTRIM(
          exam_type
        )
      ) =
        v_user_profile_exam

      AND question_id =
        p_question_id

    FOR UPDATE;


    IF NOT FOUND THEN
      RAISE EXCEPTION
        'Question not active in error notebook'
        USING ERRCODE =
          '42501';
    END IF;


    IF NOT EXISTS (
      SELECT 1
      FROM public.question_exam_eligibility qee
      WHERE qee.question_id =
          p_question_id
        AND UPPER(
          BTRIM(
            qee.exam_type
          )
        ) =
          v_user_profile_exam
    ) THEN

      RAISE EXCEPTION
        'Cross-exam scope contamination detected'
        USING ERRCODE =
          '22000';

    END IF;


    SELECT
      up.question_id,
      up.source_type,
      up.is_correct

    INTO
      v_dup_qid,
      v_dup_source,
      v_existing_correct

    FROM public.user_performance up

    WHERE up.user_id =
        v_user_id

      AND up.client_answer_id =
        p_client_answer_id

    LIMIT 1;


    IF FOUND THEN

      IF v_dup_qid
           IS DISTINCT FROM
           p_question_id

         OR v_dup_source
           IS DISTINCT FROM
           p_source_type THEN

        RAISE EXCEPTION
          'client_answer_id already used for different question/source'
          USING ERRCODE =
            '23505';

      END IF;


      SELECT
        UPPER(
          BTRIM(
            q.correct_answer
          )
        ),

        q.explanation

      INTO
        v_correct_answer,
        v_explanation

      FROM public.questions q

      WHERE q.id =
        p_question_id;


      IF NOT FOUND THEN
        RAISE EXCEPTION
          'Soru bulunamadi.';
      END IF;


      RETURN
        jsonb_build_object(

          'is_correct',
            v_existing_correct,

          'correct_answer',
            v_correct_answer,

          'explanation',
            v_explanation,

          'duplicate',
            TRUE,

          'streak',
            NULL
        );

    END IF;


    IF COALESCE(
      v_notebook_row.is_resolved,
      FALSE
    ) THEN

      RAISE EXCEPTION
        'Question is already resolved in error notebook'
        USING ERRCODE =
          '55000';

    END IF;


    IF v_notebook_row.next_review_at IS NULL

       OR v_notebook_row.next_review_at
          >= v_tomorrow_start THEN

      RAISE EXCEPTION
        'Question review is not due yet'
        USING ERRCODE =
          '23514';

    END IF;

  END IF;


  -- ==========================================================================
  -- QUESTION + OPTION VALIDATION
  -- ==========================================================================

  SELECT
    UPPER(
      BTRIM(
        q.correct_answer
      )
    ),

    q.explanation,

    q.subject,

    q.options

  INTO
    v_correct_answer,
    v_explanation,
    v_subject,
    v_options

  FROM public.questions q

  WHERE q.id =
    p_question_id;


  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Soru bulunamadi.';
  END IF;


  IF jsonb_typeof(
       v_options
     )
     IS DISTINCT FROM
     'object'

     OR NOT (
       v_options
       ?
       v_selected_option
     )

     OR BTRIM(
       COALESCE(
         v_options
         ->>
         v_selected_option,
         ''
       )
     ) =
       '' THEN

    RAISE EXCEPTION
      'Gecersiz cevap secenegi.';

  END IF;


  IF v_correct_answer NOT IN (
       'A',
       'B',
       'C',
       'D',
       'E'
     )

     OR NOT (
       v_options
       ?
       v_correct_answer
     ) THEN

    RAISE EXCEPTION
      'Sorunun dogru cevap verisi gecersiz.';

  END IF;


  v_is_correct :=
    (
      v_selected_option
      =
      v_correct_answer
    );


  -- ==========================================================================
  -- CANONICAL ANSWER HISTORY
  -- ==========================================================================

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
    p_source_type,
    p_client_answer_id,
    v_answer_exam_type,
    NOW()
  );


  -- ==========================================================================
  -- MODEL C / ERROR NOTEBOOK
  --
  -- The canonical source determines behaviour, not which UI button was used.
  -- ==========================================================================

  IF p_source_type =
     'daily_plan' THEN


    IF v_is_correct THEN

      PERFORM
        public.transition_error_notebook_internal(
          v_user_id,
          v_answer_exam_type,
          p_question_id,
          'DUE_REVIEW_CORRECT'
        );

    ELSE

      PERFORM
        public.transition_error_notebook_internal(
          v_user_id,
          v_answer_exam_type,
          p_question_id,
          'EXTERNAL_WRONG'
        );

    END IF;


  ELSE


    IF v_is_correct THEN

      PERFORM
        public.transition_error_notebook_internal(
          v_user_id,
          v_answer_exam_type,
          p_question_id,
          'LEITNER_CORRECT'
        );

    ELSE

      PERFORM
        public.transition_error_notebook_internal(
          v_user_id,
          v_answer_exam_type,
          p_question_id,
          'LEITNER_WRONG'
        );

    END IF;

  END IF;


  -- ==========================================================================
  -- DAILY PLAN PROGRESS
  -- ==========================================================================

  IF p_source_type =
     'daily_plan' THEN


    UPDATE public.daily_plans

    SET

      completed_ids =
        array_append(
          COALESCE(
            completed_ids,
            '{}'::UUID[]
          ),
          p_question_id
        ),


      status =
        CASE

          WHEN cardinality(
            array_append(
              COALESCE(
                completed_ids,
                '{}'::UUID[]
              ),
              p_question_id
            )
          )
          >=
          cardinality(
            question_ids
          )
            THEN
              'completed'

          ELSE
            'in_progress'

        END

    WHERE id =
        v_plan_id

      AND p_question_id =
        ANY(
          question_ids
        )

      AND NOT (
        p_question_id =
        ANY(
          COALESCE(
            completed_ids,
            '{}'::UUID[]
          )
        )
      );


    -- ------------------------------------------------------------------------
    -- ONE STREAK / CREDIT AUTHORITY
    -- ------------------------------------------------------------------------

    IF EXISTS (
      SELECT 1
      FROM public.daily_plans dp
      WHERE dp.id =
          v_plan_id
        AND dp.status =
          'completed'
    ) THEN

      v_streak :=
        public.complete_daily_10_streak(
          v_user_id
        );

    END IF;

  END IF;


  RETURN
    jsonb_build_object(

      'is_correct',
        v_is_correct,

      'correct_answer',
        v_correct_answer,

      'explanation',
        v_explanation,

      'duplicate',
        FALSE,

      'streak',
        v_streak
    );

END;
$$;


REVOKE ALL
ON FUNCTION public.submit_practice_answer(
  UUID,
  VARCHAR,
  VARCHAR,
  UUID
)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;


GRANT EXECUTE
ON FUNCTION public.submit_practice_answer(
  UUID,
  VARCHAR,
  VARCHAR,
  UUID
)
TO
  authenticated,
  service_role;



-- ============================================================================
-- 4. DAILY 10 VERIFY COMPATIBILITY ADAPTER
-- ============================================================================
--
-- Existing route:
-- /api/daily-question/verify
--
-- may continue calling:
-- daily_10_verify_answer(question, answer)
--
-- Internally it now submits to source_type = daily_plan.
-- ============================================================================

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

  v_user_id UUID :=
    auth.uid();


  v_day DATE;


  v_selected_option TEXT :=
    UPPER(
      BTRIM(
        COALESCE(
          p_selected_option,
          ''
        )
      )
    );


  v_plan_id UUID;

  v_exam_type VARCHAR(20);

  v_question_ids UUID[];

  v_completed_ids UUID[];


  v_total_count INTEGER;

  v_solved_count INTEGER;

  v_completed BOOLEAN;


  v_hash TEXT;

  v_client_answer_id UUID;


  v_result JSONB;

  v_streak JSONB :=
    NULL;

BEGIN

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION
      'Oturum acmaniz gerekiyor.';
  END IF;


  IF p_question_id IS NULL THEN
    RAISE EXCEPTION
      'Soru kimligi zorunludur.';
  END IF;


  IF v_selected_option NOT IN (
    'A',
    'B',
    'C',
    'D',
    'E'
  ) THEN
    RAISE EXCEPTION
      'Gecersiz cevap secenegi.';
  END IF;


  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );


  v_day :=
    CURRENT_DATE;


  -- --------------------------------------------------------------------------
  -- ENSURE ONE CANONICAL ENTITLEMENT
  -- --------------------------------------------------------------------------

  PERFORM
    public.get_or_create_global_daily_plan();


  -- --------------------------------------------------------------------------
  -- READ CANONICAL BOUND PLAN
  -- --------------------------------------------------------------------------

  SELECT

    dp.id,

    UPPER(
      BTRIM(
        dp.exam_type
      )
    ),

    dp.question_ids,

    COALESCE(
      dp.completed_ids,
      '{}'::UUID[]
    )

  INTO

    v_plan_id,

    v_exam_type,

    v_question_ids,

    v_completed_ids

  FROM public.daily_plan_day_bindings b

  JOIN public.daily_plans dp
    ON dp.id =
      b.plan_id

  WHERE b.user_id =
      v_user_id

    AND b.plan_date =
      v_day

    AND dp.user_id =
      v_user_id

    AND dp.plan_date =
      v_day

  LIMIT 1;


  IF v_plan_id IS NULL
     OR v_exam_type IS NULL
     OR v_question_ids IS NULL THEN

    RAISE EXCEPTION
      'Bugunun ucretsiz seti once acilmalidir.';

  END IF;


  v_total_count :=
    cardinality(
      v_question_ids
    );


  IF v_exam_type NOT IN (
       'DKAB',
       'DHBT',
       'MBSTS'
     )

     OR v_total_count <> 10 THEN

    RAISE EXCEPTION
      'Gunluk ucretsiz set gecersiz.';

  END IF;


  IF NOT (
    p_question_id =
    ANY(
      v_question_ids
    )
  ) THEN

    RAISE EXCEPTION
      'Bu soru bugunun ucretsiz setinde degil.';

  END IF;


  -- ==========================================================================
  -- STABLE IDEMPOTENCY KEY
  --
  -- Old Daily10 RPC has no client_answer_id parameter.
  -- ==========================================================================

  v_hash :=
    md5(
      v_user_id::TEXT
      || ':'
      || v_day::TEXT
      || ':'
      || p_question_id::TEXT
      || ':unified-daily-10'
    );


  v_client_answer_id :=
    (
      substr(
        v_hash,
        1,
        8
      )

      || '-'

      || substr(
        v_hash,
        9,
        4
      )

      || '-'

      || substr(
        v_hash,
        13,
        4
      )

      || '-'

      || substr(
        v_hash,
        17,
        4
      )

      || '-'

      || substr(
        v_hash,
        21,
        12
      )
    )::UUID;


  -- ==========================================================================
  -- ONE SHARED ANSWER ENGINE
  -- ==========================================================================

  v_result :=
    public.submit_practice_answer(

      p_question_id,

      v_selected_option::VARCHAR,

      'daily_plan'::VARCHAR,

      v_client_answer_id
    );


  -- --------------------------------------------------------------------------
  -- RE-READ AUTHORITATIVE PROGRESS
  -- --------------------------------------------------------------------------

  SELECT
    COALESCE(
      dp.completed_ids,
      '{}'::UUID[]
    )

  INTO
    v_completed_ids

  FROM public.daily_plans dp

  WHERE dp.id =
    v_plan_id;


  v_completed_ids :=
    COALESCE(
      v_completed_ids,
      '{}'::UUID[]
    );


  v_solved_count :=
    cardinality(
      v_completed_ids
    );


  v_completed :=
    v_solved_count
    >=
    v_total_count;


  v_streak :=
    NULLIF(
      v_result
      ->
      'streak',
      'null'::JSONB
    );


  -- Defensive duplicate-completion path.
  -- Helper itself is Istanbul-day idempotent.

  IF v_completed
     AND v_streak IS NULL THEN

    v_streak :=
      public.complete_daily_10_streak(
        v_user_id
      );

  END IF;


  -- ==========================================================================
  -- PRESERVE EXISTING FRONTEND CONTRACT
  -- ==========================================================================

  RETURN
    jsonb_build_object(

      'success',
        TRUE,

      'alreadyAnswered',
        COALESCE(
          (
            v_result
            ->>
            'duplicate'
          )::BOOLEAN,
          FALSE
        ),

      'correct',
        (
          v_result
          ->>
          'is_correct'
        )::BOOLEAN,

      'correctAnswer',
        v_result
        ->>
        'correct_answer',

      'explanation',
        v_result
        ->>
        'explanation',

      'examType',
        v_exam_type,

      'progress',
        jsonb_build_object(

          'solvedCount',
            v_solved_count,

          'total',
            v_total_count,

          'completed',
            v_completed
        ),

      'streak',
        v_streak
    );

END;
$$;


REVOKE ALL
ON FUNCTION public.daily_10_verify_answer(
  UUID,
  TEXT
)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;


GRANT EXECUTE
ON FUNCTION public.daily_10_verify_answer(
  UUID,
  TEXT
)
TO
  authenticated,
  service_role;



-- ============================================================================
-- 5. EXECUTION BOUNDARIES
-- ============================================================================


-- Internal plan constructor only.

REVOKE ALL
ON FUNCTION public.generate_daily_plan(
  VARCHAR
)
FROM
  PUBLIC,
  anon,
  authenticated;


GRANT EXECUTE
ON FUNCTION public.generate_daily_plan(
  VARCHAR
)
TO
  service_role;


-- Caller-controlled legacy generator stays unavailable.

REVOKE ALL
ON FUNCTION public.generate_global_daily_plan(
  VARCHAR
)
FROM
  PUBLIC,
  anon,
  authenticated;


-- Caller-controlled legacy question reader stays unavailable.

REVOKE ALL
ON FUNCTION public.get_daily_plan_free_questions(
  VARCHAR
)
FROM
  PUBLIC,
  anon,
  authenticated;


-- Canonical bound-plan question reader remains signed-in only.

REVOKE ALL
ON FUNCTION public.get_global_daily_plan_free_questions()
FROM
  PUBLIC,
  anon;


GRANT EXECUTE
ON FUNCTION public.get_global_daily_plan_free_questions()
TO
  authenticated;


-- Reassert the already-verified streak helper security boundary.

REVOKE ALL
ON FUNCTION public.complete_daily_10_streak(
  UUID
)
FROM
  PUBLIC,
  anon,
  authenticated;


GRANT EXECUTE
ON FUNCTION public.complete_daily_10_streak(
  UUID
)
TO
  service_role;


COMMIT;