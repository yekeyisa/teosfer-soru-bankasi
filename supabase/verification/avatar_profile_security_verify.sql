-- TEOSFER avatar + profile authority verification.
-- Read-only checks after 20260919175707_avatar_storage_security.sql.

CREATE TEMP TABLE IF NOT EXISTS avatar_profile_security_results (
  test_name TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  detail TEXT NOT NULL
) ON COMMIT PRESERVE ROWS;

DELETE FROM avatar_profile_security_results;

-- 1) Existing avatar_url column must be reused.
INSERT INTO avatar_profile_security_results
SELECT
  'profiles_avatar_url_exists',
  CASE WHEN EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'avatar_url'
  ) THEN 'PASS' ELSE 'FAIL' END,
  'public.profiles.avatar_url must already exist';

-- 2) Bucket contract.
DO $$
DECLARE
  v_public BOOLEAN;
  v_limit BIGINT;
  v_mimes TEXT[];
  v_ok BOOLEAN;
BEGIN
  SELECT public, file_size_limit, allowed_mime_types
  INTO v_public, v_limit, v_mimes
  FROM storage.buckets
  WHERE id = 'avatars';

  v_ok :=
    COALESCE(v_public, FALSE) = TRUE
    AND v_limit = 5242880
    AND v_mimes = ARRAY['image/webp']::TEXT[];

  INSERT INTO avatar_profile_security_results
  VALUES (
    'avatars_bucket_contract',
    CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
    format(
      'public=%s, file_size_limit=%s, allowed_mime_types=%s',
      COALESCE(v_public::TEXT, 'NULL'),
      COALESCE(v_limit::TEXT, 'NULL'),
      COALESCE(array_to_string(v_mimes, ','), 'NULL')
    )
  );
END;
$$;

-- 3) Required owner-only mutation policies.
DO $$
DECLARE
  v_insert INTEGER;
  v_update INTEGER;
  v_delete INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_insert
  FROM pg_policies
  WHERE schemaname='storage'
    AND tablename='objects'
    AND policyname='avatars_insert_own_folder'
    AND cmd='INSERT';

  SELECT COUNT(*) INTO v_update
  FROM pg_policies
  WHERE schemaname='storage'
    AND tablename='objects'
    AND policyname='avatars_update_own_folder'
    AND cmd='UPDATE'
    AND COALESCE(qual, '') ILIKE '%auth.uid()%'
    AND COALESCE(with_check, '') ILIKE '%auth.uid()%';

  SELECT COUNT(*) INTO v_delete
  FROM pg_policies
  WHERE schemaname='storage'
    AND tablename='objects'
    AND policyname='avatars_delete_own_folder'
    AND cmd='DELETE';

  INSERT INTO avatar_profile_security_results
  VALUES (
    'avatar_storage_owner_policies',
    CASE
      WHEN v_insert=1 AND v_update=1 AND v_delete=1
      THEN 'PASS' ELSE 'FAIL'
    END,
    format('insert=%s, update=%s, delete=%s', v_insert, v_update, v_delete)
  );
END;
$$;

-- 4) Authority trigger must protect all current server-authoritative profile
-- columns, including avatar metadata and duel state/statistics.
DO $$
DECLARE
  v_definition TEXT;
  v_trigger_count INTEGER;
  v_ok BOOLEAN;
BEGIN
  SELECT pg_get_functiondef(p.oid)
  INTO v_definition
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname='public'
    AND p.oid = to_regprocedure('public.guard_profile_authority_columns()');

  SELECT COUNT(*)
  INTO v_trigger_count
  FROM pg_trigger t
  JOIN pg_class c ON c.oid=t.tgrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public'
    AND c.relname='profiles'
    AND t.tgname='profiles_authority_columns_guard'
    AND NOT t.tgisinternal;

  v_ok :=
    v_trigger_count = 1
    AND COALESCE(v_definition,'') ILIKE '%NEW.credits IS DISTINCT FROM OLD.credits%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.is_premium IS DISTINCT FROM OLD.is_premium%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.role IS DISTINCT FROM OLD.role%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.avatar_url IS DISTINCT FROM OLD.avatar_url%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.duel_lives IS DISTINCT FROM OLD.duel_lives%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.duel_rating IS DISTINCT FROM OLD.duel_rating%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.duel_wins IS DISTINCT FROM OLD.duel_wins%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.duel_draws IS DISTINCT FROM OLD.duel_draws%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.duel_losses IS DISTINCT FROM OLD.duel_losses%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.streak_days IS DISTINCT FROM OLD.streak_days%'
    AND COALESCE(v_definition,'') ILIKE '%NEW.last_study_date IS DISTINCT FROM OLD.last_study_date%';

  INSERT INTO avatar_profile_security_results
  VALUES (
    'profile_authority_guard_complete',
    CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
    format('trigger_count=%s, guard_complete=%s', v_trigger_count, v_ok)
  );
END;
$$;

-- 5) Ownership RLS must remain present and non-recursive.
DO $$
DECLARE
  v_total_update_policies INTEGER;
  v_expected_update_policies INTEGER;
  v_unsafe_update_policies INTEGER;
  v_ok BOOLEAN;
BEGIN
  SELECT COUNT(*)
  INTO v_total_update_policies
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'profiles'
    AND cmd = 'UPDATE';

  SELECT COUNT(*)
  INTO v_expected_update_policies
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'profiles'
    AND cmd = 'UPDATE'
    AND policyname IN (
      'profiles_authenticated_update_own',
      'profiles_owner_update_guard'
    )
    AND roles::text[] @> ARRAY['authenticated']::text[];

  SELECT COUNT(*)
  INTO v_unsafe_update_policies
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'profiles'
    AND cmd = 'UPDATE'
    AND (
      COALESCE(qual, '') NOT ILIKE '%auth.uid()%'
      OR COALESCE(qual, '') NOT ILIKE '%id%'
      OR COALESCE(with_check, '') NOT ILIKE '%auth.uid()%'
      OR COALESCE(with_check, '') NOT ILIKE '%id%'
      OR COALESCE(qual, '') ILIKE '%from profiles%'
      OR COALESCE(qual, '') ILIKE '%from public.profiles%'
      OR COALESCE(with_check, '') ILIKE '%from profiles%'
      OR COALESCE(with_check, '') ILIKE '%from public.profiles%'
    );

  v_ok :=
    v_total_update_policies = 2
    AND v_expected_update_policies = 2
    AND v_unsafe_update_policies = 0;

  INSERT INTO avatar_profile_security_results
  VALUES (
    'profiles_update_policy_ownership_only',
    CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
    format(
      'total_update=%s, expected=%s, unsafe=%s',
      v_total_update_policies,
      v_expected_update_policies,
      v_unsafe_update_policies
    )
  );
END;
$$;
SELECT test_name, status, detail
FROM avatar_profile_security_results
ORDER BY test_name;
