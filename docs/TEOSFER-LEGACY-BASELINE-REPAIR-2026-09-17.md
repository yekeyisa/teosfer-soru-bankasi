# TEOSFER Legacy Migration Baseline Repair — 2026-09-17

## Problem

The tracked Supabase migration history begins at `0100_extend_profiles.sql`, but the production database already contained core tables before that history started. A clean local database therefore failed immediately at `0100` because `public.profiles` did not exist.

Production migration history was read-only inspected and also begins at `0100`; the missing core schema was historically created outside the tracked migration chain.

## Repair

Added:

- `supabase/migrations/0000_legacy_core_schema_baseline.sql`
- `supabase/tests/legacy_core_schema_baseline_verify.sql`

The baseline reconstructs the legacy core objects that later tracked migrations assume exist, including profiles, questions, eligibility, blueprint/session tables and the legacy commerce catalog/ledger tables required by the tracked P0 migrations.

The baseline deliberately does **not** pre-create tables whose lifecycle is already represented by later tracked migrations, including:

- `error_notebook`
- `daily_plans`
- `daily_plan_locked_questions`
- `commerce_orders`
- `premium_entitlements`
- `commerce_provider_events`
- `premium_credit_grants`
- `revenuecat_credit_purchases`
- `daily_free_access_scopes`
- `daily_10_sets`
- `daily_plan_day_bindings`

This preserves the historical transitions in `0102` and later migrations, including the Phase 1 conversion from the old `(user_id, question_id)` notebook uniqueness to the canonical `(user_id, exam_type, question_id)` identity.

## Safety

The new baseline is schema-only and additive. It contains no production data copy, no `DROP`, no `TRUNCATE`, no row deletion, and no production deployment action. RLS is enabled on the reconstructed legacy tables; the bootstrap fails closed unless later explicit policies/functions grant access.

## Validation status

Before this repair, Phase 1 already had:

- static source audit: PASS
- local PostgreSQL Model C verification: PASS
- canonical advisory-lock concurrency verification: PASS
- lint: 0 errors
- typecheck: PASS
- Next.js production build: PASS

The remaining validation for this repair is a clean local replay of **all** repository migrations from `0000` through `20260917151220`, followed by `legacy_core_schema_baseline_verify.sql` and the existing Phase 1 verification/concurrency checks. Production remains untouched until a separate explicit deployment authorization.

## Local verification helper

After a fresh local migration replay succeeds, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify-legacy-baseline-phase1.ps1
```

The helper uses the already-running local Supabase PostgreSQL container and does not pull Docker images or access production.

## Replay blocker follow-up (v2)

Fresh replay reached `20260915133000_commerce_authority_pass2.sql` and proved that
three pre-migration commerce RPCs also belonged to the untracked historical
baseline. The baseline now reconstructs these signatures with a safe
`search_path = public, pg_temp`:

- `spend_user_credits(uuid, integer, text)`
- `complete_credit_purchase(uuid, text, text, numeric)`
- `complete_premium_purchase(uuid, text, text, numeric)`

`complete_daily_10_streak(uuid)` is also reconstructed because the Phase 1
Daily 10 answer function delegates streak authority to that legacy helper.

The tracked commerce migrations remain authoritative for final grants. In
particular pass 2 revokes `service_role` execution from the two legacy purchase
completion RPCs and leaves them owner-only. The baseline verifier asserts this
post-replay state.

This follow-up still does not deploy anything to the remote Supabase project.
