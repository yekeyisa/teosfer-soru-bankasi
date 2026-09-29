CREATE OR REPLACE FUNCTION public.get_error_notebook_items()
RETURNS TABLE(
  id uuid,
  question_id uuid,
  exam_type text,
  stage integer,
  next_review_at timestamptz,
  is_resolved boolean,
  subject text,
  question_text text,
  options jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_exam_type text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Oturum gerekli.';
  END IF;

  SELECT upper(trim(p.exam_type::text))
  INTO v_exam_type
  FROM public.profiles AS p
  WHERE p.id = v_user_id;

  IF v_exam_type IS NULL
     OR v_exam_type NOT IN ('DKAB', 'DHBT', 'MBSTS')
  THEN
    RAISE EXCEPTION 'Geçerli aktif sınav bulunamadı.';
  END IF;

  RETURN QUERY
  SELECT
    en.id,
    en.question_id,
    en.exam_type::text,
    en.stage::integer,
    en.next_review_at,
    en.is_resolved,
    q.subject,
    q.text,
    q.options
  FROM public.error_notebook AS en
  INNER JOIN public.questions AS q
    ON q.id = en.question_id
  WHERE en.user_id = v_user_id
    AND upper(trim(en.exam_type::text)) = v_exam_type
    AND q.is_active = true
  ORDER BY en.next_review_at ASC, en.created_at ASC;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_error_notebook_items() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_error_notebook_items() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_error_notebook_items() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_error_notebook_items() TO service_role;