ALTER FUNCTION public.admin_save_question(
  uuid,
  jsonb,
  text[]
)
RENAME TO admin_save_question_legacy_flat_20260929;

ALTER FUNCTION public.admin_bulk_import_questions(
  jsonb
)
RENAME TO admin_bulk_import_questions_legacy_flat_20260929;

REVOKE ALL ON FUNCTION
  public.admin_save_question_legacy_flat_20260929(
    uuid,
    jsonb,
    text[]
  )
FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION
  public.admin_bulk_import_questions_legacy_flat_20260929(
    jsonb
  )
FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.admin_save_question(
  p_question_id uuid,
  p_payload jsonb,
  p_exam_types text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_payload jsonb;
BEGIN
  IF p_payload IS NULL
     OR jsonb_typeof(p_payload) <> 'object'
  THEN
    v_payload := p_payload;
  ELSE
    v_payload :=
      p_payload
      - 'topic'
      - 'unit_name';
  END IF;

  RETURN public.admin_save_question_legacy_flat_20260929(
    p_question_id,
    v_payload,
    p_exam_types
  );
END;
$function$;

CREATE FUNCTION public.admin_bulk_import_questions(
  p_questions jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_questions jsonb;
BEGIN
  IF p_questions IS NULL
     OR jsonb_typeof(p_questions) <> 'array'
  THEN
    v_questions := p_questions;
  ELSE
    SELECT COALESCE(
      jsonb_agg(
        item.value
        - 'topic'
        - 'unit_name'
        - 'unitName'
        - 'subCategory'
      ),
      '[]'::jsonb
    )
    INTO v_questions
    FROM jsonb_array_elements(p_questions) AS item(value);
  END IF;

  RETURN public.admin_bulk_import_questions_legacy_flat_20260929(
    v_questions
  );
END;
$function$;

REVOKE ALL ON FUNCTION
  public.admin_save_question(
    uuid,
    jsonb,
    text[]
  )
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION
  public.admin_bulk_import_questions(
    jsonb
  )
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.admin_save_question(
    uuid,
    jsonb,
    text[]
  )
TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION
  public.admin_bulk_import_questions(
    jsonb
  )
TO authenticated, service_role;
