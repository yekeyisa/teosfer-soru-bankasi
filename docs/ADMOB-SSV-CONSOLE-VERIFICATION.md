# AdMob SSV Console URL Verification

Use these values only in the AdMob Console **Verify URL** dialog. They are signed by Google and are handled as a no-reward reachability check by the production callback route.

- Callback URL: `https://teosfer-soru-bankasi.vercel.app/api/admob/rewarded-ssv`
- User ID: `teosfer_admob_ssv_verify`
- Custom data: `teosfer_no_reward`

Security properties:

- Google ECDSA/SHA-256 signature verification runs first.
- The exact test sentinel pair returns HTTP 200 with `verification_only: true` before production ad-unit/reward payload checks, because AdMob's Verify URL tool can use synthetic test payload values.
- The test path exits before `createAdminClient()` and never calls `grant_duel_rewarded_ad_verified`.
- Real reward callbacks still require the configured production ad unit, transaction id, safe reward/timestamp fields, UUID-shaped Supabase `user_id`, and opaque UUID `custom_data` session token values.
- Real rewards still settle only through the service-only verified RPC.

Do not use the sentinel values in the app runtime SSV options.
