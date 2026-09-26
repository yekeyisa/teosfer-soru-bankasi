-- Historical recovery:
-- Production already had this column before the 20260924052446 migration,
-- but the schema change was not represented in migration history.
ALTER TABLE public.premium_entitlements
ADD COLUMN IF NOT EXISTS grace_period_expires_at timestamptz;