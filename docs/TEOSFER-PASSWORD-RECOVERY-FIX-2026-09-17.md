# TEOSFER — Password Recovery Fix — 2026-09-17

Scope: only the missing public password-recovery flow discovered after Turnstile production smoke testing.

Implemented:
- `/reset-password`: public email form protected by Cloudflare Turnstile; sends `captchaToken` to Supabase Auth.
- `/auth/recovery`: PKCE code exchange endpoint with token-hash recovery fallback, fixed same-site destination, and no-store response.
- `/update-password`: validates an authenticated recovery session, enforces the live 10+ character complexity rule, confirms the password, updates via Supabase Auth, then ends the local recovery session.
- Existing Settings password-reset request now uses the same recovery callback.
- Static verification: `npm run verify:password-recovery` and the existing `npm run verify:auth-captcha`.

Not changed:
- Database schema, RLS, RPCs, commerce, Premium, Duel, Leitner, or other completed blocks.
- No production deployment or Supabase production configuration change is included in this code package.
