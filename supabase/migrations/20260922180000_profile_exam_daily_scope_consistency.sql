BEGIN;

-- ============================================================================
-- TEOSFER
-- Profile Exam Preference -> Daily 10 / AI Coach Consistency
--
-- Product contract:
-- - Günlük 10 and AI Coach always use the user's active profiles.exam_type.
-- - They continue sharing one canonical daily entitlement.
-- - If today's daily work has NOT been answered yet, changing exam preference
--   invalidates the untouched daily plan/scope so the next open regenerates it
--   for the new profile exam.
-- - If at least one daily answer exists today, the exam preference cannot be
--   changed until the next Europe/Istanbul calendar day. This prevents quota
--   multiplication and mixed-exam daily progress.
-- - Existing answer/performance history is never deleted.
-- ============================================================================


-- ============================================================================
-- 1. PROFILE EXAM CHANGE GUARD / UNSTARTED PLAN INVALIDATION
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

  -- Serialize against the same per-user/day authority used by the daily scope
  -- resolver. The lock remains held until this profile UPDATE commits/rolls back.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      NEW.id::TEXT
      || ':'
      || v_day::TEXT
      || ':daily-free-scope',
      0
    )
  );

  -- Canonical plan progress is the first authority.
  SELECT EXISTS (
    SELECT 1
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp
      ON dp.id = b.plan_id
    WHERE b.user_id = NEW.id
      AND b.plan_date = v_day
      AND dp.user_id = NEW.id
      AND dp.plan_date = v_day
      AND cardinality(
        COALESCE(
          dp.completed_ids,
          '{}'::UUID[]
        )
      ) > 0
  )
  INTO v_has_daily_answer;

  -- Defensive legacy/history authority: if an older path recorded a same-day
  -- Daily 10 / daily_plan answer without completed_ids being synchronized,
  -- still fail closed and preserve the one-account/day entitlement.
  IF NOT v_has_daily_answer THEN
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
    )
    INTO v_has_daily_answer;
  END IF;

  IF v_has_daily_answer THEN
    RAISE EXCEPTION
      'Bugunku Gunluk 10 / AI Koc calismasina basladiginiz icin sinav tercihi yarin degistirilebilir.'
      USING ERRCODE = '23514';
  END IF;

  -- No daily answer exists: discard only untouched same-day entitlement
  -- metadata. Answer/performance history is intentionally untouched.
  --
  -- daily_plan_day_bindings and daily_plan_locked_questions are ON DELETE
  -- CASCADE from daily_plans.
  DELETE FROM public.daily_plans dp
  WHERE dp.user_id = NEW.id
    AND dp.plan_date = v_day;

  -- daily_10_sets has an ON DELETE CASCADE FK from the shared scope.
  DELETE FROM public.daily_free_access_scopes s
  WHERE s.user_id = NEW.id
    AND s.access_date = v_day;

  -- Defensive cleanup for a legacy row that may predate/escape the scope FK.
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


DROP TRIGGER IF EXISTS
  profile_exam_daily_scope_sync
ON public.profiles;

CREATE TRIGGER
  profile_exam_daily_scope_sync
BEFORE UPDATE OF exam_type
ON public.profiles
FOR EACH ROW
WHEN (
  OLD.exam_type IS DISTINCT FROM NEW.exam_type
)
EXECUTE FUNCTION
  public.sync_profile_exam_change_with_daily_scope();


-- ============================================================================
-- 2. ONE-TIME REPAIR OF CURRENT MISMATCHED, NON-COMPLETED DAILY PLANS
-- ============================================================================
--
-- This repairs the bug state where profiles.exam_type was already changed by
-- the old client while today's canonical daily plan remained on the previous
-- exam. Only pending/in_progress mismatches are invalidated.
--
-- user_performance / error_notebook history is NOT deleted. On the next open,
-- the canonical daily plan is recreated from the current profiles.exam_type.
-- ============================================================================

DO $repair$
DECLARE
  v_day DATE;
  v_row RECORD;
BEGIN
  PERFORM set_config(
    'TimeZone',
    'Europe/Istanbul',
    TRUE
  );

  v_day := CURRENT_DATE;

  FOR v_row IN
    SELECT
      b.user_id,
      b.plan_id,
      b.plan_date
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp
      ON dp.id = b.plan_id
    JOIN public.profiles p
      ON p.id = b.user_id
    WHERE b.plan_date = v_day
      AND dp.user_id = b.user_id
      AND dp.plan_date = b.plan_date
      AND UPPER(BTRIM(p.exam_type)) IN (
        'DKAB',
        'DHBT',
        'MBSTS'
      )
      AND UPPER(BTRIM(dp.exam_type))
          IS DISTINCT FROM
          UPPER(BTRIM(p.exam_type))
      AND dp.status IN (
        'pending',
        'in_progress'
      )
  LOOP
    PERFORM pg_advisory_xact_lock(
      hashtextextended(
        v_row.user_id::TEXT
        || ':'
        || v_row.plan_date::TEXT
        || ':daily-free-scope',
        0
      )
    );

    -- Removing the plan cascades only plan binding / locked-tail metadata.
    -- Historical answers remain in user_performance.
    DELETE FROM public.daily_plans dp
    WHERE dp.id = v_row.plan_id
      AND dp.user_id = v_row.user_id
      AND dp.plan_date = v_row.plan_date;

    -- Removing the stale shared scope also cascades the legacy daily_10_sets
    -- row for that same user/day.
    DELETE FROM public.daily_free_access_scopes s
    WHERE s.user_id = v_row.user_id
      AND s.access_date = v_row.plan_date;

    DELETE FROM public.daily_10_sets d10
    WHERE d10.user_id = v_row.user_id
      AND d10.day_date = v_row.plan_date;
  END LOOP;
END;
$repair$;


-- ============================================================================
-- 3. CONTRACT ASSERTIONS
-- ============================================================================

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
      'profile_exam_daily_scope_sync trigger olusturulamadi.';
  END IF;

  IF has_function_privilege(
    'authenticated',
    'public.sync_profile_exam_change_with_daily_scope()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'Profile exam sync helper authenticated tarafindan dogrudan cagrilamamali.';
  END IF;

  IF NOT has_function_privilege(
    'service_role',
    'public.sync_profile_exam_change_with_daily_scope()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'Profile exam sync helper service_role tarafindan cagrilabilir olmali.';
  END IF;
END;
$assert$;

COMMIT;
