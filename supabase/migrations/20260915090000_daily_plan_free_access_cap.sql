-- Bugunun Calisma Plani: ucretsiz erisimi 10 soru ile sinirlar.
-- Guvenli surum: gecmis daily_plans kayitlarini degistirmez.
-- Yalnizca bugunku mevcut plani gerekiyorsa 10 acik + kilitli kalan olarak ayirir.
-- Yeni planlarda kilitli soru kimlikleri authenticated kullanicidan ayrilir.

CREATE TABLE IF NOT EXISTS public.daily_plan_locked_questions (
    plan_id UUID PRIMARY KEY REFERENCES public.daily_plans(id) ON DELETE CASCADE,
    question_ids UUID[] NOT NULL DEFAULT '{}',
    completed_ids UUID[] NOT NULL DEFAULT '{}',
    total_question_count INT NOT NULL DEFAULT 0 CHECK (total_question_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.daily_plan_locked_questions
    ADD COLUMN IF NOT EXISTS completed_ids UUID[] NOT NULL DEFAULT '{}';

ALTER TABLE public.daily_plan_locked_questions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.daily_plan_locked_questions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_plan_locked_questions TO service_role;

-- SADECE BUGUNKU mevcut planlari ayir.
-- Gecmis planlar ve tarihsel tamamlanma kayitlari degistirilmez.
INSERT INTO public.daily_plan_locked_questions
    (plan_id, question_ids, completed_ids, total_question_count)
SELECT
    dp.id,
    CASE
        WHEN cardinality(dp.question_ids) > 10
            THEN dp.question_ids[11:cardinality(dp.question_ids)]
        ELSE '{}'::UUID[]
    END,
    ARRAY(
        SELECT completed_id
        FROM unnest(dp.completed_ids) AS u(completed_id)
        WHERE cardinality(dp.question_ids) > 10
          AND completed_id = ANY(dp.question_ids[11:cardinality(dp.question_ids)])
    ),
    cardinality(dp.question_ids)
FROM public.daily_plans dp
WHERE dp.plan_date = CURRENT_DATE
ON CONFLICT (plan_id) DO UPDATE
SET question_ids = EXCLUDED.question_ids,
    completed_ids = EXCLUDED.completed_ids,
    total_question_count = EXCLUDED.total_question_count;

UPDATE public.daily_plans dp
SET completed_ids = ARRAY(
        SELECT completed_id
        FROM unnest(dp.completed_ids) AS u(completed_id)
        WHERE completed_id = ANY(dp.question_ids[1:10])
    ),
    question_ids = dp.question_ids[1:10],
    status = CASE
        WHEN cardinality(dp.question_ids[1:10]) > 0
         AND (
            SELECT count(*)
            FROM unnest(dp.completed_ids) AS u(completed_id)
            WHERE completed_id = ANY(dp.question_ids[1:10])
         ) >= cardinality(dp.question_ids[1:10])
            THEN 'completed'
        WHEN (
            SELECT count(*)
            FROM unnest(dp.completed_ids) AS u(completed_id)
            WHERE completed_id = ANY(dp.question_ids[1:10])
         ) > 0
            THEN 'in_progress'
        ELSE 'pending'
    END
WHERE dp.plan_date = CURRENT_DATE
  AND cardinality(dp.question_ids) > 10;

CREATE OR REPLACE FUNCTION public.generate_daily_plan(
    p_exam_type VARCHAR(20)
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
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
          AND plan_date = CURRENT_DATE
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
              AND dp.plan_date = CURRENT_DATE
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
          AND next_review_at <= NOW()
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
        (v_user_id, p_exam_type, CURRENT_DATE, v_free_ids, '{}',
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

REVOKE ALL ON FUNCTION public.generate_daily_plan(VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_daily_plan(VARCHAR) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_daily_plan_free_questions(
    p_exam_type VARCHAR(20)
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_question_ids UUID[];
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz erisim.';
    END IF;

    SELECT question_ids
    INTO v_question_ids
    FROM public.daily_plans
    WHERE user_id = v_user_id
      AND exam_type = p_exam_type
      AND plan_date = CURRENT_DATE
    LIMIT 1;

    IF NOT FOUND OR cardinality(v_question_ids) = 0 THEN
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

REVOKE ALL ON FUNCTION public.get_daily_plan_free_questions(VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_daily_plan_free_questions(VARCHAR) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_practice_answer(
    p_question_id UUID,
    p_selected_option VARCHAR(10),
    p_source_type VARCHAR(20),
    p_client_answer_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz erisim.';
    END IF;

    IF p_source_type NOT IN ('daily_plan', 'leitner_review') THEN
        RAISE EXCEPTION 'Gecersiz source_type: %', p_source_type;
    END IF;

    IF p_source_type = 'daily_plan' THEN
        SELECT dp.id
        INTO v_plan_id
        FROM public.daily_plans dp
        WHERE dp.user_id = v_user_id
          AND dp.plan_date = CURRENT_DATE
          AND dp.exam_type = COALESCE(
              (SELECT exam_type FROM public.profiles WHERE id = v_user_id),
              'DHBT'
          )
          AND p_question_id = ANY(dp.question_ids)
        LIMIT 1;

        IF v_plan_id IS NULL THEN
            RAISE EXCEPTION 'Bu soru bugunku ucretsiz calisma erisiminde degil.';
        END IF;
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
          AND question_id = p_question_id;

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
        INSERT INTO public.error_notebook
            (user_id, exam_type, question_id, stage, next_review_at)
        VALUES (
            v_user_id,
            COALESCE(
                (SELECT exam_type FROM public.profiles WHERE id = v_user_id),
                'DHBT'
            ),
            p_question_id,
            1,
            NOW() + INTERVAL '1 day'
        )
        ON CONFLICT (user_id, question_id)
        DO UPDATE SET
            stage = 1,
            next_review_at = NOW() + INTERVAL '1 day',
            is_resolved = FALSE,
            consecutive_correct = 0,
            updated_at = NOW();
    END IF;

    IF p_source_type = 'daily_plan' THEN
        UPDATE public.daily_plans
        SET completed_ids = array_append(completed_ids, p_question_id),
            status = CASE
                WHEN cardinality(array_append(completed_ids, p_question_id))
                     >= cardinality(question_ids)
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
                    WHEN last_study_date = CURRENT_DATE - INTERVAL '1 day'
                        THEN streak_days + 1
                    WHEN last_study_date = CURRENT_DATE
                        THEN streak_days
                    ELSE 1
                END,
                last_study_date = CURRENT_DATE
            WHERE id = v_user_id
              AND (last_study_date IS DISTINCT FROM CURRENT_DATE);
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
