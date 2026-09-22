-- TEOSFER Google Play account-deletion readiness verification.
-- Read-only schema checks + temp result table; does NOT delete real users.

CREATE TEMP TABLE IF NOT EXISTS account_deletion_readiness_results (
  test_name TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  detail TEXT NOT NULL
);

DELETE FROM account_deletion_readiness_results;

DO $$
DECLARE
  v_profiles_fk_ok BOOLEAN := FALSE;
  v_bad_auth_refs INTEGER := 0;
  v_refs_detail TEXT := '';
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.contype = 'f'
      AND c.conrelid = 'public.profiles'::regclass
      AND c.confrelid = 'auth.users'::regclass
      AND c.confdeltype = 'c'
  )
  INTO v_profiles_fk_ok;

  INSERT INTO account_deletion_readiness_results(test_name, status, detail)
  VALUES (
    'profiles_auth_delete_cascade',
    CASE WHEN v_profiles_fk_ok THEN 'PASS' ELSE 'FAIL' END,
    'profiles->auth.users ON DELETE CASCADE=' || v_profiles_fk_ok::TEXT
  );

  SELECT COUNT(*),
         COALESCE(
           string_agg(
             format('%I.%I:%s', n.nspname, cls.relname,
               CASE c.confdeltype
                 WHEN 'a' THEN 'NO ACTION'
                 WHEN 'r' THEN 'RESTRICT'
                 WHEN 'c' THEN 'CASCADE'
                 WHEN 'n' THEN 'SET NULL'
                 WHEN 'd' THEN 'SET DEFAULT'
                 ELSE c.confdeltype::TEXT
               END),
             ', ' ORDER BY n.nspname, cls.relname
           ),
           ''
         )
  INTO v_bad_auth_refs, v_refs_detail
  FROM pg_constraint c
  JOIN pg_class cls ON cls.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = cls.relnamespace
  WHERE c.contype = 'f'
    AND c.confrelid = 'auth.users'::regclass
    AND c.confdeltype NOT IN ('c', 'n');

  INSERT INTO account_deletion_readiness_results(test_name, status, detail)
  VALUES (
    'auth_user_fk_delete_behavior',
    CASE WHEN v_bad_auth_refs = 0 THEN 'PASS' ELSE 'FAIL' END,
    CASE
      WHEN v_bad_auth_refs = 0 THEN 'all auth.users foreign keys use CASCADE or SET NULL'
      ELSE 'unsafe_refs=' || v_bad_auth_refs::TEXT || ': ' || v_refs_detail
    END
  );

  INSERT INTO account_deletion_readiness_results(test_name, status, detail)
  SELECT
    'commerce_provider_event_anonymization',
    CASE WHEN EXISTS (
      SELECT 1
      FROM pg_constraint c
      WHERE c.contype = 'f'
        AND c.conrelid = 'public.commerce_provider_events'::regclass
        AND c.confrelid = 'auth.users'::regclass
        AND c.confdeltype = 'n'
    ) THEN 'PASS' ELSE 'FAIL' END,
    'commerce_provider_events.user reference should become NULL after account deletion';
END $$;

SELECT test_name, status, detail
FROM account_deletion_readiness_results
ORDER BY test_name;
