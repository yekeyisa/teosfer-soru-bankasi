-- 0106_fix_daily_plan_exam_filter.sql
-- ONCEKI HATA: generate_daily_plan, question_exam_eligibility tablosunu
-- kontrol etmiyordu; ogrencinin sectigi sinava (DHBT/MBSTS/DKAB/AGS) ait
-- olmayan sorular da gunluk plana karisabiliyordu.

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
    v_rationale TEXT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz erisim.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.daily_plans
        WHERE user_id = v_user_id AND exam_type = p_exam_type AND plan_date = CURRENT_DATE
    ) THEN
        RETURN (
            SELECT jsonb_build_object(
                'question_ids', question_ids,
                'completed_ids', completed_ids,
                'ai_rationale', ai_rationale,
                'status', status,
                'cached', TRUE
            )
            FROM public.daily_plans
            WHERE user_id = v_user_id AND exam_type = p_exam_type AND plan_date = CURRENT_DATE
        );
    END IF;

    SELECT array_agg(question_id), count(*)
    INTO v_error_ids, v_error_count
    FROM (
        SELECT question_id FROM public.error_notebook
        WHERE user_id = v_user_id AND exam_type = p_exam_type
          AND is_resolved = FALSE AND next_review_at <= NOW()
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
          ON qee.question_id = q.id AND qee.exam_type = p_exam_type
        LEFT JOIN public.user_performance up
          ON up.question_id = q.id AND up.user_id = v_user_id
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
          ON qee.question_id = q.id AND qee.exam_type = p_exam_type
        WHERE q.is_active = TRUE
        ORDER BY random() LIMIT 1;
    END IF;

    v_weak_limit := GREATEST(1, 25 - (6 - v_error_count));

    SELECT array_agg(id), count(*) INTO v_weak_ids, v_weak_count
    FROM (
        SELECT q.id FROM public.questions q
        JOIN public.question_exam_eligibility qee
          ON qee.question_id = q.id AND qee.exam_type = p_exam_type
        WHERE q.is_active = TRUE AND q.subject = v_weak_subject
          AND q.id <> ALL(v_error_ids)
          AND q.id NOT IN (
              SELECT question_id FROM public.user_performance
              WHERE user_id = v_user_id AND created_at >= NOW() - INTERVAL '30 days'
          )
        ORDER BY random()
        LIMIT v_weak_limit
    ) sub;
    v_weak_ids := COALESCE(v_weak_ids, '{}');
    v_weak_count := COALESCE(v_weak_count, 0);

    IF v_weak_count < 10 THEN
        SELECT array_cat(v_weak_ids, COALESCE(array_agg(id), '{}')) INTO v_weak_ids
        FROM (
            SELECT q.id FROM public.questions q
            JOIN public.question_exam_eligibility qee
              ON qee.question_id = q.id AND qee.exam_type = p_exam_type
            WHERE q.is_active = TRUE AND q.subject = v_weak_subject
              AND q.id <> ALL(v_error_ids) AND q.id <> ALL(v_weak_ids)
              AND q.id IN (
                  SELECT question_id FROM public.user_performance
                  WHERE user_id = v_user_id AND created_at < NOW() - INTERVAL '45 days'
              )
              AND q.id NOT IN (
                  SELECT question_id FROM public.error_notebook
                  WHERE user_id = v_user_id AND is_resolved = FALSE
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
          ON qee.question_id = q.id AND qee.exam_type = p_exam_type
        LEFT JOIN public.user_performance up
          ON up.question_id = q.id AND up.user_id = v_user_id
         AND up.created_at >= NOW() - INTERVAL '14 days'
        WHERE q.is_active = TRUE
        GROUP BY q.subject
        ORDER BY success_rate DESC
        LIMIT 1
    ) sub;

    SELECT array_agg(id) INTO v_moral_ids
    FROM (
        SELECT q.id FROM public.questions q
        JOIN public.question_exam_eligibility qee
          ON qee.question_id = q.id AND qee.exam_type = p_exam_type
        WHERE q.is_active = TRUE AND q.subject = v_strong_subject
        ORDER BY random() LIMIT 10
    ) sub;
    v_moral_ids := COALESCE(v_moral_ids, '{}');

    v_final_ids := v_error_ids || v_weak_ids || v_moral_ids;

    IF cardinality(v_final_ids) = 0 THEN
        SELECT array_agg(id) INTO v_final_ids
        FROM (
            SELECT q.id FROM public.questions q
            JOIN public.question_exam_eligibility qee
              ON qee.question_id = q.id AND qee.exam_type = p_exam_type
            WHERE q.is_active = TRUE
            ORDER BY random() LIMIT 20
        ) sub;
        v_rationale := format('Bugun %s icin ozel bir zayif brans tespit edilemedi; genel karma bir tekrar hazirladik.', p_exam_type);
    ELSE
        v_rationale := format(
            'Bugun %s (%s) bransina agirlik verdik cunku son 14 gundeki basarin en dusuk bu alanda. Yanina %s aktif hatani ve moralini taze tutmak icin %s bolumunden sorular ekledik.',
            COALESCE(v_weak_subject, 'genel tekrar'), p_exam_type, v_error_count, COALESCE(v_strong_subject, 'karma')
        );
    END IF;

    IF cardinality(v_final_ids) = 0 THEN
        RETURN jsonb_build_object(
            'question_ids', '{}'::UUID[],
            'completed_ids', '{}'::UUID[],
            'ai_rationale', format('%s sinavi icin sistemde henuz aktif soru bulunamadi.', p_exam_type),
            'status', 'pending',
            'cached', FALSE,
            'no_questions_available', TRUE
        );
    END IF;

    INSERT INTO public.daily_plans
        (user_id, exam_type, plan_date, question_ids, completed_ids, total_duration_minutes, ai_rationale, status)
    VALUES
        (v_user_id, p_exam_type, CURRENT_DATE, v_final_ids, '{}',
         COALESCE((SELECT daily_minutes_target FROM public.profiles WHERE id = v_user_id), 40),
         v_rationale, 'pending');

    RETURN jsonb_build_object(
        'question_ids', v_final_ids,
        'completed_ids', '{}'::UUID[],
        'ai_rationale', v_rationale,
        'status', 'pending',
        'cached', FALSE,
        'no_questions_available', FALSE
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_daily_plan(VARCHAR) TO authenticated;
