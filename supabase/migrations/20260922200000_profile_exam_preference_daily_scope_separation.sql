BEGIN;

-- ============================================================================
-- TEOSFER
-- Profile Exam Preference / Daily Scope Separation
--
-- Product rule:
-- - profiles.exam_type is the user's current preference and may be changed at
--   any time.
-- - If today's canonical Daily 10 / AI Coach entitlement has NOT started,
--   changing the preference invalidates today's untouched entitlement metadata
--   so the next open is regenerated for the new preference.
-- - If today's entitlement HAS started, its canonical plan/scope remains
--   unchanged for the rest of the Istanbul day. The profile preference still
--   changes successfully and will govern the next eligible daily plan.
-- - This prevents a second free daily entitlement while avoiding an unnecessary
--   profile-level lock.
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
  --
  -- If a bound daily plan exists, completed_ids alone determines whether the
  -- shared Daily 10 / AI Coach entitlement has started.
  -- --------------------------------------------------------------------------

  SELECT
    dp.id,
    cardinality(
      COALESCE(
        dp.completed_ids,
        '{}'::UUID[]
      )
    ) > 0
  INTO
    v_bound_plan_id,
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
  -- Only when there is no canonical bound plan, honor same-day legacy answers
  -- that match the persisted daily scope. This protects already-started legacy
  -- entitlements without letting orphan history lock an unrelated scope.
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

  -- --------------------------------------------------------------------------
  -- STARTED DAY
  --
  -- Allow the profile preference update, but preserve today's canonical plan
  -- and scope exactly as they are. This is what prevents same-day quota
  -- multiplication while letting the user change their future preference.
  -- --------------------------------------------------------------------------

  IF v_has_daily_answer THEN
    RETURN NEW;
  END IF;

  -- --------------------------------------------------------------------------
  -- UNSTARTED DAY
  --
  -- No answer has been consumed. Invalidate only today's untouched entitlement
  -- metadata so the next Daily 10 / AI Coach open can regenerate from NEW.exam_type.
  -- Historical user_performance is intentionally untouched.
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

  IF position(
    'IF v_has_daily_answer THEN'
    IN pg_get_functiondef(
      'public.sync_profile_exam_change_with_daily_scope()'::regprocedure
    )
  ) = 0 THEN
    RAISE EXCEPTION
      'Started-day preservation guard bulunamadi.';
  END IF;

  IF position(
    'RETURN NEW;'
    IN pg_get_functiondef(
      'public.sync_profile_exam_change_with_daily_scope()'::regprocedure
    )
  ) = 0 THEN
    RAISE EXCEPTION
      'Profile update return path bulunamadi.';
  END IF;
END;
$assert$;

COMMIT;
