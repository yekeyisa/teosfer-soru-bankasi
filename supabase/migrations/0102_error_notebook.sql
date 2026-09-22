-- 0102_error_notebook.sql
-- Leitner tabanlı hata takip tablosu. Mevcut sistemde karşılığı yok, yeni ekleniyor.
-- exam_id yerine mevcut sistemin kullandığı exam_type (VARCHAR) ile uyumlu.

CREATE TABLE IF NOT EXISTS public.error_notebook (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    exam_type VARCHAR(20) NOT NULL,
    question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
    stage SMALLINT NOT NULL DEFAULT 1 CHECK (stage BETWEEN 1 AND 3),
    next_review_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '1 day'),
    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
    consecutive_correct SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_error_notebook_active
ON public.error_notebook(user_id, exam_type, next_review_at)
WHERE is_resolved = FALSE;

ALTER TABLE public.error_notebook ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS error_notebook_owner_select ON public.error_notebook;
CREATE POLICY error_notebook_owner_select ON public.error_notebook
    FOR SELECT USING (auth.uid() = user_id);

-- Not: INSERT/UPDATE kullanıcıya doğrudan açılmaz; yalnızca
-- submit_practice_answer (SECURITY DEFINER) üzerinden yazılır.

-- ============================================================
-- GERİYE DÖNÜK AKTARIM (tek seferlik, dikkatli çalıştırın)
-- exam_attempts.question_details içindeki isCorrect=false kayıtlarını
-- error_notebook'a Aşama 1 olarak taşır.
--
-- UYARI: exam_title'dan exam_type çıkarımı kaba bir tahmindir.
-- Çalıştırmadan önce mutlaka şunu kontrol edin:
--   SELECT DISTINCT exam_title FROM exam_attempts LIMIT 20;
-- ve gerekirse WHEN/THEN eşleşmelerini kendi verinize göre düzeltin.
-- ============================================================

INSERT INTO public.error_notebook (user_id, exam_type, question_id, stage, next_review_at)
SELECT DISTINCT
    ea.user_id,
    CASE
        WHEN ea.exam_title ILIKE '%DHBT%'  THEN 'DHBT'
        WHEN ea.exam_title ILIKE '%MBSTS%' THEN 'MBSTS'
        WHEN ea.exam_title ILIKE '%DKAB%'  THEN 'DKAB'
        WHEN ea.exam_title ILIKE '%AGS%'   THEN 'AGS'
        ELSE 'DHBT'
    END,
    (detail->>'id')::UUID,
    1,
    NOW() + INTERVAL '1 day'
FROM public.exam_attempts ea,
     jsonb_array_elements(ea.question_details) AS detail
WHERE (detail->>'isCorrect')::boolean = FALSE
  AND (detail->>'id') IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.questions q WHERE q.id = (detail->>'id')::UUID)
ON CONFLICT (user_id, question_id) DO NOTHING;
