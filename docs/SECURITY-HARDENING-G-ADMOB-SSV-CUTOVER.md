# Security Hardening G — AdMob Rewarded SSV Cutover

Production callback URL:

`https://teosfer-soru-bankasi.vercel.app/api/admob/rewarded-ssv`

## Required order

1. Deploy the R12 web application so the callback route and SSV-aware duel client are live.
2. In AdMob, open the production Android rewarded ad unit and enable Server-Side Verification.
3. Set the SSV callback URL to the production callback URL above.
4. Use AdMob's SSV test tool if available. The endpoint verifies Google's ECDSA signature using the published AdMob public keys.
5. Confirm a real production rewarded-ad event creates/completes only the caller's `rewarded_ad_sessions` row and grants at most the DB-authoritative reward.
6. Production cutover is tracked by `supabase/migrations/20260918054454_rewarded_ad_ssv_cutover_g.sql`; the legacy direct client start/completion RPCs are revoked.
7. Re-run Security Advisor and the fresh local migration/runtime verifier.

## Security invariants

- The client can create only an SSV-bound session through `start_duel_rewarded_ad_v2()`.
- The client cannot call `grant_duel_rewarded_ad_verified(...)`.
- Google callback signature is verified before service-role settlement.
- `user_id` and `custom_data`/SSV token must bind to the same DB session.
- `transaction_id` is unique and replay-safe.
- Provider `reward_amount` is recorded for audit only; granted duel lives come from the DB session rule.
- A completed session cannot grant twice.
- Test-mode ads do not grant server-side rewards.
