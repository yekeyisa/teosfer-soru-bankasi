-- TEOSFER — DB Performance Hardening F
-- Add only the seven FK/query indexes justified by production workload and
-- account-deletion / cascading-FK behavior. No data, RLS, RPC, trigger,
-- constraint, entitlement, or authorization semantics are changed.

CREATE INDEX IF NOT EXISTS idx_question_attempts_question_id
  ON public.question_attempts (question_id);

CREATE INDEX IF NOT EXISTS idx_duel_question_snapshots_question_id
  ON public.duel_question_snapshots (question_id);

CREATE INDEX IF NOT EXISTS idx_duel_system_answers_question_id
  ON public.duel_system_answers (question_id);

CREATE INDEX IF NOT EXISTS idx_duel_reward_results_user_id
  ON public.duel_reward_results (user_id);

CREATE INDEX IF NOT EXISTS idx_duels_winner_id
  ON public.duels (winner_id);

CREATE INDEX IF NOT EXISTS idx_commerce_provider_events_user_id
  ON public.commerce_provider_events (user_id);

CREATE INDEX IF NOT EXISTS idx_purchases_user_status_created_at
  ON public.purchases (user_id, status, created_at DESC);
