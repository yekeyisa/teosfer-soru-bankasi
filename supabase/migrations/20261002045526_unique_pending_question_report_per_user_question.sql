-- An owner can have only one unresolved report for a question.
-- Reviewed/resolved/rejected history remains unrestricted.
CREATE UNIQUE INDEX question_reports_one_pending_per_user_question
ON public.question_reports (user_id, question_id)
WHERE status = 'pending';