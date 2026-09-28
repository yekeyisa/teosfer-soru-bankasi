-- Harden SECURITY DEFINER function execution grants.
-- Internal trigger/helper functions must not be directly callable by app roles.
-- save_question_answer remains available only to authenticated users.

REVOKE ALL ON FUNCTION public.guard_active_exam_question()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.guard_active_template_question()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.guard_exam_reactivation()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.guard_template_reactivation()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.question_in_active_template(uuid)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.save_question_answer(uuid, uuid, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.save_question_answer(uuid, uuid, text)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.guard_active_exam_question()
TO service_role;

GRANT EXECUTE ON FUNCTION public.guard_active_template_question()
TO service_role;

GRANT EXECUTE ON FUNCTION public.guard_exam_reactivation()
TO service_role;

GRANT EXECUTE ON FUNCTION public.guard_template_reactivation()
TO service_role;

GRANT EXECUTE ON FUNCTION public.question_in_active_template(uuid)
TO service_role;

GRANT EXECUTE ON FUNCTION public.save_question_answer(uuid, uuid, text)
TO service_role;
