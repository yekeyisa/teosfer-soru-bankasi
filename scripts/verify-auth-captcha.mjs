import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const failures = [];
const pass = (condition, message) => {
  if (!condition) failures.push(message);
};

const component = read("components/auth/TurnstileChallenge.tsx");
const signIn = read("app/(auth)/sign-in/page.tsx");
const signUp = read("app/(auth)/sign-up/page.tsx");
const passwordPolicy = fs.existsSync(path.join(root, "lib/password-policy.ts"))
  ? read("lib/password-policy.ts")
  : "";
const signUpWithPolicy = `${signUp}\n${passwordPolicy}`;
const resetPassword = read("app/(auth)/reset-password/page.tsx");
const settings = read("app/panel/ayarlar/page.tsx");
const releaseCheck = read("scripts/android-release-check.mjs");

pass(component.includes("NEXT_PUBLIC_TURNSTILE_SITE_KEY"), "Turnstile site key environment-driven değil");
pass(component.includes("challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"), "Cloudflare Turnstile resmi client endpoint eksik");
pass(component.includes('"expired-callback"'), "Expired CAPTCHA token fail-closed değil");
pass(component.includes('"error-callback"'), "CAPTCHA widget error fail-closed değil");
pass(!component.includes("TURNSTILE_SECRET") && !component.includes("CLOUDFLARE_SECRET"), "CAPTCHA secret client tarafına sızmış");

pass(signIn.replace(/\s+/g, "").includes("options:{captchaToken,}"), "signInWithPassword captchaToken göndermiyor");
pass(signIn.includes("disabled={loading || !captchaToken}"), "Giriş CAPTCHA tokensız fail-closed değil");
pass(signUp.includes("captchaToken,"), "signUp captchaToken göndermiyor");
pass(signUp.includes("disabled={loading || !captchaToken}"), "Kayıt CAPTCHA tokensız fail-closed değil");
pass(signUp.includes("getPasswordValidationMessage"), "Kayıt ekranı parola doğrulama yardımcısını çağırmıyor");
pass(/password\.length\s*<\s*(?:10|PASSWORD_MIN_LENGTH)/.test(signUpWithPolicy), "Kayıt ekranı production parola minimumu ile eşleşmiyor");
pass(signUpWithPolicy.includes("/[^A-Za-z0-9]/.test(password)"), "Kayıt ekranı sembol gereksinimini doğrulamıyor");
pass(resetPassword.includes("captchaToken,"), "Public resetPasswordForEmail captchaToken göndermiyor");
pass(resetPassword.includes("disabled={loading || !captchaToken}"), "Public şifre sıfırlama CAPTCHA tokensız fail-closed değil");
pass(settings.includes('href="/reset-password"'), "Ayarlar şifre yenileme akışı güvenli public reset sayfasına gitmiyor");

pass(releaseCheck.includes("NEXT_PUBLIC_TURNSTILE_SITE_KEY"), "Production release gate Turnstile site key istemiyor");
pass(releaseCheck.includes("1x00000000000000000000AA"), "Production release gate Cloudflare test key'ini engellemiyor");

if (failures.length) {
  console.error("AUTH CAPTCHA VERIFY: FAIL");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("AUTH CAPTCHA VERIFY: PASS");
