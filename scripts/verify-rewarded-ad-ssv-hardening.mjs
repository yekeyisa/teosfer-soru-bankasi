import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const failures = [];
const passes = [];
const expect = (condition, message) => (condition ? passes : failures).push(message);

const duel = read("app/duello/page.tsx");
const route = read("app/api/admob/rewarded-ssv/route.ts");
const migration = read("supabase/migrations/20260918040959_rewarded_ad_ssv_foundation_g.sql");
const cutover = read("supabase/migrations/20260918054454_rewarded_ad_ssv_cutover_g.sql");

expect(duel.includes('"start_duel_rewarded_ad_v2"'), "client starts SSV-aware rewarded session");
expect(duel.includes("ssv:"), "client passes AdMob SSV options");
expect(duel.includes("userId: user.id"), "SSV binds Supabase user id");
expect(duel.includes("customData:"), "SSV binds opaque DB session token");
expect(!duel.includes('"complete_duel_rewarded_ad"'), "client cannot invoke legacy grant RPC");
expect(duel.includes("waitForRewardedAdVerification"), "client waits for server-side settlement");

expect(route.includes("https://www.gstatic.com/admob/reward/verifier-keys.json"), "callback uses official AdMob verifier keys");
expect(route.includes('createVerify("SHA256")'), "callback verifies ECDSA/SHA-256 signature");
expect(route.includes("signedContent"), "callback preserves raw signed query content");
expect(route.includes("grant_duel_rewarded_ad_verified"), "callback settles through service-only RPC");
expect(route.includes("transaction_id"), "callback requires provider transaction id");
expect(route.includes("custom_data"), "callback consumes SSV custom-data token");
expect(route.includes("user_id"), "callback consumes SSV user binding");
expect(route.includes("ADMOB_CONSOLE_VERIFY_USER_ID"), "console verification requires explicit test user sentinel");
expect(route.includes("ADMOB_CONSOLE_VERIFY_CUSTOM_DATA"), "console verification requires explicit test custom-data sentinel");
expect(route.includes("verification_only: true"), "console verification returns an explicit no-reward success response");
expect(
  route.indexOf("await verifyAdMobSignature(callback)") <
    route.indexOf("const isConsoleVerification"),
  "console verification remains behind cryptographic signature verification"
);
expect(
  route.indexOf("const isConsoleVerification") < route.indexOf("createAdminClient()"),
  "console verification exits before any admin DB mutation path"
);
expect(
  route.indexOf("if (isConsoleVerification)") < route.indexOf("const expectedAdUnits = getExpectedAdUnits()"),
  "console test sentinels bypass synthetic payload allowlist checks only after signature verification"
);
expect(
  route.indexOf("if (isConsoleVerification)") < route.indexOf("!UUID_RE.test(userId)"),
  "console test sentinels bypass UUID binding without entering the real reward path"
);

expect(migration.includes("provider_transaction_id"), "DB stores provider transaction id");
expect(migration.includes("rewarded_ad_sessions_provider_transaction_key"), "DB enforces provider transaction uniqueness");
expect(migration.includes("grant_duel_rewarded_ad_verified"), "DB contains verified grant RPC");
expect(migration.includes("TO service_role"), "verified grant is service-role only");
expect(migration.includes("v_session.user_id IS DISTINCT FROM p_user_id"), "grant verifies user/session binding");
expect(migration.includes("v_new_lives := LEAST(5"), "grant caps duel lives at server maximum");
expect(migration.includes("v_session.reward_amount"), "grant uses DB-authoritative reward amount");

expect(cutover.includes("REVOKE ALL ON FUNCTION public.complete_duel_rewarded_ad(uuid)"), "cutover revokes legacy completion RPC");
expect(cutover.includes("REVOKE ALL ON FUNCTION public.start_duel_rewarded_ad()"), "cutover revokes legacy start RPC");

for (const pass of passes) console.log(`PASS: ${pass}`);
if (failures.length) {
  for (const failure of failures) console.error(`FAIL: ${failure}`);
  process.exit(1);
}
console.log(`REWARDED AD SSV HARDENING STATIC VERIFY: PASS (${passes.length} checks)`);
