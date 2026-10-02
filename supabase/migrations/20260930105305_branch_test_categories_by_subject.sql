-- TEOSFER
-- Branş Testi kategorilerini belirli bir branşa bağlar.
-- Genel Deneme ve Branş Denemesi kategorilerinin mevcut davranışını değiştirmez.

ALTER TABLE public.test_categories
ADD COLUMN IF NOT EXISTS subject_id uuid;

ALTER TABLE public.test_categories
DROP CONSTRAINT IF EXISTS test_categories_subject_id_fkey;

ALTER TABLE public.test_categories
ADD CONSTRAINT test_categories_subject_id_fkey
FOREIGN KEY (subject_id)
REFERENCES public.subjects(id)
ON DELETE RESTRICT;

ALTER TABLE public.test_categories
DROP CONSTRAINT IF EXISTS test_categories_scope_subject_check;

ALTER TABLE public.test_categories
ADD CONSTRAINT test_categories_scope_subject_check
CHECK (
  (
    scope = 'branch_test'
    AND subject_id IS NOT NULL
  )
  OR
  (
    scope IN ('general_exam', 'branch_exam')
    AND subject_id IS NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_test_categories_branch_test_subject
ON public.test_categories(subject_id, sort_order, name)
WHERE scope = 'branch_test';

COMMENT ON COLUMN public.test_categories.subject_id IS
'Branş Testi kategorisinin bağlı olduğu subjects kaydı. Genel ve Branş Denemelerinde NULL olmalıdır.';
