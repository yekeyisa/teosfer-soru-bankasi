# TEOSFER Auth CAPTCHA Rollout — 2026-09-17

Security Hardening C adds Cloudflare Turnstile to the Supabase Auth entry points used by TEOSFER.

## Protected flows

- Email/password sign-in
- Email/password sign-up
- Password reset email request from Settings

All three flows fail closed when a Turnstile token is absent. Expired or errored challenges clear the token, and a new challenge is required after each Auth request.

## Secrets and configuration

- Client/deployment environment: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` — public site key only.
- Supabase Dashboard: Cloudflare Turnstile **Secret Key** — server-side configuration only.
- Never put the Turnstile Secret Key in a `NEXT_PUBLIC_*` variable, source file, Android bundle, or repository.

## Safe rollout order

1. In Cloudflare Turnstile, create a production widget and allow the final TEOSFER production hostname.
2. Put the real public Site Key in the production deployment environment as `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
3. Deploy this code and smoke-test that the Turnstile widget renders on sign-in, sign-up, and Settings > password reset.
4. In Supabase Dashboard > Authentication > Attack Protection, enable CAPTCHA protection, select Cloudflare Turnstile, and enter the Turnstile Secret Key.
5. Smoke-test successful sign-in, sign-up, and password-reset request, plus a request without a CAPTCHA token to confirm rejection.

Do not enable Supabase CAPTCHA before the production client is deployed with a working Turnstile site key/token flow.

## Validation

Run:

```bash
npm run verify:auth-captcha
npm run lint
npm run typecheck
npm run build
```

Production Android deployment checks also require a real Turnstile Site Key and reject Cloudflare universal testing site keys.
