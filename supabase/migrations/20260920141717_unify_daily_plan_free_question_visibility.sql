-- ============================================================================
-- TEOSFER
-- Unified Daily 10 / AI Coach canonical question visibility
--
-- Purpose:
-- Once a user's daily plan has been created and bound for the Istanbul
-- calendar day, its 10-question free entitlement is treated as an immutable
-- daily snapshot.
--
-- Daily 10 already returns the questions referenced by the canonical plan
-- regardless of a later questions.is_active change.
--
-- AI Coach previously filtered the same canonical IDs with:
--     q.is_active = TRUE
--
-- That could make the two surfaces diverge during the same day if an
-- administrator deactivated one of the already-bound questions.
--
-- This migration removes only that visibility filter.
-- It does NOT create a new entitlement, alter question IDs, change progress,
-- rewrite answer history, or modify the daily scope.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_global_daily_plan_free_questions()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_user_id UUID := auth.uid();
    v_day DATE;
    v_question_ids UUID[];
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz erisim.';
    END IF;

    PERFORM set_config(
        'TimeZone',
        'Europe/Istanbul',
        TRUE
    );

    v_day := CURRENT_DATE;

    SELECT
        dp.question_ids
    INTO
        v_question_ids
    FROM public.daily_plan_day_bindings b
    JOIN public.daily_plans dp
        ON dp.id = b.plan_id
    WHERE b.user_id = v_user_id
      AND b.plan_date = v_day
      AND dp.user_id = v_user_id
      AND dp.plan_date = v_day
    LIMIT 1;

    IF v_question_ids IS NULL
       OR cardinality(v_question_ids) = 0 THEN
        RETURN '[]'::jsonb;
    END IF;

    RETURN COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', q.id,
                    'subject', q.subject,
                    'text', q.text,
                    'options', q.options
                )
                ORDER BY array_position(
                    v_question_ids,
                    q.id
                )
            )
            FROM public.questions q
            WHERE q.id = ANY(v_question_ids)
        ),
        '[]'::jsonb
    );
END;
$function$;

-- Keep this SECURITY DEFINER RPC unavailable to anonymous/PUBLIC callers.
REVOKE ALL
ON FUNCTION public.get_global_daily_plan_free_questions()
FROM PUBLIC;

REVOKE ALL
ON FUNCTION public.get_global_daily_plan_free_questions()
FROM anon;

GRANT EXECUTE
ON FUNCTION public.get_global_daily_plan_free_questions()
TO authenticated;

GRANT EXECUTE
ON FUNCTION public.get_global_daily_plan_free_questions()
TO service_role;