-- Claim only deleted users' external cleanup jobs. A lease makes crashes retryable.
ALTER TABLE public.account_deletion_external_cleanup_jobs
  ADD COLUMN IF NOT EXISTS claim_token uuid,
  ADD COLUMN IF NOT EXISTS lease_until timestamptz,
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS account_deletion_cleanup_due_idx
  ON public.account_deletion_external_cleanup_jobs (next_attempt_at, lease_until)
  WHERE status IN ('prepared', 'pending');

CREATE OR REPLACE FUNCTION public.claim_account_deletion_cleanup_jobs(p_limit integer DEFAULT 3)
RETURNS TABLE(job_id uuid, app_user_id uuid, claim_token uuid, attempt_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH picked AS (
    SELECT j.id
    FROM public.account_deletion_external_cleanup_jobs AS j
    WHERE j.provider = 'revenuecat'
      AND j.status IN ('prepared', 'pending')
      AND j.next_attempt_at <= now()
      AND (j.lease_until IS NULL OR j.lease_until <= now())
      AND NOT EXISTS (
        SELECT 1 FROM auth.users AS u WHERE u.id = j.app_user_id
      )
    ORDER BY j.created_at, j.id
    LIMIT LEAST(GREATEST(p_limit, 0), 3)
    FOR UPDATE OF j SKIP LOCKED
  ), claimed AS (
    UPDATE public.account_deletion_external_cleanup_jobs AS j
    SET status = 'pending',
        claim_token = gen_random_uuid(),
        lease_until = now() + interval '5 minutes',
        attempt_count = j.attempt_count + 1,
        updated_at = now()
    FROM picked
    WHERE j.id = picked.id
    RETURNING j.id, j.app_user_id, j.claim_token, j.attempt_count
  )
  SELECT c.id, c.app_user_id, c.claim_token, c.attempt_count
  FROM claimed AS c;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_account_deletion_cleanup_jobs(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_account_deletion_cleanup_jobs(integer)
  TO service_role;
