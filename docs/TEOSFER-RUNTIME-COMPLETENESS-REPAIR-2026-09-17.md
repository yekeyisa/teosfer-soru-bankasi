# TEOSFER Runtime Completeness Repair — 2026-09-17

## Scope

This repair closes the gap between a successful fresh migration replay and the runtime schema actually used by the application.

Production was queried read-only. No production DDL or data mutation was performed.

## Findings addressed

- Legacy runtime relations missing from migration history (duel tables, catalog unlocks, reports, notes, rewarded-ad sessions, etc.).
- `current_catalog_test_unlocks` view missing from migration history.
- Legacy auth/question/session/duel triggers missing from migration history.
- App-facing legacy RPCs present in production but absent from migration history.
- Legacy RLS policies present in production but absent from migration history.
- Two live-source RPC references that do not exist even in production:
  - `spend_credits` removed from the unused client credit context surface.
  - `get_study_history` replaced with owner-scoped `user_performance` reads.

## Additive migrations

- `20260917180000_legacy_runtime_relations.sql`
- `20260917180100_legacy_runtime_core_helpers.sql`
- `20260917180200_legacy_runtime_duel_rpcs.sql`
- `20260917180300_legacy_runtime_commerce_rpc.sql`
- `20260917180400_legacy_runtime_session_rpcs.sql`
- `20260917180500_legacy_runtime_admin_question_rpcs.sql`
- `20260917180600_legacy_runtime_catalog_generators.sql`
- `20260917180700_legacy_runtime_policies.sql`

Legacy functions are installed only when their exact signature is missing. Existing production function bodies are not replaced by this repair. RLS policies are created only when the named policy is absent.

## Verification

Static checks included in the package:

- `scripts/runtime-completeness-static-audit.mjs`
- `supabase/tests/runtime_completeness_verify.sql`
- `scripts/verify-runtime-completeness.ps1`

The final gate is a fresh local PostgreSQL migration replay plus `verify-runtime-completeness.ps1`. Do not deploy to production until that gate passes and production deployment is separately authorized.
