-- TEOSFER selective FK index hardening based on observed production workload.
-- Both relations are actively joined to questions by question_id in pg_stat_statements.

CREATE INDEX IF NOT EXISTS idx_error_notebook_question_id
  ON public.error_notebook (question_id);

CREATE INDEX IF NOT EXISTS idx_user_performance_question_id
  ON public.user_performance (question_id);
