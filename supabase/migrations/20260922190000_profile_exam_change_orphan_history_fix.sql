BEGIN;

-- ============================================================================
-- TEOSFER
-- Profile Exam Change Guard - Orphan History Fix
--
-- Problem fixed:
-- The previous guard defensively treated ANY same-day user_performance row with
-- source_type daily_10/daily_plan as an active daily entitlement. During the
-- one-time MBSTS -> DKAB repair, historical MBSTS answers were intentionally
-- preserved. Those orphan historical rows then incorrectly blocked a later
-- exam preference change even though the new canonical DKAB plan had 0 answers.
--
-- Correct authority:
-- 1) If a canonical bound daily plan exists, its completed_ids determine
--    whether today's shared Daily 10 / AI Coach entitlement has started.
-- 2) Only when no canonical bound plan exists do we fall back to same-day
--    legacy answer history, and only for the currently persisted daily scope.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_profile_exam_change_with_daily_scope()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_old_exam VARCHAR(20);
  v_new_exam VARCHAR(20);

  v_day DATE;
  v_day_start TIMESTAMPTZ;
  v_day_end TIMESTAMPTZ;

  v_bound_plan_id UUID;
  v_bound_exam VARCHAR(20);
  v_scope_exam VARCHAR(20);

  v_has_daily_answer BOOLEAN := FALSE;
BEGIN
  v_old_exam := UPPER(BTRIM(COALESCE(OLD.exam_type, '')));
  v_new_exam := UPPER(BTRIM(COALESCE(NEW.exam_type, '')));

  IF v_new_exam NOT IN (
    'DKAB',
    'DHBT',
    'MBSTS'
  ) THEN
    RAISE EXCEPTION
      'Gecerli bir sinav tercihi secilmelidir.'
      USING ERRCODE = '23514';
  END IF;

  IF v_old_exam = v_new_exam THEN
    RETURN NEW;
  END IF;

  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );

  v_day := CURRENT_DATE;

  v_day_start :=
    v_day::TIMESTAMP
    AT TIME ZONE 'Europe/Istanbul';

  v_day_end :=
    (v_day + 1)::TIMESTAMP
    AT TIME ZONE 'Europe/Istanbul';

  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      NEW.id::TEXT
      || ':'
      || v_day::TEXT
      || ':daily-free-scope',
      0
    )
  );

  -- --------------------------------------------------------------------------
  -- CANONICAL AUTHORITY
  -- --------------------------------------------------------------------------

  SELECT
    dp.id,
    UPPER(BTRIM(dp.exam_type)),
    cardinality(
      COALESCE(
        dp.completed_ids,
        '{}'::UUID[]
      )
    ) > 0
  INTO
    v_bound_plan_id,
    v_bound_exam,
    v_has_daily_answer
  FROM public.daily_plan_day_bindings b
  JOIN public.daily_plans dp
    ON dp.id = b.plan_id
  WHERE b.user_id = NEW.id
    AND b.plan_date = v_day
    AND dp.user_id = NEW.id
    AND dp.plan_date = v_day
  LIMIT 1;

  -- --------------------------------------------------------------------------
  -- LEGACY FALLBACK
  --
  -- Use historical performance only if there is no canonical bound plan.
  -- Also require the answer's exam_type to match today's persisted scope so
  -- orphan answers from a repaired old exam cannot lock the new entitlement.
  -- --------------------------------------------------------------------------

  IF v_bound_plan_id IS NULL THEN
    SELECT UPPER(BTRIM(s.exam_type))
    INTO v_scope_exam
    FROM public.daily_free_access_scopes s
    WHERE s.user_id = NEW.id
      AND s.access_date = v_day;

    IF v_scope_exam IN (
      'DKAB',
      'DHBT',
      'MBSTS'
    ) THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.user_performance up
        WHERE up.user_id = NEW.id
          AND up.created_at >= v_day_start
          AND up.created_at < v_day_end
          AND up.source_type IN (
            'daily_10',
            'daily_plan'
          )
          AND UPPER(
            BTRIM(
              COALESCE(
                up.exam_type,
                ''
              )
            )
          ) = v_scope_exam
      )
      INTO v_has_daily_answer;
    ELSE
      v_has_daily_answer := FALSE;
    END IF;
  END IF;

  IF v_has_daily_answer THEN
    RAISE EXCEPTION
      'Bugunku Gunluk 10 / AI Koc calismasina basladiginiz icin sinav tercihi yarin degistirilebilir.'
      USING ERRCODE = '23514';
  END IF;

  -- --------------------------------------------------------------------------
  -- UNSTARTED DAY -> INVALIDATE ONLY CURRENT DAILY ENTITLEMENT METADATA
  -- --------------------------------------------------------------------------

  DELETE FROM public.daily_plans dp
  WHERE dp.user_id = NEW.id
    AND dp.plan_date = v_day;

  DELETE FROM public.daily_free_access_scopes s
  WHERE s.user_id = NEW.id
    AND s.access_date = v_day;

  DELETE FROM public.daily_10_sets d10
  WHERE d10.user_id = NEW.id
    AND d10.day_date = v_day;

  RETURN NEW;
END;
$function$;


REVOKE ALL
ON FUNCTION public.sync_profile_exam_change_with_daily_scope()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.sync_profile_exam_change_with_daily_scope()
TO service_role;


DO $assert$
BEGIN
  IF to_regprocedure(
    'public.sync_profile_exam_change_with_daily_scope()'
  ) IS NULL THEN
    RAISE EXCEPTION
      'sync_profile_exam_change_with_daily_scope() olusturulamadi.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.profiles'::regclass
      AND t.tgname = 'profile_exam_daily_scope_sync'
      AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION
      'profile_exam_daily_scope_sync trigger bulunamadi.';
  END IF;

  IF has_function_privilege(
    'authenticated',
    'public.sync_profile_exam_change_with_daily_scope()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'Profile exam sync helper authenticated tarafindan dogrudan cagrilamamali.';
  END IF;
END;
$assert$;

COMMIT;
