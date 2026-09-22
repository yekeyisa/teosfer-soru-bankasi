-- Security Hardening G final cutover.
-- Apply ONLY after the SSV endpoint is deployed and the AdMob callback URL is configured/tested.
-- This removes every legacy client-authoritative rewarded-ad completion path.

REVOKE ALL ON FUNCTION public.complete_duel_rewarded_ad(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.start_duel_rewarded_ad()
  FROM PUBLIC, anon, authenticated, service_role;
