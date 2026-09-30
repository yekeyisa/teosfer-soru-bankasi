-- TEOSFER
-- Branş Testi kategorilerine hiyerarşi kazandırır.
-- General Exam ve Branch Exam kategorileri parent kullanamaz.

ALTER TABLE public.test_categories
ADD COLUMN IF NOT EXISTS parent_category_id uuid;

ALTER TABLE public.test_categories
DROP CONSTRAINT IF EXISTS test_categories_parent_category_id_fkey;

ALTER TABLE public.test_categories
ADD CONSTRAINT test_categories_parent_category_id_fkey
FOREIGN KEY (parent_category_id)
REFERENCES public.test_categories(id)
ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_test_categories_branch_test_parent
ON public.test_categories(
  subject_id,
  parent_category_id,
  sort_order,
  name
)
WHERE scope = 'branch_test';

CREATE OR REPLACE FUNCTION public.validate_test_category_parent()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_parent_scope text;
  v_parent_subject_id uuid;
BEGIN
  IF NEW.parent_category_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.scope <> 'branch_test' THEN
    RAISE EXCEPTION
      'Only branch_test categories may have a parent category.';
  END IF;

  IF NEW.subject_id IS NULL THEN
    RAISE EXCEPTION
      'Branch test child categories require subject_id.';
  END IF;

  IF NEW.parent_category_id = NEW.id THEN
    RAISE EXCEPTION
      'A category cannot be its own parent.';
  END IF;

  SELECT
    tc.scope,
    tc.subject_id
  INTO
    v_parent_scope,
    v_parent_subject_id
  FROM public.test_categories tc
  WHERE tc.id = NEW.parent_category_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Parent category does not exist.';
  END IF;

  IF v_parent_scope <> 'branch_test' THEN
    RAISE EXCEPTION
      'Parent category must be a branch_test category.';
  END IF;

  IF v_parent_subject_id IS DISTINCT FROM NEW.subject_id THEN
    RAISE EXCEPTION
      'Parent and child categories must belong to the same subject.';
  END IF;

  IF EXISTS (
    WITH RECURSIVE ancestors AS (
      SELECT
        tc.id,
        tc.parent_category_id
      FROM public.test_categories tc
      WHERE tc.id = NEW.parent_category_id

      UNION ALL

      SELECT
        tc.id,
        tc.parent_category_id
      FROM public.test_categories tc
      JOIN ancestors a
        ON tc.id = a.parent_category_id
    )
    SELECT 1
    FROM ancestors
    WHERE id = NEW.id
  ) THEN
    RAISE EXCEPTION
      'Category hierarchy cycle detected.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_test_category_parent
ON public.test_categories;

CREATE TRIGGER trg_validate_test_category_parent
BEFORE INSERT OR UPDATE OF
  parent_category_id,
  subject_id,
  scope
ON public.test_categories
FOR EACH ROW
EXECUTE FUNCTION public.validate_test_category_parent();

ALTER TABLE public.test_categories
DROP CONSTRAINT IF EXISTS test_categories_non_branch_parent_check;

ALTER TABLE public.test_categories
ADD CONSTRAINT test_categories_non_branch_parent_check
CHECK (
  scope = 'branch_test'
  OR parent_category_id IS NULL
);

COMMENT ON COLUMN public.test_categories.parent_category_id IS
'Optional parent category for hierarchical Branch Test topics. Must be NULL for General Exam and Branch Exam categories.';
