-- Add a dedicated rate-limit action for Play Integrity verification.
-- Existing counters and user data are preserved.

ALTER TABLE public.api_rate_limit_counters
  DROP CONSTRAINT api_rate_limit_counters_action_check,
  ADD CONSTRAINT api_rate_limit_counters_action_check
    CHECK (
      action IN (
        'checkout',
        'question_report',
        'premium_sync',
        'play_integrity'
      )
    );

CREATE OR REPLACE FUNCTION public.consume_api_rate_limit(
  p_user_id uuid,
  p_action text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_limit integer;
  v_seconds integer;
  v_now timestamptz := clock_timestamp();
  v_started timestamptz;
  v_count integer;
  v_allowed boolean;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID is required'
      USING ERRCODE = '22023';
  END IF;

  CASE p_action
    WHEN 'checkout' THEN
      v_limit := 10;
      v_seconds := 600;

    WHEN 'question_report' THEN
      v_limit := 20;
      v_seconds := 600;

    WHEN 'premium_sync' THEN
      v_limit := 30;
      v_seconds := 60;

    WHEN 'play_integrity' THEN
      v_limit := 10;
      v_seconds := 60;

    ELSE
      RAISE EXCEPTION 'Unsupported rate limit action'
        USING ERRCODE = '22023';
  END CASE;

  INSERT INTO public.api_rate_limit_counters AS counters
    (
      user_id,
      action,
      window_started_at,
      request_count
    )
  VALUES (
    p_user_id,
    p_action,
    v_now,
    1
  )
  ON CONFLICT (user_id, action)
  DO UPDATE SET
    window_started_at = CASE
      WHEN counters.window_started_at
        + make_interval(secs => v_seconds) <= v_now
      THEN v_now
      ELSE counters.window_started_at
    END,
    request_count = CASE
      WHEN counters.window_started_at
        + make_interval(secs => v_seconds) <= v_now
      THEN 1
      ELSE least(
        counters.request_count + 1,
        v_limit + 1
      )
    END
  RETURNING
    window_started_at,
    request_count
  INTO
    v_started,
    v_count;

  v_allowed := v_count <= v_limit;

  RETURN jsonb_build_object(
    'allowed',
    v_allowed,
    'remaining',
    greatest(0, v_limit - v_count),
    'retry_after_seconds',
    CASE
      WHEN v_allowed THEN 0
      ELSE greatest(
        1,
        ceil(
          extract(
            epoch FROM (
              v_started
              + make_interval(secs => v_seconds)
              - clock_timestamp()
            )
          )
        )::integer
      )
    END
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.consume_api_rate_limit(uuid, text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.consume_api_rate_limit(uuid, text)
TO service_role;

COMMENT ON TABLE public.api_rate_limit_counters IS
  'Server-only API counters; at most four rows per user, removed on account deletion.';
