DO $verify$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'blueprint_topics',
    'daily_quotes',
    'topic_subject_mappings'
  ]
  LOOP
    IF has_table_privilege('anon', format('public.%I', v_table), 'SELECT')
       OR has_table_privilege('anon', format('public.%I', v_table), 'INSERT')
       OR has_table_privilege('anon', format('public.%I', v_table), 'UPDATE')
       OR has_table_privilege('anon', format('public.%I', v_table), 'DELETE')
    THEN
      RAISE EXCEPTION 'anon retains direct DML privilege on %', v_table;
    END IF;

    IF has_table_privilege('authenticated', format('public.%I', v_table), 'SELECT')
       OR has_table_privilege('authenticated', format('public.%I', v_table), 'INSERT')
       OR has_table_privilege('authenticated', format('public.%I', v_table), 'UPDATE')
       OR has_table_privilege('authenticated', format('public.%I', v_table), 'DELETE')
    THEN
      RAISE EXCEPTION 'authenticated retains direct DML privilege on %', v_table;
    END IF;

    IF NOT has_table_privilege('service_role', format('public.%I', v_table), 'SELECT') THEN
      RAISE EXCEPTION 'service_role lost SELECT privilege on %', v_table;
    END IF;
  END LOOP;
END
$verify$;

SELECT 'DIRECT_TABLE_GRANT_HARDENING_VERIFY' AS check_name, true AS passed;
