import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const args = new Set(process.argv.slice(2));
const storeMode = args.has("--store");
const deploymentMode = args.has("--deployment");

const failures = [];
const warnings = [];
const passes = [];

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function pngDimensions(relativePath) {
  const buffer = fs.readFileSync(path.join(root, relativePath));
  if (buffer.length < 24 || buffer.toString("ascii", 1, 4) !== "PNG") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function expect(condition, message) {
  if (condition) passes.push(message);
  else failures.push(message);
}

function env(name) {
  return process.env[name]?.trim() || "";
}

function requireEnv(name, validator, hint) {
  const value = env(name);
  if (!value) {
    failures.push(`${name} eksik${hint ? ` — ${hint}` : ""}`);
    return "";
  }

  if (validator && !validator(value)) {
    failures.push(`${name} geçersiz${hint ? ` — ${hint}` : ""}`);
  } else {
    passes.push(`${name} hazır`);
  }

  return value;
}

function isProductionHttpsUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !["localhost", "127.0.0.1", "0.0.0.0"].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

function parseMapping(value) {
  const result = new Map();
  for (const entry of value.split(",").map((item) => item.trim()).filter(Boolean)) {
    const separator = entry.lastIndexOf("=");
    if (separator <= 0 || separator >= entry.length - 1) return null;
    const key = entry.slice(0, separator).trim();
    const mapped = entry.slice(separator + 1).trim();
    if (!key || !mapped || result.has(key)) return null;
    result.set(key, mapped);
  }
  return result.size > 0 ? result : null;
}

function hasPlaceholder(value) {
  return /[<>]|REAL_|PLACEHOLDER|example|your[-_]/i.test(value);
}

function isProductionTurnstileSiteKey(value) {
  const cloudflareTestKeys = new Set([
    "1x00000000000000000000AA",
    "2x00000000000000000000AB",
    "3x00000000000000000000FF",
  ]);
  return value.length >= 10 && !hasPlaceholder(value) && !cloudflareTestKeys.has(value);
}

const packageJson = JSON.parse(read("package.json"));
const capacitorConfig = read("capacitor.config.ts");
const manifest = read("android/app/src/main/AndroidManifest.xml");
const appGradle = read("android/app/build.gradle");
const androidVariables = read("android/variables.gradle");
const publicIndex = read("public/index.html");
const duelPage = read("app/duello/page.tsx");
const marketPage = read("app/panel/market/page.tsx");
const settingsPage = read("app/panel/ayarlar/page.tsx");
const accountDeleteRoute = read("app/api/account/delete/route.ts");
const accountDeletePage = read("app/marketing/hesap-silme/page.tsx");
const privacyPage = read("app/marketing/gizlilik-politikasi/page.tsx");
const revenueCatWebhook = read("app/api/revenuecat/webhook/route.ts");
const admobRewardedSsvRoute = read("app/api/admob/rewarded-ssv/route.ts");
const mobileRevenueCat = read("lib/mobile/revenuecat.ts");
const finalPlayChecklist = read("docs/TEOSFER-FINAL-PLAY-CONSOLE-CHECKLIST-2026-09-15.md");
const rootGitignore = read(".gitignore");
const androidGitignore = read("android/.gitignore");
const playIconDimensions = pngDimensions("store/google-play/assets/app-icon-512.png");
const featureGraphicDimensions = pngDimensions("store/google-play/assets/feature-graphic-1024x500.png");

expect(packageJson.dependencies?.["@revenuecat/purchases-capacitor"], "RevenueCat Capacitor SDK dependency present");
expect(packageJson.dependencies?.["@capacitor/android"], "Capacitor Android dependency present");
expect(capacitorConfig.includes('appId: "com.teosfer.app"'), "Capacitor appId is com.teosfer.app");
expect(androidVariables.includes("targetSdkVersion = 36"), "Android targetSdk is API 36");
expect(androidVariables.includes("compileSdkVersion = 36"), "Android compileSdk is API 36");
expect(manifest.includes('android:launchMode="singleTop"'), "MainActivity launchMode is singleTop");
expect(manifest.includes('android:allowBackup="false"'), "Android backup is disabled");
expect(manifest.includes('android:usesCleartextTraffic="${usesCleartextTraffic}"'), "Cleartext traffic is build-type controlled");
expect(appGradle.includes("TEOSFER_UPLOAD_STORE_FILE"), "Release signing is environment-driven");
expect(appGradle.includes("TEOSFER_VERSION_CODE"), "Android versionCode is environment-driven");
expect(appGradle.includes("TEOSFER_VERSION_NAME"), "Android versionName is environment-driven");
expect(appGradle.includes("TEOSFER_ADMOB_ANDROID_APP_ID"), "Production AdMob application ID is environment-driven");
expect(appGradle.includes("verifyTeosferReleaseConfig"), "Release Gradle task is fail-closed");
expect(!publicIndex.includes("teosfer-soru-bankasi.vercel.app"), "Local Capacitor fallback has no hard-coded production redirect");
expect(duelPage.includes("NEXT_PUBLIC_ADMOB_ANDROID_REWARDED_AD_ID"), "Rewarded AdMob unit ID is environment-driven");
expect(duelPage.includes("start_duel_rewarded_ad_v2"), "Rewarded ad session uses SSV-aware server RPC");
expect(duelPage.includes("ssv:"), "Rewarded ad request passes AdMob SSV options");
expect(!duelPage.includes('"complete_duel_rewarded_ad"'), "Client cannot directly invoke rewarded-ad grant RPC");
expect(admobRewardedSsvRoute.includes("verifier-keys.json"), "AdMob SSV route verifies callbacks with Google public keys");
expect(admobRewardedSsvRoute.includes("grant_duel_rewarded_ad_verified"), "AdMob SSV route grants through service-only RPC");
expect(mobileRevenueCat.includes('type: "NON_SUBSCRIPTION"'), "RevenueCat one-time credit catalog uses NON_SUBSCRIPTION products");
expect(mobileRevenueCat.includes("purchaseStoreProduct"), "RevenueCat one-time credit purchase flow is present");
expect(revenueCatWebhook.includes("apply_revenuecat_credit_event"), "RevenueCat credit fulfillment is server-webhook driven");
expect(revenueCatWebhook.includes('providerEventType === "TRANSFER"'), "RevenueCat cross-account TRANSFER events fail closed");
expect(finalPlayChecklist.includes("Keep with original App User ID"), "RevenueCat strict restore ownership is documented as a launch gate");
expect(marketPage.includes("purchaseNativeCreditPackage"), "Android market uses Google Play credit purchase flow");
expect(fs.existsSync(path.join(root, "supabase/migrations/20260915160000_mobile_credit_console_ready.sql")), "Server-authoritative RevenueCat credit migration is present");
expect(rootGitignore.includes("*.jks") && androidGitignore.includes("*.jks"), "Upload keystore files are ignored by Git");
const normalizedAccountDeleteRoute = accountDeleteRoute.replace(/\s+/g, "");

const localAccountDeleteIndex =
  normalizedAccountDeleteRoute.indexOf(
    "admin.auth.admin.deleteUser("
  );

const revenueCatDeleteIndex =
  normalizedAccountDeleteRoute.indexOf(
    "deleteRevenueCatCustomer("
  );

expect(
  normalizedAccountDeleteRoute.includes("createAdminClient()") &&
    localAccountDeleteIndex >= 0,
  "Server-authoritative account deletion route is present"
);

expect(
  localAccountDeleteIndex >= 0 &&
    revenueCatDeleteIndex > localAccountDeleteIndex,
  "RevenueCat customer deletion runs after app-account deletion"
);
expect(settingsPage.includes('/api/account/delete'), "In-app account deletion path is present");
expect(
  accountDeletePage.includes("Hesap silme") &&
    accountDeletePage.includes("mailto:${SUPPORT_EMAIL}"),
  "Public account deletion web resource is present"
);
expect(privacyPage.includes('/marketing/hesap-silme'), "Privacy policy links to account deletion resource");
expect(playIconDimensions?.width === 512 && playIconDimensions?.height === 512, "Google Play app icon is 512x512 PNG");
expect(featureGraphicDimensions?.width === 1024 && featureGraphicDimensions?.height === 500, "Google Play feature graphic is 1024x500 PNG");
expect(fs.existsSync(path.join(root, "store/google-play/listing-tr.md")), "Google Play Turkish store listing draft is present");
expect(fs.existsSync(path.join(root, "scripts/create-upload-key.ps1")), "Secure local upload-key creation script is present");
expect(fs.existsSync(path.join(root, "scripts/build-android-store-release.ps1")), "One-command signed store AAB script is present");

if (storeMode) {
  const serverUrl = requireEnv(
    "CAPACITOR_SERVER_URL",
    isProductionHttpsUrl,
    "HTTPS production URL olmalı"
  );

  requireEnv("TEOSFER_VERSION_CODE", (value) => /^\d+$/.test(value) && Number(value) > 0, "pozitif tam sayı olmalı");
  requireEnv("TEOSFER_VERSION_NAME", (value) => value.length > 0, "boş olamaz");
  requireEnv("TEOSFER_UPLOAD_STORE_FILE", (value) => fs.existsSync(path.resolve(value)), "keystore dosyası mevcut olmalı");
  requireEnv("TEOSFER_UPLOAD_STORE_PASSWORD", (value) => value.length >= 1);
  requireEnv("TEOSFER_UPLOAD_KEY_ALIAS", (value) => value.length >= 1);
  requireEnv("TEOSFER_UPLOAD_KEY_PASSWORD", (value) => value.length >= 1);
  requireEnv(
    "TEOSFER_ADMOB_ANDROID_APP_ID",
    (value) => /^ca-app-pub-\d+~\d+$/.test(value) && value !== "ca-app-pub-3940256099942544~3347511713",
    "gerçek Android AdMob app ID olmalı; test ID kabul edilmez"
  );

  if (serverUrl && fs.existsSync(path.join(root, "android/app/src/main/assets/capacitor.config.json"))) {
    try {
      const generated = JSON.parse(read("android/app/src/main/assets/capacitor.config.json"));
      if (generated?.server?.url === serverUrl) {
        passes.push("Generated Capacitor config production server URL ile eşleşiyor");
      } else {
        failures.push("Generated Capacitor config güncel CAPACITOR_SERVER_URL ile eşleşmiyor; npm run android:sync çalıştırılmalı");
      }
    } catch {
      failures.push("Generated Capacitor config okunamadı");
    }
  } else if (serverUrl) {
    warnings.push("Generated Capacitor config bulunamadı; store build öncesi npm run android:sync çalıştırılmalı");
  }
}

if (deploymentMode) {
  const appUrl = requireEnv("NEXT_PUBLIC_APP_URL", isProductionHttpsUrl, "HTTPS production URL olmalı");
  const capacitorServerUrl = requireEnv(
    "CAPACITOR_SERVER_URL",
    isProductionHttpsUrl,
    "Android wrapper final HTTPS production URL kullanmalı"
  );
  if (appUrl && capacitorServerUrl) {
    if (appUrl.replace(/\/$/, "") === capacitorServerUrl.replace(/\/$/, "")) {
      passes.push("Capacitor server URL production app URL ile eşleşiyor");
    } else {
      failures.push("CAPACITOR_SERVER_URL ve NEXT_PUBLIC_APP_URL aynı production host olmalı");
    }
  }

  requireEnv("NEXT_PUBLIC_SUPABASE_URL", isProductionHttpsUrl, "HTTPS production Supabase URL olmalı");
  requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", (value) => value.length >= 20, "public anon/publishable key");
  requireEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", isProductionTurnstileSiteKey, "gerçek Cloudflare Turnstile public site key; test key kabul edilmez");
  requireEnv("SUPABASE_SERVICE_ROLE_KEY", (value) => value.length >= 20, "server-only service role key");

  requireEnv("NEXT_PUBLIC_REVENUECAT_ANDROID_API_KEY", (value) => value.length > 8 && !hasPlaceholder(value), "RevenueCat Android public SDK key");
  requireEnv("NEXT_PUBLIC_REVENUECAT_ENTITLEMENT_KEY", (value) => value === "premium", "premium olmalı");
  requireEnv(
    "TEOSFER_ADMOB_ANDROID_APP_ID",
    (value) => /^ca-app-pub-\d+~\d+$/.test(value) && value !== "ca-app-pub-3940256099942544~3347511713",
    "gerçek Android AdMob app ID olmalı; test ID kabul edilmez"
  );
  requireEnv(
    "NEXT_PUBLIC_ADMOB_ANDROID_REWARDED_AD_ID",
    (value) => /^ca-app-pub-\d+\/\d+$/.test(value) && value !== "ca-app-pub-3940256099942544/5224354917",
    "gerçek rewarded ad unit ID olmalı; test ID kabul edilmez"
  );

  if (env("NEXT_PUBLIC_ADMOB_TEST_MODE") === "true") {
    failures.push("NEXT_PUBLIC_ADMOB_TEST_MODE production deployment için true olamaz");
  } else {
    passes.push("AdMob production test mode disabled");
  }

  requireEnv("REVENUECAT_WEBHOOK_AUTH", (value) => value.length >= 16 && !hasPlaceholder(value), "server secret");
  requireEnv("REVENUECAT_WEBHOOK_HMAC_SECRET", (value) => value.length >= 16 && !hasPlaceholder(value), "server secret");
  requireEnv("REVENUECAT_SECRET_API_KEY", (value) => value.length >= 16 && !hasPlaceholder(value), "server-only RevenueCat secret API key");
  requireEnv("REVENUECAT_ALLOWED_APP_ID", (value) => value.length >= 1 && value.length <= 255 && !hasPlaceholder(value), "RevenueCat dashboard app ID");
  requireEnv("REVENUECAT_ENTITLEMENT_KEY", (value) => value === "premium", "premium olmalı");

  const subscriptionMapRaw = requireEnv(
    "REVENUECAT_PRODUCT_PLAN_MAP",
    (value) => {
      const map = parseMapping(value);
      return Boolean(
        map &&
        !hasPlaceholder(value) &&
        [...map.values()].includes("premium_monthly") &&
        [...map.values()].includes("premium_annual")
      );
    },
    "gerçek monthly/annual ürün eşlemesi gerekli"
  );
  const creditMapRaw = requireEnv(
    "REVENUECAT_CREDIT_PRODUCT_MAP",
    (value) => Boolean(parseMapping(value)) && !hasPlaceholder(value),
    "Google Play one-time product -> credit_packages.id eşlemesi gerekli"
  );
  const publicCreditMapRaw = requireEnv(
    "NEXT_PUBLIC_REVENUECAT_CREDIT_PRODUCT_MAP",
    (value) => Boolean(parseMapping(value)) && !hasPlaceholder(value),
    "client yalnız ürün kataloğunu bulmak için aynı public eşlemeyi kullanır"
  );
  const allowedRaw = requireEnv(
    "REVENUECAT_ALLOWED_PRODUCT_IDS",
    (value) => value.split(",").some((item) => item.trim()) && !hasPlaceholder(value),
    "subscription ve one-time ürünlerin bağımsız allowlist'i"
  );

  const subscriptionMap = parseMapping(subscriptionMapRaw || "");
  const creditMap = parseMapping(creditMapRaw || "");
  const publicCreditMap = parseMapping(publicCreditMapRaw || "");
  if (creditMap && publicCreditMap) {
    const normalize = (map) =>
      [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
    if (JSON.stringify(normalize(creditMap)) === JSON.stringify(normalize(publicCreditMap))) {
      passes.push("RevenueCat private/public credit product mappings match");
    } else {
      failures.push("RevenueCat private/public credit product mappings eşleşmiyor");
    }
  }

  if (subscriptionMap && creditMap) {
    const overlapping = [...creditMap.keys()].filter((id) => subscriptionMap.has(id));
    if (overlapping.length === 0) passes.push("Subscription ve credit product IDs ayrık");
    else failures.push(`Aynı RevenueCat product ID hem Premium hem kredi için eşlenmiş: ${overlapping.join(", ")}`);
  }

  if (allowedRaw && subscriptionMap && creditMap) {
    const allowed = new Set(allowedRaw.split(",").map((item) => item.trim()).filter(Boolean));
    const required = [...subscriptionMap.keys(), ...creditMap.keys()];
    const missing = required.filter((id) => !allowed.has(id));
    if (missing.length === 0) passes.push("RevenueCat explicit allowlist tüm mapped ürünleri kapsıyor");
    else failures.push(`REVENUECAT_ALLOWED_PRODUCT_IDS mapped ürünleri eksik: ${missing.join(", ")}`);
  }

  requireEnv("IYZICO_API_KEY", (value) => value.length > 0 && !hasPlaceholder(value));
  requireEnv("IYZICO_SECRET_KEY", (value) => value.length > 0 && !hasPlaceholder(value));
  requireEnv(
    "IYZICO_URI",
    (value) => isProductionHttpsUrl(value) && !/sandbox/i.test(value),
    "production Iyzico HTTPS endpoint gerekli"
  );
}


console.log("TEOSFER Android release readiness");
console.log(`Mode: ${storeMode ? "store" : deploymentMode ? "deployment" : "source"}`);
console.log("");

for (const item of passes) console.log(`PASS  ${item}`);
for (const item of warnings) console.log(`WARN  ${item}`);
for (const item of failures) console.log(`FAIL  ${item}`);

console.log("");
console.log(`${passes.length} PASS, ${warnings.length} WARN, ${failures.length} FAIL`);

if (failures.length > 0) process.exit(1);
