BEGIN;

-- ============================================================================
-- TEOSFER
-- Premium Daily Plan Continuation - Free Completion Gate
--
-- Hardening:
-- Premium continuation access is valid only after the same user's canonical
-- 10-question free daily plan has been completed for the current
-- Europe/Istanbul day.
--
-- This keeps the product rule server-authoritative. A client cannot call the
-- Premium read/answer RPCs early and bypass the free 10-question stage.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.has_active_premium_daily_plan_access()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    auth.uid() IS NOT NULL

    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_premium = TRUE
    )

    AND EXISTS (
      SELECT 1
      FROM public.premium_subscriptions ps
      WHERE ps.user_id = auth.uid()
        AND ps.ends_at > NOW()
        AND COALESCE(ps.started_at, NOW()) <= NOW()
        AND ps.status IS NOT NULL
        AND LOWER(BTRIM(ps.status)) NOT IN (
          'expired',
          'refunded',
          'revoked',
          'inactive'
        )
    )

    AND EXISTS (
      SELECT 1
      FROM public.daily_plan_day_bindings b
      JOIN public.daily_plans dp
        ON dp.id = b.plan_id
      WHERE b.user_id = auth.uid()
        AND b.plan_date =
          (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE
        AND dp.user_id = auth.uid()
        AND dp.plan_date =
          (NOW() AT TIME ZONE 'Europe/Istanbul')::DATE
        AND UPPER(BTRIM(dp.exam_type)) IN (
          'DKAB',
          'DHBT',
          'MBSTS'
        )
        AND cardinality(
          COALESCE(
            dp.question_ids,
            '{}'::UUID[]
          )
        ) = 10
        AND dp.status = 'completed'
        AND (
          SELECT COUNT(DISTINCT c.question_id)
          FROM unnest(
            COALESCE(
              dp.completed_ids,
              '{}'::UUID[]
            )
          ) AS c(question_id)
          WHERE c.question_id = ANY(
            dp.question_ids
          )
        ) = 10
    );
$function$;

REVOKE ALL
ON FUNCTION public.has_active_premium_daily_plan_access()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.has_active_premium_daily_plan_access()
TO service_role;

DO $$
BEGIN
  IF has_function_privilege(
    'authenticated',
    'public.has_active_premium_daily_plan_access()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'Premium access helper authenticated role tarafindan dogrudan cagrilabilir olmamali.';
  END IF;

  IF NOT has_function_privilege(
    'service_role',
    'public.has_active_premium_daily_plan_access()',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'Premium access helper service_role tarafindan cagrilabilir olmali.';
  END IF;
END;
$$;

COMMIT;
