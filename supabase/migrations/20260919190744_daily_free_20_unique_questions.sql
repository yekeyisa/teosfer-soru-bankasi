-- TEOSFER
-- Daily 10 + AI Coach = 20 distinct free questions per Europe/Istanbul day.
--
-- Invariants for newly-created daily sets:
--   |Daily10| = 10
--   |AICoachFree| = 10
--   Daily10 ∩ AICoachFree = ∅
--   |Daily10 ∪ AICoachFree| = 20
--
-- Compatibility:
-- - No destructive DDL/DML.
-- - Existing same-day persisted sets/plans are not rewritten.
-- - Existing answers/history remain intact.
-- - The existing shared daily scope resolver remains the transaction-level
--   serialization authority for Daily 10 and AI Coach first-use races.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_or_create_daily_10_set()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_day DATE;
  v_profile_exam_type VARCHAR(20);
  v_exam_type VARCHAR(20);
  v_question_ids UUID[];
  v_ai_free_ids UUID[] := '{}'::UUID[];
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum acmaniz gerekiyor.';
  END IF;

  PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
  v_day := CURRENT_DATE;

  /*
   * This resolver takes the shared transaction-level advisory lock for
   * (user, Istanbul day). The lock remains held until this outer RPC
   * commits/rolls back, so Daily 10 and AI Coach creation are serialized.
   */
  v_exam_type := public.resolve_daily_free_scope_for_user(
    v_user_id,
    v_day
  );

  SELECT UPPER(BTRIM(p.exam_type))
  INTO v_profile_exam_type
  FROM public.profiles p
  WHERE p.id = v_user_id;

  IF v_profile_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    v_profile_exam_type := v_exam_type;
  END IF;

  /*
   * Idempotency / compatibility first:
   * If today's Daily 10 already exists, return it unchanged.
   */
  SELECT d10.question_ids
  INTO v_question_ids
  FROM public.daily_10_sets d10
  WHERE d10.user_id = v_user_id
    AND d10.day_date = v_day
    AND UPPER(BTRIM(d10.exam_type)) = v_exam_type;

  IF v_question_ids IS NULL THEN
    /*
     * If AI Coach was created first, its persisted question_ids are exactly
     * the free AI Coach set. Exclude them from Daily 10.
     */
    SELECT COALESCE(dp.question_ids, '{}'::UUID[])
    INTO v_ai_free_ids
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp
      ON dp.id = b.plan_id
    WHERE b.user_id = v_user_id
      AND b.plan_date = v_day
      AND dp.user_id = v_user_id
      AND dp.plan_date = v_day
      AND UPPER(BTRIM(dp.exam_type)) = v_exam_type
    LIMIT 1;

    v_ai_free_ids := COALESCE(
      v_ai_free_ids,
      '{}'::UUID[]
    );

    SELECT array_agg(
      picked.id
      ORDER BY picked.daily_rank, picked.id
    )
    INTO v_question_ids
    FROM (
      SELECT
        q.id,
        encode(
          extensions.digest(
            v_day::TEXT || ':' || q.id::TEXT,
            'sha256'
          ),
          'hex'
        ) AS daily_rank
      FROM public.questions q
      WHERE q.is_active = TRUE
        AND q.id <> ALL(v_ai_free_ids)
        AND EXISTS (
          SELECT 1
          FROM public.question_exam_eligibility qee
          WHERE qee.question_id = q.id
            AND UPPER(BTRIM(qee.exam_type)) = v_exam_type
        )
      ORDER BY
        encode(
          extensions.digest(
            v_day::TEXT || ':' || q.id::TEXT,
            'sha256'
          ),
          'hex'
        ),
        q.id
      LIMIT 10
    ) AS picked;

    /*
     * Fail closed. Never duplicate questions just to reach ten.
     */
    IF COALESCE(cardinality(v_question_ids), 0) <> 10 THEN
      RAISE EXCEPTION
        'Gunluk 10 icin % sinavinda AI Koc sorularindan farkli 10 uygun aktif soru bulunmuyor.',
        v_exam_type;
    END IF;

    IF (
      SELECT COUNT(DISTINCT x)
      FROM unnest(v_question_ids) AS u(x)
    ) <> 10 THEN
      RAISE EXCEPTION
        'Gunluk 10 soru seti 10 benzersiz soru icermiyor.';
    END IF;

    INSERT INTO public.daily_10_sets (
      user_id,
      day_date,
      exam_type,
      question_ids
    )
    VALUES (
      v_user_id,
      v_day,
      v_exam_type,
      v_question_ids
    );
  END IF;

  RETURN jsonb_build_object(
    'day_date', v_day,
    'exam_type', v_exam_type,
    'profile_exam_type', v_profile_exam_type,
    'scope_locked', v_exam_type <> v_profile_exam_type,
    'question_ids', v_question_ids
  );
END;
$function$;


CREATE OR REPLACE FUNCTION public.generate_daily_plan(
  p_exam_type character varying
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_today DATE :=
    (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE;
  v_tomorrow_start TIMESTAMPTZ :=
    (
      (
        (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE + 1
      )::TIMESTAMP AT TIME ZONE 'Europe/Istanbul'
    );

  v_daily_10_ids UUID[] := '{}'::UUID[];

  v_error_ids UUID[];
  v_error_count INT;

  v_weak_subject VARCHAR(64);
  v_weak_ids UUID[];
  v_weak_count INT;
  v_weak_limit INT;

  v_strong_subject VARCHAR(64);
  v_moral_ids UUID[];

  v_final_ids UUID[];
  v_fill_ids UUID[];

  v_free_ids UUID[];
  v_locked_ids UUID[];

  v_rationale TEXT;
  v_plan_id UUID;
  v_total_count INT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Yetkisiz erisim.';
  END IF;

  /*
   * Compatibility / idempotency:
   * A plan already persisted for this user+exam+day is returned untouched.
   */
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
        'no_questions_available',
          cardinality(dp.question_ids) = 0,
        'total_question_count',
          COALESCE(
            dlq.total_question_count,
            cardinality(dp.question_ids)
          ),
        'free_question_limit',
          cardinality(dp.question_ids),
        'locked_question_count',
          GREATEST(
            COALESCE(
              dlq.total_question_count,
              cardinality(dp.question_ids)
            ) - cardinality(dp.question_ids),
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

  /*
   * If Daily 10 was created first, exclude all ten persisted IDs.
   * The outer get_or_create_global_daily_plan() still owns the shared
   * transaction-level daily scope lock while this function runs.
   */
  SELECT COALESCE(d10.question_ids, '{}'::UUID[])
  INTO v_daily_10_ids
  FROM public.daily_10_sets d10
  WHERE d10.user_id = v_user_id
    AND d10.day_date = v_today
    AND UPPER(BTRIM(d10.exam_type)) =
        UPPER(BTRIM(p_exam_type))
  LIMIT 1;

  v_daily_10_ids := COALESCE(
    v_daily_10_ids,
    '{}'::UUID[]
  );

  /*
   * Error-notebook questions remain first priority, but only active,
   * exam-eligible questions may enter today's free plan.
   */
  SELECT
    array_agg(
      picked.question_id
      ORDER BY picked.next_review_at, picked.question_id
    ),
    count(*)
  INTO
    v_error_ids,
    v_error_count
  FROM (
    SELECT
      en.question_id,
      en.next_review_at
    FROM public.error_notebook en
    JOIN public.questions q
      ON q.id = en.question_id
     AND q.is_active = TRUE
    WHERE en.user_id = v_user_id
      AND UPPER(BTRIM(en.exam_type)) =
          UPPER(BTRIM(p_exam_type))
      AND en.is_resolved = FALSE
      AND en.next_review_at < v_tomorrow_start
      AND en.question_id <> ALL(v_daily_10_ids)
      AND EXISTS (
        SELECT 1
        FROM public.question_exam_eligibility qee
        WHERE qee.question_id = en.question_id
          AND UPPER(BTRIM(qee.exam_type)) =
              UPPER(BTRIM(p_exam_type))
      )
    ORDER BY en.next_review_at ASC, en.question_id ASC
    LIMIT 6
  ) AS picked;

  v_error_ids := COALESCE(
    v_error_ids,
    '{}'::UUID[]
  );
  v_error_count := COALESCE(
    v_error_count,
    0
  );

  SELECT subject
  INTO v_weak_subject
  FROM (
    SELECT
      q.subject,
      COALESCE(
        AVG(
          CASE
            WHEN up.is_correct THEN 100
            ELSE 0
          END
        ),
        0
      ) AS success_rate
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND UPPER(BTRIM(qee.exam_type)) =
         UPPER(BTRIM(p_exam_type))
    LEFT JOIN public.user_performance up
      ON up.question_id = q.id
     AND up.user_id = v_user_id
     AND up.created_at >= NOW() - INTERVAL '14 days'
    WHERE q.is_active = TRUE
    GROUP BY q.subject
    ORDER BY success_rate ASC, q.subject ASC
    LIMIT 1
  ) sub;

  IF v_weak_subject IS NULL THEN
    SELECT q.subject
    INTO v_weak_subject
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND UPPER(BTRIM(qee.exam_type)) =
         UPPER(BTRIM(p_exam_type))
    WHERE q.is_active = TRUE
      AND q.id <> ALL(v_daily_10_ids)
    ORDER BY random()
    LIMIT 1;
  END IF;

  v_weak_limit :=
    GREATEST(
      1,
      25 - (6 - v_error_count)
    );

  SELECT
    array_agg(picked.id),
    count(*)
  INTO
    v_weak_ids,
    v_weak_count
  FROM (
    SELECT q.id
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND UPPER(BTRIM(qee.exam_type)) =
         UPPER(BTRIM(p_exam_type))
    WHERE q.is_active = TRUE
      AND q.subject = v_weak_subject
      AND q.id <> ALL(v_daily_10_ids)
      AND q.id <> ALL(v_error_ids)
      AND q.id NOT IN (
        SELECT up.question_id
        FROM public.user_performance up
        WHERE up.user_id = v_user_id
          AND up.created_at >= NOW() - INTERVAL '30 days'
      )
    ORDER BY random()
    LIMIT v_weak_limit
  ) AS picked;

  v_weak_ids := COALESCE(
    v_weak_ids,
    '{}'::UUID[]
  );
  v_weak_count := COALESCE(
    v_weak_count,
    0
  );

  IF v_weak_count < 10 THEN
    SELECT array_cat(
      v_weak_ids,
      COALESCE(array_agg(picked.id), '{}'::UUID[])
    )
    INTO v_weak_ids
    FROM (
      SELECT q.id
      FROM public.questions q
      JOIN public.question_exam_eligibility qee
        ON qee.question_id = q.id
       AND UPPER(BTRIM(qee.exam_type)) =
           UPPER(BTRIM(p_exam_type))
      WHERE q.is_active = TRUE
        AND q.subject = v_weak_subject
        AND q.id <> ALL(v_daily_10_ids)
        AND q.id <> ALL(v_error_ids)
        AND q.id <> ALL(v_weak_ids)
        AND q.id IN (
          SELECT up.question_id
          FROM public.user_performance up
          WHERE up.user_id = v_user_id
            AND up.created_at < NOW() - INTERVAL '45 days'
        )
        AND q.id NOT IN (
          SELECT en.question_id
          FROM public.error_notebook en
          WHERE en.user_id = v_user_id
            AND en.is_resolved = FALSE
        )
      ORDER BY random()
      LIMIT (10 - v_weak_count)
    ) AS picked;
  END IF;

  v_weak_ids := COALESCE(
    v_weak_ids,
    '{}'::UUID[]
  );

  SELECT subject
  INTO v_strong_subject
  FROM (
    SELECT
      q.subject,
      COALESCE(
        AVG(
          CASE
            WHEN up.is_correct THEN 100
            ELSE 0
          END
        ),
        0
      ) AS success_rate
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND UPPER(BTRIM(qee.exam_type)) =
         UPPER(BTRIM(p_exam_type))
    LEFT JOIN public.user_performance up
      ON up.question_id = q.id
     AND up.user_id = v_user_id
     AND up.created_at >= NOW() - INTERVAL '14 days'
    WHERE q.is_active = TRUE
    GROUP BY q.subject
    ORDER BY success_rate DESC, q.subject ASC
    LIMIT 1
  ) sub;

  /*
   * Moral questions may not repeat Daily 10, error or weak-branch IDs.
   */
  SELECT array_agg(picked.id)
  INTO v_moral_ids
  FROM (
    SELECT q.id
    FROM public.questions q
    JOIN public.question_exam_eligibility qee
      ON qee.question_id = q.id
     AND UPPER(BTRIM(qee.exam_type)) =
         UPPER(BTRIM(p_exam_type))
    WHERE q.is_active = TRUE
      AND q.subject = v_strong_subject
      AND q.id <> ALL(v_daily_10_ids)
      AND q.id <> ALL(v_error_ids)
      AND q.id <> ALL(v_weak_ids)
    ORDER BY random()
    LIMIT 10
  ) AS picked;

  v_moral_ids := COALESCE(
    v_moral_ids,
    '{}'::UUID[]
  );

  v_final_ids :=
    v_error_ids ||
    v_weak_ids ||
    v_moral_ids;

  IF cardinality(v_final_ids) = 0 THEN
    SELECT array_agg(picked.id)
    INTO v_final_ids
    FROM (
      SELECT q.id
      FROM public.questions q
      JOIN public.question_exam_eligibility qee
        ON qee.question_id = q.id
       AND UPPER(BTRIM(qee.exam_type)) =
           UPPER(BTRIM(p_exam_type))
      WHERE q.is_active = TRUE
        AND q.id <> ALL(v_daily_10_ids)
      ORDER BY random()
      LIMIT 20
    ) AS picked;

    v_final_ids := COALESCE(
      v_final_ids,
      '{}'::UUID[]
    );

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

  /*
   * Defensive de-duplication that preserves first-occurrence order:
   * error questions remain before weak-branch questions, which remain
   * before moral/filler questions.
   */
  SELECT COALESCE(
    array_agg(d.id ORDER BY d.first_ord),
    '{}'::UUID[]
  )
  INTO v_final_ids
  FROM (
    SELECT
      u.id,
      MIN(u.ord) AS first_ord
    FROM unnest(
      COALESCE(v_final_ids, '{}'::UUID[])
    ) WITH ORDINALITY AS u(id, ord)
    GROUP BY u.id
  ) AS d;

  /*
   * If the personalized pools still contain fewer than ten unique items,
   * fill only from active, exam-eligible questions that are in neither
   * Daily 10 nor the already selected AI Coach list.
   */
  IF cardinality(v_final_ids) < 10 THEN
    SELECT COALESCE(
      array_agg(f.id ORDER BY f.fill_order, f.id),
      '{}'::UUID[]
    )
    INTO v_fill_ids
    FROM (
      SELECT
        q.id,
        random() AS fill_order
      FROM public.questions q
      JOIN public.question_exam_eligibility qee
        ON qee.question_id = q.id
       AND UPPER(BTRIM(qee.exam_type)) =
           UPPER(BTRIM(p_exam_type))
      WHERE q.is_active = TRUE
        AND q.id <> ALL(v_daily_10_ids)
        AND q.id <> ALL(v_final_ids)
      ORDER BY fill_order, q.id
      LIMIT (10 - cardinality(v_final_ids))
    ) AS f;

    v_final_ids :=
      v_final_ids ||
      COALESCE(v_fill_ids, '{}'::UUID[]);
  END IF;

  /*
   * Exact free-set invariant. No duplicate padding.
   */
  IF cardinality(v_final_ids) < 10 THEN
    RAISE EXCEPTION
      'AI Koc icin % sinavinda Gunluk 10 sorularindan farkli 10 uygun aktif soru bulunmuyor.',
      p_exam_type;
  END IF;

  IF (
    SELECT COUNT(DISTINCT x)
    FROM unnest(v_final_ids[1:10]) AS u(x)
  ) <> 10 THEN
    RAISE EXCEPTION
      'AI Koc ucretsiz soru seti 10 benzersiz soru icermiyor.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(v_final_ids[1:10]) AS ai(question_id)
    JOIN unnest(v_daily_10_ids) AS d10(question_id)
      USING (question_id)
  ) THEN
    RAISE EXCEPTION
      'AI Koc ve Gunluk 10 ucretsiz soru setleri birbiriyle cakisiyor.';
  END IF;

  v_total_count :=
    cardinality(v_final_ids);

  v_free_ids :=
    v_final_ids[1:10];

  v_locked_ids :=
    CASE
      WHEN v_total_count > 10
        THEN v_final_ids[11:v_total_count]
      ELSE '{}'::UUID[]
    END;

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
    p_exam_type,
    v_today,
    v_free_ids,
    '{}',
    COALESCE(
      (
        SELECT daily_minutes_target
        FROM public.profiles
        WHERE id = v_user_id
      ),
      40
    ),
    v_rationale,
    'pending'
  )
  RETURNING id
  INTO v_plan_id;

  INSERT INTO public.daily_plan_locked_questions (
    plan_id,
    question_ids,
    completed_ids,
    total_question_count
  )
  VALUES (
    v_plan_id,
    v_locked_ids,
    '{}'::UUID[],
    v_total_count
  );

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
$function$;


/*
 * Reassert the existing execution boundary:
 * - direct generate_daily_plan execution is not a client API;
 * - authenticated clients use get_or_create_global_daily_plan().
 */
REVOKE ALL
ON FUNCTION public.generate_daily_plan(character varying)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.generate_daily_plan(character varying)
TO service_role;

REVOKE ALL
ON FUNCTION public.get_or_create_daily_10_set()
FROM PUBLIC, anon;

GRANT EXECUTE
ON FUNCTION public.get_or_create_daily_10_set()
TO authenticated, service_role;

COMMIT;
