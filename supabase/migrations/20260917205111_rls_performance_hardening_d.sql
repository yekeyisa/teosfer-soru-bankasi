-- TEOSFER RLS Performance Hardening D
-- 1) Remove semantically duplicate permissive policies.
-- 2) Remove the broader duplicate profile UPDATE policy, retaining the stricter authority-preserving policy.
-- 3) Wrap auth.uid() in SELECT in all remaining public-schema policies to avoid per-row re-evaluation.

DO $precheck$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='profiles'
      AND policyname='Kullanıcılar sadece zararsız alanları güncelleyebilir'
      AND cmd='UPDATE'
  ) THEN
    RAISE EXCEPTION 'Required strict profiles UPDATE policy is missing';
  END IF;
END
$precheck$;

DROP POLICY IF EXISTS "Kullanıcılar kendi kredi hareketlerini görebilir" ON public.credit_transactions;
DROP POLICY IF EXISTS "Kullanıcılar kendi profilini görebilir" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own sessions" ON public.test_sessions;
DROP POLICY IF EXISTS "Kullanıcılar kendi açtığı testleri görebilir" ON public.unlocked_tests;

DO $optimize$
DECLARE
  r record;
  v_sql text;
  v_qual text;
  v_check text;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname='public'
      AND (
        coalesce(qual,'') LIKE '%auth.uid()%'
        OR coalesce(with_check,'') LIKE '%auth.uid()%'
      )
    ORDER BY tablename, policyname
  LOOP
    v_qual := CASE WHEN r.qual IS NULL THEN NULL
                   ELSE replace(r.qual, 'auth.uid()', '(select auth.uid())') END;
    v_check := CASE WHEN r.with_check IS NULL THEN NULL
                    ELSE replace(r.with_check, 'auth.uid()', '(select auth.uid())') END;

    v_sql := format('ALTER POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    IF v_qual IS NOT NULL THEN
      v_sql := v_sql || format(' USING (%s)', v_qual);
    END IF;
    IF v_check IS NOT NULL THEN
      v_sql := v_sql || format(' WITH CHECK (%s)', v_check);
    END IF;

    EXECUTE v_sql;
  END LOOP;
END
$optimize$;
