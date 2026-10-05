import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import "dotenv/config";

const appId =
  process.env.TEOSFER_ADMOB_IOS_APP_ID?.trim() || "";

const apiKey =
  process.env.NEXT_PUBLIC_REVENUECAT_IOS_API_KEY?.trim() || "";

const productMap =
  process.env.NEXT_PUBLIC_REVENUECAT_IOS_CREDIT_PRODUCT_MAP?.trim() || "";

const errors = [];

if (!/^ca-app-pub-\d+~\d+$/.test(appId)) {
  errors.push(
    "TEOSFER_ADMOB_IOS_APP_ID: gerçek iOS AdMob uygulama kimliği gerekli."
  );
}

if (!apiKey.startsWith("appl_")) {
  errors.push(
    "NEXT_PUBLIC_REVENUECAT_IOS_API_KEY: RevenueCat Apple public SDK anahtarı gerekli."
  );
}

if (!productMap) {
  errors.push(
    "NEXT_PUBLIC_REVENUECAT_IOS_CREDIT_PRODUCT_MAP: Apple kredi ürün eşleştirmesi gerekli."
  );
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else if (process.argv.includes("--write")) {
  const path = resolve("ios/App/App/Info.plist");
  let plist = readFileSync(path, "utf8");

  const entry =
    `<key>GADApplicationIdentifier</key>\n` +
    `\t<string>${appId}</string>`;

  const existingEntry =
    /<key>GADApplicationIdentifier<\/key>\s*<string>[^<]*<\/string>/;

  if (existingEntry.test(plist)) {
    plist = plist.replace(existingEntry, entry);
  } else {
    plist = plist.replace(/<dict>/, `<dict>\n\t${entry}`);
  }

  writeFileSync(path, plist);

  console.log(
    "Gerçek iOS AdMob kimliği Info.plist içine yazıldı. " +
    "Mac/Xcode'da derleme ve Apple sandbox testi gereklidir."
  );
} else {
  console.log(
    "iOS değişkenleri mevcut. AdMob kimliğini yazmak için --write kullan."
  );
}