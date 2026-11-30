DROP POLICY IF EXISTS "Students can view approved content" ON public.instructor_contents;

CREATE POLICY "Students can view entitled approved content"
ON public.instructor_contents
FOR SELECT
TO authenticated
USING (
  auth.uid() = instructor_id
  OR EXISTS (
    SELECT 1
    FROM public.profiles pr
    WHERE pr.id = (SELECT auth.uid())
      AND pr.role = 'admin'
  )
  OR (
    publication_status = 'approved'
    AND (
      (COALESCE(price, 0) <= 0 AND NOT COALESCE(is_premium, false))
      OR EXISTS (
        SELECT 1
        FROM public.user_content_access uca
        WHERE uca.student_id = (SELECT auth.uid())
          AND uca.content_id = instructor_contents.id
      )
      OR (
        COALESCE(is_premium, false)
        AND COALESCE(price, 0) <= 0
        AND public.has_active_premium((SELECT auth.uid()))
      )
    )
  )
);

CREATE OR REPLACE FUNCTION public.get_study_instructor_contents(
  p_subject_slug text DEFAULT NULL,
  p_content_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  instructor_id uuid,
  instructor_name text,
  title text,
  description text,
  content_type text,
  subject_id uuid,
  subject_slug text,
  subject_name text,
  topic_title text,
  price numeric,
  is_premium boolean,
  has_full_access boolean,
  preview_controllable boolean,
  media_url text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_user_is_premium boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Oturum doğrulaması gerekli.' USING ERRCODE = '42501';
  END IF;

  v_user_is_premium := public.has_active_premium(v_uid);

  RETURN QUERY
  SELECT
    ic.id,
    ic.instructor_id,
    COALESCE(NULLIF(btrim(p.full_name), ''), 'TEOSFER Eğitmeni') AS instructor_name,
    ic.title,
    ic.description,
    ic.content_type,
    ic.subject_id,
    s.slug AS subject_slug,
    s.name AS subject_name,
    ic.topic_title,
    ic.price,
    ic.is_premium,
    (
      (COALESCE(ic.price, 0) <= 0 AND NOT COALESCE(ic.is_premium, false))
      OR ic.instructor_id = v_uid
      OR EXISTS (
        SELECT 1
        FROM public.user_content_access uca
        WHERE uca.student_id = v_uid
          AND uca.content_id = ic.id
      )
      OR (COALESCE(ic.is_premium, false) AND COALESCE(ic.price, 0) <= 0 AND v_user_is_premium)
    ) AS has_full_access,
    false AS preview_controllable,
    CASE
      WHEN (
        (COALESCE(ic.price, 0) <= 0 AND NOT COALESCE(ic.is_premium, false))
        OR ic.instructor_id = v_uid
        OR EXISTS (
          SELECT 1
          FROM public.user_content_access uca
          WHERE uca.student_id = v_uid
            AND uca.content_id = ic.id
        )
        OR (COALESCE(ic.is_premium, false) AND COALESCE(ic.price, 0) <= 0 AND v_user_is_premium)
      ) THEN ic.file_url
      ELSE NULL
    END AS media_url,
    ic.created_at
  FROM public.instructor_contents ic
  LEFT JOIN public.subjects s ON s.id = ic.subject_id
  LEFT JOIN public.profiles p ON p.id = ic.instructor_id
  WHERE ic.publication_status = 'approved'
    AND (
      p_content_id IS NULL
      OR ic.id = p_content_id
    )
    AND (
      p_subject_slug IS NULL
      OR btrim(p_subject_slug) = ''
      OR lower(btrim(COALESCE(s.slug, ''))) = lower(btrim(p_subject_slug))
    )
  ORDER BY
    CASE WHEN ic.content_type = 'video' THEN 0 ELSE 1 END,
    ic.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_study_instructor_contents(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_study_instructor_contents(text, uuid) TO authenticated;
