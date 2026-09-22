# TEOSFER — Leitner / Error Notebook Model C — Phase 1

## Canonical identity

`error_notebook` identity is `(user_id, normalized exam_type, question_id)`.
Every notebook mutation acquires the canonical advisory lock first, then the
matching notebook row `FOR UPDATE`, then performs eligibility/due validation.

## Event model

- `LEITNER_CORRECT`: explicit due review; stage 1→2 (+3d), 2→3 (+7d), stage 3 resolves while preserving `next_review_at`.
- `LEITNER_WRONG`: explicit due review; existing row resets to stage 1 (+1d), no insert on missing row.
- `DUE_REVIEW_CORRECT`: AI Coach correct; advances only when an active unresolved row is due by Istanbul calendar day, otherwise notebook NOOP.
- `EXTERNAL_WRONG`: Daily Plan / Daily 10 / formal-test wrong; inserts, resets, or reopens at stage 1 (+1d).

## Writers

Canonical notebook writers are database RPCs only:

- `submit_practice_answer`
- `daily_10_verify_answer`
- `complete_test_session`

The old `/api/test-sessions/[id]/notebook` mutation surface returns HTTP 405 for
POST/PATCH/PUT. Formal-test and Hata Defteri client controls no longer mutate
`error_notebook` directly.

## Due semantics

“Bugün Tekrar” means unresolved and scheduled before the next
`Europe/Istanbul` midnight. A review later on the same calendar day is due now.
The UI uses the same Istanbul calendar-day comparison and refreshes at midnight.

## Verification

- SQL/catalog + helper transition smoke test:
  `supabase/tests/leitner_model_c_phase1_verify.sql`
- External two-connection formal-completion concurrency harness:
  `node scripts/leitner-model-c-concurrency.mjs`

Production deployment is intentionally outside this phase until migration/tests,
regressions, lint, build, and external concurrency validation pass.
