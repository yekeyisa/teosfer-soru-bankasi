-- Item 1: hide answer correctness until the owning test session is completed.
-- Keep the existing ownership policy and all answer/solution RPCs unchanged.
CREATE POLICY question_attempts_completed_session_read
ON public.question_attempts
AS RESTRICTIVE
FOR SELECT
TO public
USING (
  EXISTS (
    SELECT 1
    FROM public.test_sessions AS ts
    WHERE ts.id = question_attempts.test_session_id
      AND ts.user_id = (SELECT auth.uid())
      AND ts.status = 'completed'
  )
);
