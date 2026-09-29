-- TEOSFER — Fast test-session bootstrap
-- Session ownership remains server-authoritative via auth.uid().
-- Correct answers/explanations remain governed by get_test_session_content().

CREATE OR REPLACE FUNCTION public.get_test_session_bootstrap(
  p_session_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_session jsonb;
  v_test jsonb;
  v_content jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Kullanıcı oturumu bulunamadı.';
  END IF;

  SELECT
    jsonb_build_object(
      'id', ts.id,
      'blueprint_id', ts.blueprint_id,
      'template_id', ts.template_id,
      'exam_test_id', ts.exam_test_id,
      'exam_type', ts.exam_type,
      'session_type', ts.session_type,
      'session_date', ts.session_date,
      'status', ts.status,
      'started_at', ts.started_at,
      'expires_at', ts.expires_at,
      'completed_at', ts.completed_at,
      'correct_count', ts.correct_count,
      'wrong_count', ts.wrong_count,
      'empty_count', ts.empty_count,
      'net_score', ts.net_score,
      'score', ts.score,
      'time_spent_seconds', ts.time_spent_seconds,
      'subject_id', ts.subject_id
    ),
    CASE
      WHEN et.id IS NULL THEN NULL
      ELSE jsonb_build_object(
        'id', et.id,
        'title', et.title,
        'test_no', et.test_no,
        'test_type', et.test_type,
        'exam_type', et.exam_type,
        'subject_id', et.subject_id,
        'subject_name', s.name,
        'category_id', et.category_id
      )
    END
  INTO
    v_session,
    v_test
  FROM public.test_sessions ts
  LEFT JOIN public.exam_tests et
    ON et.id = ts.exam_test_id
  LEFT JOIN public.subjects s
    ON s.id = et.subject_id
  WHERE ts.id = p_session_id
    AND ts.user_id = v_user_id;

  IF v_session IS NULL THEN
    RAISE EXCEPTION
      'Test oturumu bulunamadı veya kullanıcıya ait değil.';
  END IF;

  v_content :=
    public.get_test_session_content(
      p_session_id,
      NULL
    );

  RETURN jsonb_build_object(
    'success', true,
    'session', v_session,
    'test', v_test,
    'questions',
      COALESCE(
        v_content -> 'questions',
        '[]'::jsonb
      )
  );
END;
$function$;

REVOKE ALL
ON FUNCTION public.get_test_session_bootstrap(uuid)
FROM PUBLIC, anon;

GRANT EXECUTE
ON FUNCTION public.get_test_session_bootstrap(uuid)
TO authenticated;
