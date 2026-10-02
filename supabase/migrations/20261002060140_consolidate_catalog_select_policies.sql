BEGIN;

-- PUBLIC keeps access to active templates; admins also see drafts.
ALTER POLICY "Aktif şablonları herkes okuyabilir"
ON public.exam_templates
USING (
  is_active = true
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
  )
);
DROP POLICY "Admin tüm denemeleri (aktif+taslak) görebilir"
ON public.exam_templates;

-- Authenticated readers retain active tests, and admins retain draft access.
ALTER POLICY "Authenticated users can read active exam tests"
ON public.exam_tests
USING (
  is_active = true
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
  )
);
DROP POLICY "Admins can read all exam tests" ON public.exam_tests;

-- The existing SELECT policy already allows active categories and all admin
-- categories. Split the admin FOR ALL policy into write-only operations.
DROP POLICY admin_manage_test_categories ON public.test_categories;

CREATE POLICY admin_insert_test_categories
ON public.test_categories FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
  )
);

CREATE POLICY admin_update_test_categories
ON public.test_categories FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
  )
);

CREATE POLICY admin_delete_test_categories
ON public.test_categories FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
  )
);

COMMIT;
