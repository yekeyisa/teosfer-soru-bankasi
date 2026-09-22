-- TEOSFER daily free-access authority completion.
-- Additive hardening only: preserve historical Daily 10 / AI Coach rows.
-- One authenticated user + one Europe/Istanbul calendar day => one immutable
-- exam scope shared by Daily 10 and the free AI Coach plan.

-- ---------------------------------------------------------------------------
-- 1. Backfill/validate the shared scope before adding cross-table invariants.
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF to_regprocedure('extensions.digest(text,text)') IS NULL THEN
    RAISE EXCEPTION 'pgcrypto digest(text,text) is required for deterministic Daily 10 selection';
  END IF;
END;
$$;

INSERT INTO public.daily_free_access_scopes (user_id, access_date, exam_type)
SELECT d10.user_id, d10.day_date, UPPER(BTRIM(d10.exam_type))
FROM public.daily_10_sets d10
ON CONFLICT (user_id, access_date) DO NOTHING;

INSERT INTO public.daily_free_access_scopes (user_id, access_date, exam_type)
SELECT b.user_id, b.plan_date, UPPER(BTRIM(dp.exam_type))
FROM public.daily_plan_day_bindings b
JOIN public.daily_plans dp ON dp.id = b.plan_id
ON CONFLICT (user_id, access_date) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.daily_10_sets d10
    LEFT JOIN public.daily_free_access_scopes s
      ON s.user_id = d10.user_id
     AND s.access_date = d10.day_date
     AND s.exam_type = UPPER(BTRIM(d10.exam_type))
    WHERE s.user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'daily_10_sets contains a row that conflicts with the shared daily scope';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp ON dp.id = b.plan_id
    LEFT JOIN public.daily_free_access_scopes s
      ON s.user_id = b.user_id
     AND s.access_date = b.plan_date
     AND s.exam_type = UPPER(BTRIM(dp.exam_type))
    WHERE dp.user_id IS DISTINCT FROM b.user_id
       OR dp.plan_date IS DISTINCT FROM b.plan_date
       OR s.user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'daily_plan_day_bindings contains a row that conflicts with plan ownership/date/scope';
  END IF;
END;
$$;

-- The existing PK (user_id, access_date) is the authority. This redundant
-- UNIQUE key lets PostgreSQL enforce the Daily 10 -> scope exam relationship
-- with a composite foreign key as well.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.conrelid = 'public.daily_free_access_scopes'::regclass
      AND c.conname = 'daily_free_access_scopes_user_date_exam_unique'
  ) THEN
    ALTER TABLE public.daily_free_access_scopes
      ADD CONSTRAINT daily_free_access_scopes_user_date_exam_unique
      UNIQUE (user_id, access_date, exam_type);
  END IF;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.conrelid = 'public.daily_10_sets'::regclass
      AND c.conname = 'daily_10_sets_scope_fkey'
  ) THEN
    ALTER TABLE public.daily_10_sets
      ADD CONSTRAINT daily_10_sets_scope_fkey
      FOREIGN KEY (user_id, day_date, exam_type)
      REFERENCES public.daily_free_access_scopes (user_id, access_date, exam_type)
      ON DELETE CASCADE;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Scope/binding guards: scope identity is immutable and every authoritative
--    AI Coach day binding must match its plan owner/date and the shared scope.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_daily_free_access_scope_identity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.access_date IS DISTINCT FROM OLD.access_date
     OR NEW.exam_type IS DISTINCT FROM OLD.exam_type THEN
    RAISE EXCEPTION 'Gunluk ucretsiz erisim kapsami olustuktan sonra degistirilemez.';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.daily_free_access_scopes'::regclass
      AND t.tgname = 'daily_free_access_scope_identity_guard'
      AND NOT t.tgisinternal
  ) THEN
    CREATE TRIGGER daily_free_access_scope_identity_guard
      BEFORE UPDATE OF user_id, access_date, exam_type
      ON public.daily_free_access_scopes
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_daily_free_access_scope_identity();
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_daily_plan_day_binding_scope()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plan_user_id UUID;
  v_plan_date DATE;
  v_plan_exam_type VARCHAR(20);
BEGIN
  SELECT dp.user_id, dp.plan_date, UPPER(BTRIM(dp.exam_type))
  INTO v_plan_user_id, v_plan_date, v_plan_exam_type
  FROM public.daily_plans dp
  WHERE dp.id = NEW.plan_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Gunluk AI Koc plani bulunamadi.';
  END IF;

  IF v_plan_user_id IS DISTINCT FROM NEW.user_id
     OR v_plan_date IS DISTINCT FROM NEW.plan_date THEN
    RAISE EXCEPTION 'Gunluk AI Koc binding kullanici/tarih bilgisi planla eslesmiyor.';
  END IF;

  IF v_plan_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Gunluk AI Koc planinin sinav kapsami gecersiz.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.daily_free_access_scopes s
    WHERE s.user_id = NEW.user_id
      AND s.access_date = NEW.plan_date
      AND s.exam_type = v_plan_exam_type
  ) THEN
    RAISE EXCEPTION 'Gunluk AI Koc plani gunun sabit sinav kapsamiyla eslesmiyor.';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.daily_plan_day_bindings'::regclass
      AND t.tgname = 'daily_plan_day_binding_scope_guard'
      AND NOT t.tgisinternal
  ) THEN
    CREATE TRIGGER daily_plan_day_binding_scope_guard
      BEFORE INSERT OR UPDATE OF user_id, plan_date, plan_id
      ON public.daily_plan_day_bindings
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_daily_plan_day_binding_scope();
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_bound_daily_plan_identity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_binding_user_id UUID;
  v_binding_date DATE;
  v_exam_type VARCHAR(20);
BEGIN
  SELECT b.user_id, b.plan_date
  INTO v_binding_user_id, v_binding_date
  FROM public.daily_plan_day_bindings b
  WHERE b.plan_id = OLD.id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  v_exam_type := UPPER(BTRIM(NEW.exam_type));

  IF NEW.user_id IS DISTINCT FROM v_binding_user_id
     OR NEW.plan_date IS DISTINCT FROM v_binding_date
     OR v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS')
     OR NOT EXISTS (
       SELECT 1
       FROM public.daily_free_access_scopes s
       WHERE s.user_id = v_binding_user_id
         AND s.access_date = v_binding_date
         AND s.exam_type = v_exam_type
     ) THEN
    RAISE EXCEPTION 'Bound gunluk AI Koc planinin kullanici/tarih/sinav kapsami degistirilemez.';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.daily_plans'::regclass
      AND t.tgname = 'bound_daily_plan_identity_guard'
      AND NOT t.tgisinternal
  ) THEN
    CREATE TRIGGER bound_daily_plan_identity_guard
      BEFORE UPDATE OF user_id, plan_date, exam_type
      ON public.daily_plans
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_bound_daily_plan_identity();
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Internal server resolver. No exam is accepted from the client. Existing
--    same-day persisted activity wins; otherwise profiles.exam_type establishes
--    the scope. The advisory xact lock is shared by Daily 10 and AI Coach.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.resolve_daily_free_scope_for_user(
  p_user_id UUID,
  p_access_date DATE
)
RETURNS VARCHAR(20)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_exam_type VARCHAR(20);
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
BEGIN
  IF p_user_id IS NULL OR p_access_date IS NULL THEN
    RAISE EXCEPTION 'Gunluk ucretsiz erisim icin kullanici ve tarih zorunludur.';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(p_user_id::TEXT || ':' || p_access_date::TEXT || ':daily-free-scope', 0)
  );

  SELECT UPPER(BTRIM(s.exam_type))
  INTO v_exam_type
  FROM public.daily_free_access_scopes s
  WHERE s.user_id = p_user_id
    AND s.access_date = p_access_date;

  IF v_exam_type IS NOT NULL THEN
    RETURN v_exam_type;
  END IF;

  -- Preserve any already-persisted Daily 10 set created before this migration.
  SELECT UPPER(BTRIM(d10.exam_type))
  INTO v_exam_type
  FROM public.daily_10_sets d10
  WHERE d10.user_id = p_user_id
    AND d10.day_date = p_access_date;

  -- Preserve a same-day Daily 10 answer created by older code even if no set row
  -- was persisted yet.
  IF v_exam_type IS NULL THEN
    v_start := p_access_date::TIMESTAMP AT TIME ZONE 'Europe/Istanbul';
    v_end := (p_access_date + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul';

    SELECT UPPER(BTRIM(up.exam_type))
    INTO v_exam_type
    FROM public.user_performance up
    WHERE up.user_id = p_user_id
      AND up.source_type = 'daily_10'
      AND up.exam_type IS NOT NULL
      AND up.created_at >= v_start
      AND up.created_at < v_end
      AND UPPER(BTRIM(up.exam_type)) IN ('DKAB', 'DHBT', 'MBSTS')
    ORDER BY up.created_at ASC, up.id ASC
    LIMIT 1;
  END IF;

  -- Preserve an already-authoritative AI Coach binding.
  IF v_exam_type IS NULL THEN
    SELECT UPPER(BTRIM(dp.exam_type))
    INTO v_exam_type
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp ON dp.id = b.plan_id
    WHERE b.user_id = p_user_id
      AND b.plan_date = p_access_date
    LIMIT 1;
  END IF;

  -- Compatibility for a plan created earlier the same day by older code.
  IF v_exam_type IS NULL THEN
    SELECT UPPER(BTRIM(dp.exam_type))
    INTO v_exam_type
    FROM public.daily_plans dp
    WHERE dp.user_id = p_user_id
      AND dp.plan_date = p_access_date
      AND UPPER(BTRIM(dp.exam_type)) IN ('DKAB', 'DHBT', 'MBSTS')
    ORDER BY dp.created_at ASC, dp.id ASC
    LIMIT 1;
  END IF;

  -- Only the server-side profile preference may establish a brand-new day.
  IF v_exam_type IS NULL THEN
    SELECT UPPER(BTRIM(p.exam_type))
    INTO v_exam_type
    FROM public.profiles p
    WHERE p.id = p_user_id;
  END IF;

  IF v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Gecerli profil sinav secimi bulunamadi.';
  END IF;

  INSERT INTO public.daily_free_access_scopes (user_id, access_date, exam_type)
  VALUES (p_user_id, p_access_date, v_exam_type)
  ON CONFLICT (user_id, access_date) DO NOTHING;

  SELECT UPPER(BTRIM(s.exam_type))
  INTO v_exam_type
  FROM public.daily_free_access_scopes s
  WHERE s.user_id = p_user_id
    AND s.access_date = p_access_date;

  IF v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    RAISE EXCEPTION 'Gunluk ucretsiz sinav kapsami olusturulamadi.';
  END IF;

  RETURN v_exam_type;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_daily_free_scope_for_user(UUID, DATE)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_daily_free_scope_for_user(UUID, DATE)
  TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Daily 10 authoritative transaction. Scope resolution, question selection
--    and set persistence happen in one PostgreSQL transaction/statement.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_or_create_daily_10_set()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_day DATE;
  v_profile_exam_type VARCHAR(20);
  v_exam_type VARCHAR(20);
  v_question_ids UUID[];
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum acmaniz gerekiyor.';
  END IF;

  PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
  v_day := CURRENT_DATE;

  v_exam_type := public.resolve_daily_free_scope_for_user(v_user_id, v_day);

  SELECT UPPER(BTRIM(p.exam_type))
  INTO v_profile_exam_type
  FROM public.profiles p
  WHERE p.id = v_user_id;

  IF v_profile_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    v_profile_exam_type := v_exam_type;
  END IF;

  SELECT d10.question_ids
  INTO v_question_ids
  FROM public.daily_10_sets d10
  WHERE d10.user_id = v_user_id
    AND d10.day_date = v_day
    AND UPPER(BTRIM(d10.exam_type)) = v_exam_type;

  IF v_question_ids IS NULL THEN
    SELECT array_agg(picked.id ORDER BY picked.daily_rank, picked.id)
    INTO v_question_ids
    FROM (
      SELECT
        q.id,
        encode(extensions.digest(v_day::TEXT || ':' || q.id::TEXT, 'sha256'), 'hex') AS daily_rank
      FROM public.questions q
      WHERE q.is_active = TRUE
        AND EXISTS (
          SELECT 1
          FROM public.question_exam_eligibility qee
          WHERE qee.question_id = q.id
            AND UPPER(BTRIM(qee.exam_type)) = v_exam_type
        )
      ORDER BY encode(extensions.digest(v_day::TEXT || ':' || q.id::TEXT, 'sha256'), 'hex'), q.id
      LIMIT 10
    ) AS picked;

    IF COALESCE(cardinality(v_question_ids), 0) <> 10 THEN
      RAISE EXCEPTION 'Gunluk 10 icin % sinavinda 10 uygun aktif soru bulunmuyor.', v_exam_type;
    END IF;

    INSERT INTO public.daily_10_sets (user_id, day_date, exam_type, question_ids)
    VALUES (v_user_id, v_day, v_exam_type, v_question_ids);
  END IF;

  RETURN jsonb_build_object(
    'day_date', v_day,
    'exam_type', v_exam_type,
    'profile_exam_type', v_profile_exam_type,
    'scope_locked', v_exam_type <> v_profile_exam_type,
    'question_ids', v_question_ids
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_create_daily_10_set()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_daily_10_set()
  TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. AI Coach authoritative entry point. No client exam parameter is accepted.
--    Existing historical plans remain untouched; only the one day binding is
--    authoritative for free access.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_or_create_global_daily_plan()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_day DATE;
  v_profile_exam_type VARCHAR(20);
  v_exam_type VARCHAR(20);
  v_bound_plan_id UUID;
  v_existing_plan_id UUID;
  v_result JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Yetkisiz erisim.';
  END IF;

  PERFORM set_config('TimeZone', 'Europe/Istanbul', TRUE);
  v_day := CURRENT_DATE;

  -- The resolver obtains the shared per-user/day advisory xact lock. It remains
  -- held until this entire RPC call commits/rolls back, serializing Daily 10 and
  -- AI Coach first-use races across devices.
  v_exam_type := public.resolve_daily_free_scope_for_user(v_user_id, v_day);

  SELECT UPPER(BTRIM(p.exam_type))
  INTO v_profile_exam_type
  FROM public.profiles p
  WHERE p.id = v_user_id;

  IF v_profile_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS') THEN
    v_profile_exam_type := v_exam_type;
  END IF;

  SELECT b.plan_id
  INTO v_bound_plan_id
  FROM public.daily_plan_day_bindings b
  WHERE b.user_id = v_user_id
    AND b.plan_date = v_day;

  IF v_bound_plan_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.daily_plans dp
      WHERE dp.id = v_bound_plan_id
        AND dp.user_id = v_user_id
        AND dp.plan_date = v_day
        AND UPPER(BTRIM(dp.exam_type)) = v_exam_type
    ) THEN
      RAISE EXCEPTION 'Gunluk AI Koc binding gunun sabit sinav kapsamiyla eslesmiyor.';
    END IF;
  ELSE
    -- Preserve a same-day legacy plan only if it matches the already-resolved
    -- shared scope. A different-exam plan never creates another free entitlement.
    SELECT dp.id
    INTO v_existing_plan_id
    FROM public.daily_plans dp
    WHERE dp.user_id = v_user_id
      AND dp.plan_date = v_day
      AND UPPER(BTRIM(dp.exam_type)) = v_exam_type
    ORDER BY dp.created_at ASC, dp.id ASC
    LIMIT 1;

    IF v_existing_plan_id IS NULL THEN
      -- Legacy generator is retained as the construction engine, but direct
      -- authenticated execution remains revoked below.
      v_result := public.generate_daily_plan(v_exam_type);

      SELECT dp.id
      INTO v_existing_plan_id
      FROM public.daily_plans dp
      WHERE dp.user_id = v_user_id
        AND dp.plan_date = v_day
        AND UPPER(BTRIM(dp.exam_type)) = v_exam_type
      ORDER BY dp.created_at ASC, dp.id ASC
      LIMIT 1;
    END IF;

    IF v_existing_plan_id IS NULL THEN
      RETURN COALESCE(v_result, '{}'::JSONB)
        || jsonb_build_object(
          'exam_type', v_exam_type,
          'profile_exam_type', v_profile_exam_type,
          'scope_locked', v_exam_type <> v_profile_exam_type,
          'global_daily_scope', TRUE
        );
    END IF;

    INSERT INTO public.daily_plan_day_bindings (user_id, plan_date, plan_id)
    VALUES (v_user_id, v_day, v_existing_plan_id)
    ON CONFLICT (user_id, plan_date) DO NOTHING;

    SELECT b.plan_id
    INTO v_bound_plan_id
    FROM public.daily_plan_day_bindings b
    WHERE b.user_id = v_user_id
      AND b.plan_date = v_day;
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
      'profile_exam_type', v_profile_exam_type,
      'scope_locked', UPPER(BTRIM(dp.exam_type)) <> v_profile_exam_type,
      'global_daily_scope', TRUE
    )
    FROM public.daily_plans dp
    LEFT JOIN public.daily_plan_locked_questions dlq ON dlq.plan_id = dp.id
    WHERE dp.id = v_bound_plan_id
      AND dp.user_id = v_user_id
      AND dp.plan_date = v_day
      AND UPPER(BTRIM(dp.exam_type)) = v_exam_type
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_create_global_daily_plan()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_global_daily_plan()
  TO authenticated;

-- Old client-facing generator signatures remain in the DB for compatibility /
-- rollback inspection but can no longer be invoked by anon/authenticated users.
REVOKE ALL ON FUNCTION public.generate_global_daily_plan(VARCHAR)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_daily_plan(VARCHAR)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_daily_plan_free_questions(VARCHAR)
  FROM PUBLIC, anon, authenticated;

-- The free-question reader remains client-callable, but only for signed-in users.
REVOKE ALL ON FUNCTION public.get_global_daily_plan_free_questions()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_global_daily_plan_free_questions()
  TO authenticated;
