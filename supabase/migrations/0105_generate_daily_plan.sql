-- 0105_generate_daily_plan.sql
-- Deterministik günlük reçete motoru. questions.subject / exam_type ile uyumlu.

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
        RAISE EXCEPTION 'Yetkisiz erişim.';
    END IF;

    -- Bugün için zaten plan varsa onu döndür (tekrar üretme, maliyet sıfır)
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

    -- KURAL 1: Hata kotası — en çok geciken önce, maksimum 6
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

    -- KURAL 2/3: En zayıf branşı bul (son 14 gün başarı oranı en düşük)
    SELECT subject INTO v_weak_subject
    FROM (
        SELECT q.subject,
               COALESCE(AVG(CASE WHEN up.is_correct THEN 100 ELSE 0 END), 0) AS success_rate
        FROM public.questions q
        LEFT JOIN public.user_performance up
          ON up.question_id = q.id AND up.user_id = v_user_id
         AND up.created_at >= NOW() - INTERVAL '14 days'
        WHERE q.is_active = TRUE
        GROUP BY q.subject
        ORDER BY success_rate ASC
        LIMIT 1
    ) sub;

    -- Fallback: hiç soru/performans verisi yoksa (yeni kullanıcı) rastgele bir branş seç
    IF v_weak_subject IS NULL THEN
        SELECT subject INTO v_weak_subject FROM public.questions
        WHERE is_active = TRUE ORDER BY random() LIMIT 1;
    END IF;

    -- Hata kotası dolmadıysa (6'dan az), kalanı zayıf branşa aktar (Dinamik Fallback)
    v_weak_limit := GREATEST(1, 25 - (6 - v_error_count));

    SELECT array_agg(id), count(*) INTO v_weak_ids, v_weak_count
    FROM (
        SELECT q.id FROM public.questions q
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

    -- Tükenme Kalkanı: havuz yetersizse (10'dan az), 45+ gün önce çözülmüşlere düş
    IF v_weak_count < 10 THEN
        SELECT array_cat(v_weak_ids, COALESCE(array_agg(id), '{}')) INTO v_weak_ids
        FROM (
            SELECT q.id FROM public.questions q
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

    -- KURAL 4: Moral kotası — en güçlü branştan 10 soru
    SELECT subject INTO v_strong_subject
    FROM (
        SELECT q.subject,
               COALESCE(AVG(CASE WHEN up.is_correct THEN 100 ELSE 0 END), 0) AS success_rate
        FROM public.questions q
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
        SELECT id FROM public.questions
        WHERE is_active = TRUE AND subject = v_strong_subject
        ORDER BY random() LIMIT 10
    ) sub;
    v_moral_ids := COALESCE(v_moral_ids, '{}');

    v_final_ids := v_error_ids || v_weak_ids || v_moral_ids;

    -- Son güvenlik: havuz tamamen boşsa (yeni/küçük sınav türü) kilitlenme yerine
    -- genel havuzdan rastgele 20 soru ile devam et.
    IF cardinality(v_final_ids) = 0 THEN
        SELECT array_agg(id) INTO v_final_ids
        FROM (SELECT id FROM public.questions WHERE is_active = TRUE ORDER BY random() LIMIT 20) sub;
        v_rationale := 'Bugün için özel bir zayıf branş tespit edilemedi; genel karma bir tekrar hazırladık.';
    ELSE
        v_rationale := format(
            'Bugün %s branşına ağırlık verdik çünkü son 14 gündeki başarın en düşük bu alanda. Yanına %s aktif hatanı ve moralini taze tutmak için %s bölümünden sorular ekledik.',
            COALESCE(v_weak_subject, 'genel tekrar'), v_error_count, COALESCE(v_strong_subject, 'karma')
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
        'cached', FALSE
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_daily_plan(VARCHAR) TO authenticated;
