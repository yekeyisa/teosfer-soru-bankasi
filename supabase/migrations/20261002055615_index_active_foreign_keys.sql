-- Index the foreign keys currently present in active account, subscription,
-- and report records. Avoid adding indexes to empty/small relations wholesale.
CREATE INDEX IF NOT EXISTS test_sessions_credit_transaction_id_idx
  ON public.test_sessions (credit_transaction_id);

CREATE INDEX IF NOT EXISTS premium_subscriptions_plan_id_idx
  ON public.premium_subscriptions (plan_id);

CREATE INDEX IF NOT EXISTS question_reports_question_id_idx
  ON public.question_reports (question_id);
