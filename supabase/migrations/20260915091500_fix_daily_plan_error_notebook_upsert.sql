-- Fix: submit_practice_answer used ON CONFLICT (user_id, question_id)
-- but error_notebook has no matching UNIQUE/EXCLUSION constraint.
-- Preserve the 10-question daily-plan authorization added previously.
-- Avoid deleting or rewriting historical data.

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

    -- Daily plan answers are allowed only for today's server-authorized
    -- free question_ids (max 10 after the preceding migration).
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

    -- Idempotency: same client_answer_id cannot be reused for another question.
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
        -- Serialize inserts/updates for this user+question pair without
        -- requiring a UNIQUE constraint or deleting any historical row.
        PERFORM pg_advisory_xact_lock(
            hashtextextended(v_user_id::text || ':' || p_question_id::text, 0)
        );

        UPDATE public.error_notebook
        SET stage = 1,
            next_review_at = NOW() + INTERVAL '1 day',
            is_resolved = FALSE,
            consecutive_correct = 0,
            updated_at = NOW(),
            exam_type = COALESCE(
                (SELECT exam_type FROM public.profiles WHERE id = v_user_id),
                'DHBT'
            )
        WHERE user_id = v_user_id
          AND question_id = p_question_id;

        IF NOT FOUND THEN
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
            );
        END IF;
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
