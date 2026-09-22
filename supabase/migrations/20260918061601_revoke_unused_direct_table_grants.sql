-- Harden internal/default-deny tables by removing unnecessary direct client grants.
-- RLS remains enabled with no policies; service_role access is intentionally preserved.

REVOKE ALL ON TABLE public.blueprint_topics
FROM anon, authenticated;

REVOKE ALL ON TABLE public.daily_quotes
FROM anon, authenticated;

REVOKE ALL ON TABLE public.topic_subject_mappings
FROM anon, authenticated;
