-- TEOSFER: Günlük seri otoritesi, ödül akışı ve profil yetkileri
-- Bu migration mevcut Günlük 10 / AI Koç ortak plan akışını korur.

-- ---------------------------------------------------------------------------
-- 1. İstemci, sunucu otoriteli seri alanlarını doğrudan değiştiremesin.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_profile_authority_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.credits := 10;
      NEW.is_premium := FALSE;
      NEW.avatar_url := NULL;
      NEW.duel_lives := 5;
      NEW.duel_rating := 1000;
      NEW.duel_wins := 0;
      NEW.duel_draws := 0;
      NEW.duel_losses := 0;
      NEW.streak_days := 0;
      NEW.last_study_date := NULL;

      IF LOWER(BTRIM(COALESCE(NEW.role::TEXT, ''))) = 'admin' THEN
        RAISE EXCEPTION
          'profile role yalnızca sunucu yetkili akışından atanabilir';
      END IF;

    ELSIF NEW.credits IS DISTINCT FROM OLD.credits
       OR NEW.is_premium IS DISTINCT FROM OLD.is_premium
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url
       OR NEW.duel_lives IS DISTINCT FROM OLD.duel_lives
       OR NEW.duel_rating IS DISTINCT FROM OLD.duel_rating
       OR NEW.duel_wins IS DISTINCT FROM OLD.duel_wins
       OR NEW.duel_draws IS DISTINCT FROM OLD.duel_draws
       OR NEW.duel_losses IS DISTINCT FROM OLD.duel_losses
       OR NEW.streak_days IS DISTINCT FROM OLD.streak_days
       OR NEW.last_study_date IS DISTINCT FROM OLD.last_study_date THEN
      RAISE EXCEPTION
        'server-authoritative profile alanları yalnızca sunucu yetkili akışından değiştirilebilir';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 2. Seri ve ödül için tek otorite.
--    Fonksiyon yalnızca bugünkü ortak günlük plan tamamlandıysa işlem yapar.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.complete_daily_10_streak(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_authenticated_user UUID := auth.uid();
  v_today DATE;
  v_yesterday DATE;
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

  v_today := (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE;
  v_yesterday := v_today - 1;

  IF NOT EXISTS (
    SELECT 1
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp
      ON dp.id = b.plan_id
    WHERE b.user_id = p_user_id
      AND b.plan_date = v_today
      AND dp.user_id = p_user_id
      AND dp.plan_date = v_today
      AND dp.status = 'completed'
      AND cardinality(COALESCE(dp.question_ids, '{}'::UUID[])) > 0
      AND cardinality(COALESCE(dp.completed_ids, '{}'::UUID[]))
          >= cardinality(COALESCE(dp.question_ids, '{}'::UUID[]))
  ) THEN
    RAISE EXCEPTION 'Bugunun gunluk plani tamamlanmadi.'
      USING ERRCODE = '23514';
  END IF;

  SELECT
    COALESCE(streak_days, 0),
    last_study_date,
    COALESCE(credits, 0)
  INTO
    v_current_streak,
    v_last_study_date,
    v_new_balance
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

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

  UPDATE public.profiles
  SET
    streak_days = v_new_streak,
    last_study_date = v_today,
    credits = COALESCE(credits, 0) + v_reward,
    updated_at = NOW()
  WHERE id = p_user_id
  RETURNING credits INTO v_new_balance;

  IF v_reward > 0 THEN
    INSERT INTO public.credit_transactions (
      user_id,
      amount,
      balance_after,
      transaction_type,
      description
    ) VALUES (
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

-- İç yardımcı dışarıdan çağrılamaz. SECURITY DEFINER üst fonksiyonları sahibi
-- üzerinden çağırmaya devam eder.
REVOKE ALL ON FUNCTION public.complete_daily_10_streak(uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.complete_daily_10_streak(uuid)
TO service_role;

-- ---------------------------------------------------------------------------
-- 3. Cevap motoru plan tamamlanınca merkezi seri fonksiyonunu çağırır.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.submit_practice_answer(
  p_question_id uuid,
  p_selected_option character varying,
  p_source_type character varying,
  p_client_answer_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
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
    SELECT dp.id, UPPER(BTRIM(dp.exam_type))
    INTO v_plan_id, v_answer_exam_type
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp ON dp.id = b.plan_id
    WHERE b.user_id = v_user_id
      AND b.plan_date = v_day
      AND p_question_id = ANY(dp.question_ids)
    LIMIT 1
    FOR UPDATE OF dp;

    IF v_plan_id IS NULL THEN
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
    user_id, question_id, is_correct, topic_name,
    source_type, client_answer_id, exam_type, created_at
  ) VALUES (
    v_user_id, p_question_id, v_is_correct, v_subject,
    p_source_type, p_client_answer_id, v_answer_exam_type, NOW()
  );

  IF p_source_type = 'daily_plan' THEN
    IF v_is_correct THEN
      PERFORM public.transition_error_notebook_internal(
        v_user_id, v_answer_exam_type, p_question_id, 'DUE_REVIEW_CORRECT'
      );
    ELSE
      PERFORM public.transition_error_notebook_internal(
        v_user_id, v_answer_exam_type, p_question_id, 'EXTERNAL_WRONG'
      );
    END IF;
  ELSE
    IF v_is_correct THEN
      PERFORM public.transition_error_notebook_internal(
        v_user_id, v_answer_exam_type, p_question_id, 'LEITNER_CORRECT'
      );
    ELSE
      PERFORM public.transition_error_notebook_internal(
        v_user_id, v_answer_exam_type, p_question_id, 'LEITNER_WRONG'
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

REVOKE ALL ON FUNCTION public.submit_practice_answer(
  uuid, character varying, character varying, uuid
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.submit_practice_answer(
  uuid, character varying, character varying, uuid
)
TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Profiles tablosundaki gereksiz istemci yetkilerini kaldır.
--    SELECT ve authenticated UPDATE mevcut uygulama akışı için korunur;
--    sunucu otoriteli kolonları yukarıdaki trigger korur.
-- ---------------------------------------------------------------------------

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
ON TABLE public.profiles
FROM anon;

REVOKE INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER
ON TABLE public.profiles
FROM authenticated;

-- ---------------------------------------------------------------------------
-- 5. Açıklamalar
-- ---------------------------------------------------------------------------

COMMENT ON FUNCTION public.complete_daily_10_streak(uuid) IS
  'Tamamlanmış ortak günlük plan için İstanbul gününe göre seriyi ve eşik ödülünü bir kez işler. Doğrudan istemci çağrısına kapalıdır.';

COMMENT ON COLUMN public.profiles.streak_days IS
  'Sunucu otoriteli ardışık tamamlanmış günlük plan sayısı. İstemci doğrudan değiştiremez.';

COMMENT ON COLUMN public.profiles.last_study_date IS
  'Seri hesabında kullanılan son tamamlanmış günlük planın Europe/Istanbul tarihidir. İstemci doğrudan değiştiremez.';