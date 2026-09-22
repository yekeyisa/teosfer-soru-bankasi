-- TEOSFER — DB Performance Hardening E
-- Add only workload-justified covering indexes for live foreign-key/query paths.
-- No data, RLS, RPC, trigger, constraint, or entitlement semantics are changed.

CREATE INDEX IF NOT EXISTS idx_blueprint_topics_blueprint_id
  ON public.blueprint_topics (blueprint_id);

CREATE INDEX IF NOT EXISTS idx_premium_subscriptions_user_ends_at
  ON public.premium_subscriptions (user_id, ends_at DESC);

CREATE INDEX IF NOT EXISTS idx_question_reports_user_question_status
  ON public.question_reports (user_id, question_id, status);
