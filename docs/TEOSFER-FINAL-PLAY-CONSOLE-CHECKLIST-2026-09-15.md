# TEOSFER — Final Google Play / Provider Launch Checklist

Baseline: `b96727a` file tree. This checklist contains only steps that require real provider accounts, real product/key/ID values, or live-store validation. Do not put secrets in the repository.

## 1. Google Play Console

1. Open/verify the Google Play Developer account and create the TEOSFER app.
2. Use package/application id exactly `com.teosfer.app`.
3. Enable Play App Signing.
4. Before opening Console, run `npm run android:upload-key:create` locally to create the upload keystore outside the repository; keep passwords in a password manager. Then provide `TEOSFER_UPLOAD_STORE_FILE`, `TEOSFER_UPLOAD_STORE_PASSWORD`, `TEOSFER_UPLOAD_KEY_ALIAS`, and `TEOSFER_UPLOAD_KEY_PASSWORD` only through local/CI secret environment values.
5. Set a monotonically increasing `TEOSFER_VERSION_CODE` and the intended `TEOSFER_VERSION_NAME` before every uploaded AAB.
6. Create the monthly and annual subscription products/base plans. Keep their real product IDs out of source code; map them through `REVENUECAT_PRODUCT_PLAN_MAP` to `premium_monthly` and `premium_annual`.
7. Create the required one-time Google Play credit products as consumable/non-subscription products. Map each real product ID to an existing `credit_packages.id` through both `NEXT_PUBLIC_REVENUECAT_CREDIT_PRODUCT_MAP` and `REVENUECAT_CREDIT_PRODUCT_MAP`. The two maps must match.
8. Do not attach credit consumables to the Premium entitlement. They are fulfilled by the verified RevenueCat webhook and the server credit ledger.
9. Confirm mobile target/compile SDK remain API 36 or higher at submission time.
10. Upload the prepared store assets from `store/google-play/assets/` and use the reviewed Turkish listing from `store/google-play/listing-tr.md`.
11. Capture final screenshots from the production-like Android build using `store/google-play/screenshots/README.md`; do not use mock data that exposes private user information.
12. In Data Safety, provide the production account-deletion URL `https://<production-host>/marketing/hesap-silme`.

## 2. RevenueCat

1. Create/connect the RevenueCat project and Android app to Google Play.
2. Use Supabase `auth.user.id` as the RevenueCat App User ID; do not use anonymous/customerInfo state as authorization.
3. Create one Premium entitlement named `premium`.
4. Attach only the monthly/annual subscription products to that entitlement and configure the current offering/packages used by the app.
5. Put the Android **public** SDK key in `NEXT_PUBLIC_REVENUECAT_ANDROID_API_KEY`. Never put a RevenueCat secret API key in a `NEXT_PUBLIC_` variable or client bundle.
6. Configure `/api/revenuecat/webhook` as the production webhook. Set its Authorization header to exactly the server value in `REVENUECAT_WEBHOOK_AUTH`.
7. Enable RevenueCat HMAC webhook signing and store the signing secret only as `REVENUECAT_WEBHOOK_HMAC_SECRET` on the server.
8. Create a server-only RevenueCat secret API key for customer-data deletion and store it only as `REVENUECAT_SECRET_API_KEY`; never expose it through `NEXT_PUBLIC_` or the Android bundle.
9. Set `REVENUECAT_ENTITLEMENT_KEY=premium`, the subscription product map, the credit product map, and `REVENUECAT_ALLOWED_PRODUCT_IDS` on the server.
10. Verify every real subscription and credit product ID appears in the independent allowlist and that no product ID is mapped simultaneously as Premium and credit.
11. In **Project Settings → General → Restore Behavior**, select **Keep with original App User ID**. TEOSFER requires an authenticated account and binds each provider transaction to one Supabase user; cross-account RevenueCat transfers are intentionally rejected by the webhook. Do not leave the RevenueCat default transfer behavior enabled.
12. Configure Google Play service credentials in RevenueCat, then configure Google Cloud Pub/Sub and Google Play **Real-time developer notifications (RTDN)** so subscription updates, voided purchases/refunds, and one-time product events reach RevenueCat. Send the Play Console test notification and confirm RevenueCat records the notification before release.
13. Keep RevenueCat **Track new purchases from server-to-server notifications** disabled for the current strict Supabase-UUID identity model unless that identity path is deliberately redesigned and re-tested. TEOSFER creates purchases through the authenticated RevenueCat SDK flow; enabling server-discovered anonymous purchase tracking would require a separate ownership model.

## 3. AdMob

1. Create the Android AdMob app and rewarded ad unit.
2. Set the real app ID as `TEOSFER_ADMOB_ANDROID_APP_ID` for release builds.
3. Set the real rewarded unit ID as `NEXT_PUBLIC_ADMOB_ANDROID_REWARDED_AD_ID`.
4. Ensure `NEXT_PUBLIC_ADMOB_TEST_MODE=false` for production. The release gate must reject Google test IDs.

## 4. Production web / Iyzico / Supabase

1. Configure the production Supabase URL, public anon/publishable key, and server-only service-role key.
2. Set `NEXT_PUBLIC_APP_URL` and `CAPACITOR_SERVER_URL` to the final HTTPS production host; do not use localhost or a temporary preview host for store release.
3. Configure real production Iyzico API/secret values and `IYZICO_URI=https://api.iyzipay.com` (or the production endpoint supplied by Iyzico). Do not use sandbox in production.
4. Perform a real Iyzico checkout/callback test for both a credit package and Premium. Confirm token→order→amount→currency binding, exactly-once settlement, ledger update, and Premium activation.
5. Confirm the deployment platform never exposes `SUPABASE_SERVICE_ROLE_KEY`, Iyzico secrets, RevenueCat webhook secrets, keystore passwords, or other private values to the browser.

## 5. Privacy / Play Data Safety

1. Publish the final privacy policy URL and complete the Play Data Safety form based on the actual production SDK/data flows.
2. Disclose payment/provider processing and the account/profile data actually used by the production app.
3. Verify the in-app account deletion flow and public web deletion resource work on the production host; run `supabase/tests/account_deletion_readiness_verify.sql` against the staging/production-compatible database.
4. Use `store/google-play/data-safety-draft.md` and `store/google-play/content-rating-draft.md` only as preparation aids; reconcile them with the final production SDK/provider configuration.
5. Re-check current Google Play policy requirements at submission time; policy forms and declarations can change independently of the codebase.

## 6. Internal Testing — mandatory live provider matrix

Install the uploaded AAB from the Google Play Internal Testing track; do not validate native billing from a sideloaded debug APK alone.

Test, with real sandbox/test-track provider behavior as appropriate:

- Monthly Premium purchase and server activation.
- Annual Premium purchase and server activation.
- Restore after logout/login and on a second device using the same TEOSFER account.
- Negative ownership test: sign in with a **different TEOSFER account** while using the same Play account and attempt restore/purchase. RevenueCat must keep the purchase with the original App User ID; TEOSFER must not activate Premium or grant credits to the second user, and no `TRANSFER` lifecycle may be accepted.
- Renewal.
- Cancellation without premature loss of access before expiry.
- Expiration.
- Billing issue / grace period behavior supported by the configured Play base plan.
- Refund/revoke and server-side Premium removal at the correct lifecycle point.
- Every one-time credit product purchase: exact package credits plus the server-computed active Premium bonus, if applicable.
- Duplicate/retried RevenueCat webhook: no duplicate credits or entitlement grant.
- Wrong-user/original-transaction claim: rejected.
- Unknown/unmapped product: rejected.
- Credit-product refund/cancellation: no second grant and the ledger records the server reversal policy.
- Premium provider union: an Iyzico entitlement remains active when the mobile provider expires, and vice versa.

## 7. Final release gate

1. Apply all production migrations, including the Android credit-purchase migration, using the normal non-destructive deployment process.
2. Run the SQL/security verification scripts against the intended staging/production-compatible database, including `account_deletion_readiness_verify.sql`.
3. Run `npm run typecheck`, `npm run lint`, `npm run build`, `npm run android:sync`, and `npm run android:release:check:deployment` with the real deployment configuration.
4. With Java 21, run Android debug validation and a real signed `bundleRelease` **without** `-PteosferReleaseCompileOnly=true`.
5. Confirm the release checker reports zero FAIL items, upload the signed production AAB to Internal Testing, execute the live matrix above, then promote only after successful validation.


## 2026 Play registration gate

- Kimlik doğrulamasını tamamla.
- `com.teosfer.app` package adını Play Console'da kaydet/doğrula.
- 30 Eylül 2026 itibarıyla Play package registration zorunluluğunu final release gate olarak kontrol et.
