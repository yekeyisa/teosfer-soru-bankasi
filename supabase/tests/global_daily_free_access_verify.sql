-- Static/runtime-safe verification for global daily free-access authority.
-- Can be run in Supabase SQL Editor after the migration is applied.

WITH checks AS (
    SELECT
        'daily_scope_tables_locked'::TEXT AS test_name,
        (
            NOT has_table_privilege('anon', 'public.daily_free_access_scopes', 'INSERT,UPDATE,DELETE')
            AND NOT has_table_privilege('authenticated', 'public.daily_free_access_scopes', 'INSERT,UPDATE,DELETE')
            AND NOT has_table_privilege('anon', 'public.daily_10_sets', 'INSERT,UPDATE,DELETE')
            AND NOT has_table_privilege('authenticated', 'public.daily_10_sets', 'INSERT,UPDATE,DELETE')
            AND NOT has_table_privilege('anon', 'public.daily_plan_day_bindings', 'INSERT,UPDATE,DELETE')
            AND NOT has_table_privilege('authenticated', 'public.daily_plan_day_bindings', 'INSERT,UPDATE,DELETE')
        ) AS passed,
        'client write grants must remain closed'::TEXT AS detail

    UNION ALL

    SELECT
        'daily_scope_unique_per_user_day',
        EXISTS (
            SELECT 1
            FROM pg_constraint c
            JOIN pg_class t ON t.oid = c.conrelid
            JOIN pg_namespace n ON n.oid = t.relnamespace
            WHERE n.nspname = 'public'
              AND t.relname = 'daily_free_access_scopes'
              AND c.contype = 'p'
        ),
        'daily_free_access_scopes primary key enforces one scope per user/day'

    UNION ALL

    SELECT
        'daily_10_unique_per_user_day',
        EXISTS (
            SELECT 1
            FROM pg_constraint c
            JOIN pg_class t ON t.oid = c.conrelid
            JOIN pg_namespace n ON n.oid = t.relnamespace
            WHERE n.nspname = 'public'
              AND t.relname = 'daily_10_sets'
              AND c.contype = 'p'
        ),
        'daily_10_sets primary key enforces one set per user/day'

    UNION ALL

    SELECT
        'legacy_daily_plan_generator_closed',
        NOT has_function_privilege('authenticated', 'public.generate_daily_plan(character varying)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public.get_daily_plan_free_questions(character varying)', 'EXECUTE'),
        'authenticated clients cannot mint exam-specific fallback plans'

    UNION ALL

    SELECT
        'global_daily_plan_rpc_open',
        has_function_privilege('authenticated', 'public.generate_global_daily_plan(character varying)', 'EXECUTE')
        AND has_function_privilege('authenticated', 'public.get_global_daily_plan_free_questions()', 'EXECUTE'),
        'only global daily plan entry points remain client-callable'

    UNION ALL

    SELECT
        'daily_plan_answer_uses_binding',
        POSITION(
            'daily_plan_day_bindings'
            IN pg_get_functiondef('public.submit_practice_answer(uuid,character varying,character varying,uuid)'::regprocedure)
        ) > 0,
        'daily plan answer authorization is bound to the one global plan'
)
SELECT
    test_name,
    CASE WHEN passed THEN 'PASS' ELSE 'FAIL' END AS status,
    detail
FROM checks
ORDER BY test_name;
