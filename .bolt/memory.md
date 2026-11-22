# Project memory

## Product intent & audience

- TEOSFER: exam/test preparation app with questions, subjects, exam tests, test sessions, competitive duels, and premium entitlements.
- Mobile + web deployment: Vercel (web) + Capacitor → Google Play (Android).
- User-facing features include profiles, question content, timed test sessions, duels, premium subscriptions.

## Brand personality & voice

- User communicates in Turkish; project naming and domain terms are Turkish.
- Tone: direct, verification-first, cautious about production safety.

## Visual design & UX direction

- Next.js front-end; Supabase client via `lib/supabaseClient.ts` and `proxy.ts` (connection from env vars).
- Mobile wrapper via Capacitor for Google Play distribution.
- No specific aesthetic/typography details inferred yet.

## Decisions, constraints & rationale

- Infrastructure stack to preserve: GitHub + Vercel + Supabase + Capacitor + Google Play. Do not disrupt.
- Strict no-change policy until explicit user approval: no SQL writes, no migrations, no file edits, no deployments, no schema/security changes.
- Bolt-connected Supabase is NOT production: 48 tables with correct schema but all data tables empty (profiles, questions, subjects, exam_tests, test_sessions, duels = 0 rows). Only 35 migrations applied; production has 120+. Last applied ~early October; `20261005104821_shared_api_rate_limits` and `20261006155246_add_play_integrity_rate_limit` not applied.
- Bolt DB: PostgreSQL 17.12, `postgres` user, admin-level access; RLS enabled on all tables; 141 indexes, 65 functions, 11 triggers readable.
- Full read/write/SQL/migration tool access confirmed on Bolt-connected project (read-only used so far).
- Safe development path agreed: develop and test on empty Bolt Supabase project first; production Supabase accessed only via Vercel env vars, untouched from this channel.

## Open questions & assumptions

- Connected Supabase Project ID and URL cannot be directly verified via available tools; inferred as non-production from empty data + missing migrations.
- Vercel production env var values (real Supabase URL/keys) not visible from this environment — assumed to point to a different, populated production project.
- GitHub repo not present as a git repo in this Bolt workspace; original repo untouched.
- Next development steps not yet decided; awaiting user direction on which features/migrations to work on.