-- TEOSFER global daily free-access hardening.
-- Goal: switching DKAB/DHBT/MBSTS must NOT mint a new free Daily 10 or AI Coach set.
-- One user + one Istanbul calendar day => one free exam scope, one Daily 10 set,
-- and one AI Coach free plan. Historical rows are preserved.

CREATE TABLE IF NOT EXISTS public.daily_free_access_scopes (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    access_date DATE NOT NULL,
    exam_type VARCHAR(20) NOT NULL CHECK (exam_type IN ('DKAB', 'DHBT', 'MBSTS')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, access_date)
);

CREATE TABLE IF NOT EXISTS public.daily_10_sets (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    day_date DATE NOT NULL,
    exam_type VARCHAR(20) NOT NULL CHECK (exam_type IN ('DKAB', 'DHBT', 'MBSTS')),
    question_ids UUID[] NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, day_date),
    CHECK (cardinality(question_ids) = 10)
);

CREATE TABLE IF NOT EXISTS public.daily_plan_day_bindings (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    plan_date DATE NOT NULL,
    plan_id UUID NOT NULL UNIQUE REFERENCES public.daily_plans(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, plan_date)
);

ALTER TABLE public.daily_free_access_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_10_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_plan_day_bindings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.daily_free_access_scopes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.daily_10_sets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.daily_plan_day_bindings FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_free_access_scopes TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_10_sets TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_plan_day_bindings TO service_role;

-- Existing AI plans created earlier today are collapsed to the first plan of the day.
-- No historical plan row is deleted or rewritten.
INSERT INTO public.daily_plan_day_bindings (user_id, plan_date, plan_id)
SELECT DISTINCT ON (dp.user_id, dp.plan_date)
    dp.user_id,
    dp.plan_date,
    dp.id
FROM public.daily_plans dp
WHERE dp.plan_date = (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE
ORDER BY dp.user_id, dp.plan_date, dp.created_at ASC, dp.id ASC
ON CONFLICT (user_id, plan_date) DO NOTHING;

-- If an AI plan already exists today, let it establish today's shared free exam scope.
INSERT INTO public.daily_free_access_scopes (user_id, access_date, exam_type)
SELECT b.user_id, b.plan_date, dp.exam_type
FROM public.daily_plan_day_bindings b
JOIN public.daily_plans dp ON dp.id = b.plan_id
WHERE b.plan_date = (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE
ON CONFLICT (user_id, access_date) DO NOTHING;

-- Internal resolver. Only trusted server/service-role code may invoke it directly.
CREATE OR REPLACE FUNCTION public.resolve_daily_free_exam_for_user(
    p_user_id UUID,
    p_requested_exam VARCHAR(20),
    p_access_date DATE
)
RETURNS VARCHAR(20)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exam_type VARCHAR(20);
    v_requested VARCHAR(20) := UPPER(BTRIM(COALESCE(p_requested_exam, '')));
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'Kullanici kimligi eksik.';
    END IF;

    IF v_requested NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
        RAISE EXCEPTION 'Gecersiz sinav turu.';
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended(p_user_id::TEXT || ':' || p_access_date::TEXT || ':daily-free-scope', 0)
    );

    SELECT exam_type
    INTO v_exam_type
    FROM public.daily_free_access_scopes
    WHERE user_id = p_user_id
      AND access_date = p_access_date;

    IF v_exam_type IS NOT NULL THEN
        RETURN v_exam_type;
    END IF;

    INSERT INTO public.daily_free_access_scopes (user_id, access_date, exam_type)
    VALUES (p_user_id, p_access_date, v_requested)
    ON CONFLICT (user_id, access_date) DO NOTHING;

    SELECT exam_type
    INTO v_exam_type
    FROM public.daily_free_access_scopes
    WHERE user_id = p_user_id
      AND access_date = p_access_date;

    RETURN v_exam_type;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_daily_free_exam_for_user(UUID, VARCHAR, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_daily_free_exam_for_user(UUID, VARCHAR, DATE) TO service_role;

-- Authenticated wrapper for the AI Coach daily plan. This is the ONLY client-callable
-- generator after this migration. The first free feature opened that day locks the
-- shared DKAB/DHBT/MBSTS scope until the next Istanbul day.
CREATE OR REPLACE FUNCTION public.generate_global_daily_plan(
    p_exam_type VARCHAR(20)
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_day DATE;
    v_bound_plan_id UUID;
    v_existing_plan_id UUID;
    v_exam_type VARCHAR(20);
    v_result JSONB;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz erisim.';
    END IF;

    PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
    v_day := CURRENT_DATE;

    PERFORM pg_advisory_xact_lock(
        hashtextextended(v_user_id::TEXT || ':' || v_day::TEXT || ':global-daily-plan', 0)
    );

    SELECT plan_id
    INTO v_bound_plan_id
    FROM public.daily_plan_day_bindings
    WHERE user_id = v_user_id
      AND plan_date = v_day;

    IF v_bound_plan_id IS NULL THEN
        -- Preserve any plan already created earlier today by older code.
        SELECT id
        INTO v_existing_plan_id
        FROM public.daily_plans
        WHERE user_id = v_user_id
          AND plan_date = v_day
        ORDER BY created_at ASC, id ASC
        LIMIT 1;

        IF v_existing_plan_id IS NOT NULL THEN
            INSERT INTO public.daily_plan_day_bindings (user_id, plan_date, plan_id)
            VALUES (v_user_id, v_day, v_existing_plan_id)
            ON CONFLICT (user_id, plan_date) DO NOTHING;

            SELECT exam_type
            INTO v_exam_type
            FROM public.daily_plans
            WHERE id = v_existing_plan_id;

            INSERT INTO public.daily_free_access_scopes (user_id, access_date, exam_type)
            VALUES (v_user_id, v_day, v_exam_type)
            ON CONFLICT (user_id, access_date) DO NOTHING;

            v_bound_plan_id := v_existing_plan_id;
        END IF;
    END IF;

    IF v_bound_plan_id IS NULL THEN
        -- Same global scope is shared with Daily 10.
        v_exam_type := public.resolve_daily_free_exam_for_user(
            v_user_id,
            p_exam_type,
            v_day
        );

        -- Legacy generator remains the plan-construction engine but is no longer
        -- client-callable after the grants below.
        v_result := public.generate_daily_plan(v_exam_type);

        SELECT id
        INTO v_bound_plan_id
        FROM public.daily_plans
        WHERE user_id = v_user_id
          AND exam_type = v_exam_type
          AND plan_date = v_day
        ORDER BY created_at ASC, id ASC
        LIMIT 1;

        IF v_bound_plan_id IS NULL THEN
            RETURN COALESCE(v_result, '{}'::JSONB)
                || jsonb_build_object('exam_type', v_exam_type, 'global_daily_scope', TRUE);
        END IF;

        INSERT INTO public.daily_plan_day_bindings (user_id, plan_date, plan_id)
        VALUES (v_user_id, v_day, v_bound_plan_id)
        ON CONFLICT (user_id, plan_date) DO NOTHING;
    END IF;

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
                COALESCE(dlq.total_question_count, cardinality(dp.question_ids)) - cardinality(dp.question_ids),
                0
            ),
            'exam_type', dp.exam_type,
            'global_daily_scope', TRUE
        )
        FROM public.daily_plans dp
        LEFT JOIN public.daily_plan_locked_questions dlq ON dlq.plan_id = dp.id
        WHERE dp.id = v_bound_plan_id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.generate_daily_plan(VARCHAR) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_global_daily_plan(VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_global_daily_plan(VARCHAR) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_global_daily_plan_free_questions()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_day DATE;
    v_question_ids UUID[];
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz erisim.';
    END IF;

    PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
    v_day := CURRENT_DATE;

    SELECT dp.question_ids
    INTO v_question_ids
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp ON dp.id = b.plan_id
    WHERE b.user_id = v_user_id
      AND b.plan_date = v_day
    LIMIT 1;

    IF v_question_ids IS NULL OR cardinality(v_question_ids) = 0 THEN
        RETURN '[]'::JSONB;
    END IF;

    RETURN COALESCE((
        SELECT jsonb_agg(
            jsonb_build_object(
                'id', q.id,
                'subject', q.subject,
                'text', q.text,
                'options', q.options
            )
            ORDER BY array_position(v_question_ids, q.id)
        )
        FROM public.questions q
        WHERE q.id = ANY(v_question_ids)
          AND q.is_active = TRUE
    ), '[]'::JSONB);
END;
$$;

REVOKE ALL ON FUNCTION public.get_daily_plan_free_questions(VARCHAR) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_global_daily_plan_free_questions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_global_daily_plan_free_questions() TO authenticated;

-- Harden the answer writer so changing profiles.exam_type cannot authorize a second
-- AI Coach plan. Leitner behaviour is preserved.
CREATE OR REPLACE FUNCTION public.submit_practice_answer(
    p_question_id UUID,
    p_selected_option VARCHAR(10),
    p_source_type VARCHAR(20),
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
    v_stage SMALLINT;
    v_existing_question_id UUID;
    v_plan_id UUID;
    v_answer_exam_type VARCHAR(20);
    v_day DATE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz erisim.';
    END IF;

    IF p_source_type NOT IN ('daily_plan', 'leitner_review') THEN
        RAISE EXCEPTION 'Gecersiz source_type: %', p_source_type;
    END IF;

    PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
    v_day := CURRENT_DATE;

    IF p_source_type = 'daily_plan' THEN
        SELECT dp.id, dp.exam_type
        INTO v_plan_id, v_answer_exam_type
        FROM public.daily_plan_day_bindings b
        JOIN public.daily_plans dp ON dp.id = b.plan_id
        WHERE b.user_id = v_user_id
          AND b.plan_date = v_day
          AND p_question_id = ANY(dp.question_ids)
        LIMIT 1;

        IF v_plan_id IS NULL THEN
            RAISE EXCEPTION 'Bu soru bugunku ucretsiz AI Koc erisiminde degil.';
        END IF;
    ELSE
        v_answer_exam_type := COALESCE(
            (SELECT exam_type FROM public.profiles WHERE id = v_user_id),
            'DHBT'
        );
    END IF;

    SELECT question_id, is_correct
    INTO v_existing_question_id, v_is_correct
    FROM public.user_performance
    WHERE user_id = v_user_id
      AND client_answer_id = p_client_answer_id
    LIMIT 1;

    IF FOUND THEN
        IF v_existing_question_id IS DISTINCT FROM p_question_id THEN
            RAISE EXCEPTION 'client_answer_id baska bir soruya ait.';
        END IF;

        SELECT correct_answer, explanation
        INTO v_correct_answer, v_explanation
        FROM public.questions
        WHERE id = v_existing_question_id;

        RETURN jsonb_build_object(
            'is_correct', v_is_correct,
            'correct_answer', v_correct_answer,
            'explanation', v_explanation,
            'duplicate', TRUE
        );
    END IF;

    SELECT correct_answer, explanation, subject
    INTO v_correct_answer, v_explanation, v_subject
    FROM public.questions
    WHERE id = p_question_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Soru bulunamadi.';
    END IF;

    v_is_correct := (p_selected_option = v_correct_answer);

    INSERT INTO public.user_performance
        (user_id, question_id, is_correct, topic_name, source_type,
         client_answer_id, created_at)
    VALUES
        (v_user_id, p_question_id, v_is_correct, v_subject, p_source_type,
         p_client_answer_id, NOW());

    IF v_is_correct THEN
        SELECT stage INTO v_stage
        FROM public.error_notebook
        WHERE user_id = v_user_id
          AND question_id = p_question_id
        LIMIT 1;

        IF FOUND THEN
            IF v_stage = 1 THEN
                UPDATE public.error_notebook
                SET stage = 2,
                    next_review_at = NOW() + INTERVAL '3 days',
                    consecutive_correct = consecutive_correct + 1,
                    updated_at = NOW()
                WHERE user_id = v_user_id
                  AND question_id = p_question_id;
            ELSIF v_stage = 2 THEN
                UPDATE public.error_notebook
                SET stage = 3,
                    next_review_at = NOW() + INTERVAL '7 days',
                    consecutive_correct = consecutive_correct + 1,
                    updated_at = NOW()
                WHERE user_id = v_user_id
                  AND question_id = p_question_id;
            ELSIF v_stage = 3 THEN
                UPDATE public.error_notebook
                SET is_resolved = TRUE,
                    updated_at = NOW()
                WHERE user_id = v_user_id
                  AND question_id = p_question_id;
            END IF;
        END IF;
    ELSE
        PERFORM pg_advisory_xact_lock(
            hashtextextended(v_user_id::TEXT || ':' || p_question_id::TEXT, 0)
        );

        UPDATE public.error_notebook
        SET stage = 1,
            next_review_at = NOW() + INTERVAL '1 day',
            is_resolved = FALSE,
            consecutive_correct = 0,
            updated_at = NOW(),
            exam_type = v_answer_exam_type
        WHERE user_id = v_user_id
          AND question_id = p_question_id;

        IF NOT FOUND THEN
            INSERT INTO public.error_notebook
                (user_id, exam_type, question_id, stage, next_review_at)
            VALUES (
                v_user_id,
                v_answer_exam_type,
                p_question_id,
                1,
                NOW() + INTERVAL '1 day'
            );
        END IF;
    END IF;

    IF p_source_type = 'daily_plan' THEN
        UPDATE public.daily_plans
        SET completed_ids = array_append(completed_ids, p_question_id),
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
            SET streak_days = CASE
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

REVOKE ALL ON FUNCTION public.submit_practice_answer(UUID, VARCHAR, VARCHAR, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_practice_answer(UUID, VARCHAR, VARCHAR, UUID) TO authenticated;
