CREATE TABLE IF NOT EXISTS public.instructor_contents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instructor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  content_type text NOT NULL CHECK (content_type IN ('question_bank', 'book_pdf', 'video')),
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  topic_title text,
  file_url text,
  price numeric NOT NULL DEFAULT 0 CHECK (price >= 0),
  is_premium boolean NOT NULL DEFAULT false,
  publication_status text NOT NULL DEFAULT 'pending_approval'
    CHECK (publication_status IN ('draft', 'pending_approval', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.instructor_wallets (
  instructor_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance_available numeric NOT NULL DEFAULT 0,
  balance_pending numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'TRY',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketplace_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instructor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  content_id uuid NOT NULL,
  content_type text NOT NULL CHECK (content_type IN ('question', 'book', 'test', 'video')),
  gross_amount numeric NOT NULL CHECK (gross_amount > 0),
  platform_commission numeric NOT NULL CHECK (platform_commission >= 0),
  instructor_earning numeric NOT NULL CHECK (instructor_earning >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'refunded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT marketplace_transactions_amounts_check
    CHECK (gross_amount = (platform_commission + instructor_earning))
);

CREATE TABLE IF NOT EXISTS public.user_content_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content_id uuid NOT NULL,
  content_type text NOT NULL CHECK (content_type IN ('question', 'book', 'test', 'video')),
  transaction_id uuid NOT NULL UNIQUE REFERENCES public.marketplace_transactions(id) ON DELETE RESTRICT,
  purchased_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_content_access_student_content_unique
    UNIQUE (student_id, content_id, content_type)
);

ALTER TABLE public.instructor_contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instructor_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_content_access ENABLE ROW LEVEL SECURITY;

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
    (
      ic.content_type = 'video'
      AND ic.file_url IS NOT NULL
      AND btrim(ic.file_url) <> ''
      AND (
        ic.file_url ~* '\.(mp4|webm|ogg|m4v|mov)(\?.*|#.*)?$'
        OR ic.file_url ILIKE '%/storage/v1/object/%'
      )
    ) AS preview_controllable,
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
        OR (
          ic.content_type = 'video'
          AND ic.file_url IS NOT NULL
          AND btrim(ic.file_url) <> ''
          AND (
            ic.file_url ~* '\.(mp4|webm|ogg|m4v|mov)(\?.*|#.*)?$'
            OR ic.file_url ILIKE '%/storage/v1/object/%'
          )
        )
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
