CREATE FUNCTION public.get_my_question_subjects(p_question_ids uuid[])
RETURNS TABLE(id uuid, subject text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum açılmalıdır' USING ERRCODE = '42501';
  END IF;
  IF coalesce(cardinality(p_question_ids), 0) > 500 THEN
    RAISE EXCEPTION 'En fazla 500 soru sorgulanabilir' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
  SELECT q.id, q.subject
  FROM public.questions q
  WHERE q.id = ANY(p_question_ids)
    AND (
      EXISTS (SELECT 1 FROM public.user_performance up
              WHERE up.user_id = v_user_id AND up.question_id = q.id)
      OR EXISTS (SELECT 1 FROM public.error_notebook en
                 WHERE en.user_id = v_user_id AND en.question_id = q.id)
      OR EXISTS (
        SELECT 1 FROM public.test_session_questions tsq
        JOIN public.test_sessions ts ON ts.id = tsq.session_id
        WHERE tsq.question_id = q.id
          AND ts.user_id = v_user_id AND ts.status = 'completed'
      )
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.get_my_question_subjects(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_question_subjects(uuid[]) TO authenticated;
COMMENT ON FUNCTION public.get_my_question_subjects(uuid[]) IS
'Owned analytics metadata only: question ID and subject; never question content or answer keys.';
NOTIFY pgrst, 'reload schema';
