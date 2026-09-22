-- 0104_submit_practice_answer.sql
-- Formal test_sessions dışındaki (Günlük Plan, Hata Defteri Tekrarı)
-- cevaplar için. Mevcut save_question_answer'a DOKUNULMAZ.

CREATE OR REPLACE FUNCTION public.submit_practice_answer(
    p_question_id UUID,
    p_selected_option VARCHAR(10),
    p_source_type VARCHAR(20),        -- 'daily_plan' | 'leitner_review'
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
    v_already BOOLEAN;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz erişim.';
    END IF;

    IF p_source_type NOT IN ('daily_plan', 'leitner_review') THEN
        RAISE EXCEPTION 'Geçersiz source_type: %', p_source_type;
    END IF;

    -- Idempotency kontrolü: aynı client_answer_id iki kez işlenemez
    SELECT EXISTS (
        SELECT 1 FROM public.user_performance
        WHERE user_id = v_user_id AND client_answer_id = p_client_answer_id
    ) INTO v_already;

    IF v_already THEN
        SELECT is_correct INTO v_is_correct
        FROM public.user_performance
        WHERE user_id = v_user_id AND client_answer_id = p_client_answer_id;

        SELECT correct_answer, explanation INTO v_correct_answer, v_explanation
        FROM public.questions WHERE id = p_question_id;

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
        RAISE EXCEPTION 'Soru bulunamadı.';
    END IF;

    v_is_correct := (p_selected_option = v_correct_answer);

    INSERT INTO public.user_performance
        (user_id, question_id, is_correct, topic_name, source_type, client_answer_id, created_at)
    VALUES
        (v_user_id, p_question_id, v_is_correct, v_subject, p_source_type, p_client_answer_id, NOW());

    -- Leitner state güncellemesi (server NOW() bazlı, client zamanına güvenilmez)
    IF v_is_correct THEN
        SELECT stage INTO v_stage
        FROM public.error_notebook
        WHERE user_id = v_user_id AND question_id = p_question_id;

        IF FOUND THEN
            IF v_stage = 1 THEN
                UPDATE public.error_notebook
                SET stage = 2, next_review_at = NOW() + INTERVAL '3 days',
                    consecutive_correct = consecutive_correct + 1, updated_at = NOW()
                WHERE user_id = v_user_id AND question_id = p_question_id;
            ELSIF v_stage = 2 THEN
                UPDATE public.error_notebook
                SET stage = 3, next_review_at = NOW() + INTERVAL '7 days',
                    consecutive_correct = consecutive_correct + 1, updated_at = NOW()
                WHERE user_id = v_user_id AND question_id = p_question_id;
            ELSIF v_stage = 3 THEN
                UPDATE public.error_notebook
                SET is_resolved = TRUE, updated_at = NOW()
                WHERE user_id = v_user_id AND question_id = p_question_id;
            END IF;
        END IF;
        -- Not: v_stage bulunamadıysa (soru zaten error_notebook'ta yoksa) hiçbir şey yapılmaz.
        -- Bu normaldir: daily_plan'daki "moral kotası" sorularının çoğu zaten error_notebook'ta değildir.
    ELSE
        INSERT INTO public.error_notebook (user_id, exam_type, question_id, stage, next_review_at)
        VALUES (
            v_user_id,
            COALESCE((SELECT target_exam FROM public.profiles WHERE id = v_user_id), 'DHBT'),
            p_question_id, 1, NOW() + INTERVAL '1 day'
        )
        ON CONFLICT (user_id, question_id)
        DO UPDATE SET stage = 1, next_review_at = NOW() + INTERVAL '1 day',
                      is_resolved = FALSE, consecutive_correct = 0, updated_at = NOW();
    END IF;

    -- daily_plan kaynaklıysa bugünün planını güncelle
    IF p_source_type = 'daily_plan' THEN
        UPDATE public.daily_plans
        SET completed_ids = array_append(completed_ids, p_question_id),
            status = CASE
                WHEN cardinality(array_append(completed_ids, p_question_id)) >= cardinality(question_ids)
                THEN 'completed'
                ELSE 'in_progress'
            END
        WHERE user_id = v_user_id
          AND plan_date = CURRENT_DATE
          AND p_question_id = ANY(question_ids)
          AND NOT (p_question_id = ANY(completed_ids));

        -- Plan bu cevapla tam tamamlandıysa streak'i güncelle (günde yalnızca 1 kez artar)
        IF EXISTS (
            SELECT 1 FROM public.daily_plans
            WHERE user_id = v_user_id AND plan_date = CURRENT_DATE AND status = 'completed'
        ) THEN
            UPDATE public.profiles
            SET streak_days = CASE
                    WHEN last_study_date = CURRENT_DATE - INTERVAL '1 day' THEN streak_days + 1
                    WHEN last_study_date = CURRENT_DATE THEN streak_days -- aynı gün tekrar tetiklenmesin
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

GRANT EXECUTE ON FUNCTION public.submit_practice_answer(UUID, VARCHAR, VARCHAR, UUID) TO authenticated;
