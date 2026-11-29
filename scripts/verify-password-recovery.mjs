import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const failures = [];
const pass = (condition, message) => {
  if (!condition) failures.push(message);
};

const signIn = read("app/(auth)/sign-in/page.tsx");
const reset = read("app/(auth)/reset-password/page.tsx");
const update = read("app/(auth)/update-password/page.tsx");
const passwordPolicy = fs.existsSync(path.join(root, "lib/password-policy.ts"))
  ? read("lib/password-policy.ts")
  : "";
const updateWithPolicy = `${update}\n${passwordPolicy}`;
const recovery = read("app/auth/recovery/route.ts");
const settings = read("app/panel/ayarlar/page.tsx");

pass(signIn.includes('href="/reset-password"'), "Giriş ekranındaki şifremi unuttum bağlantısı reset route'una gitmiyor");
pass(reset.includes("resetPasswordForEmail"), "Public reset sayfası resetPasswordForEmail çağırmıyor");
pass(reset.includes("captchaToken,"), "Public reset sayfası CAPTCHA token göndermiyor");
pass(reset.includes("disabled={loading || !captchaToken}"), "Public reset formu CAPTCHA olmadan fail-closed değil");
pass(reset.includes('`${window.location.origin}/auth/recovery`'), "Public reset recovery redirect'i aynı origin üzerinde değil");
pass(/kayıtlıysa[\s\S]{0,160}gönderildi/.test(reset), "Public reset yanıtı hesap var/yok bilgisini gizlemiyor");

pass(recovery.includes("exchangeCodeForSession(code)"), "PKCE recovery code exchange eksik");
pass(recovery.includes('type === "recovery"'), "Recovery OTP tipi recovery ile sınırlandırılmamış");
pass(recovery.includes("verifyOtp"), "Token-hash recovery fallback eksik");
pass(recovery.includes('const RECOVERY_DESTINATION = "/update-password"'), "Recovery callback hedefi sabit update-password değil");
pass(!recovery.includes("SUPABASE_SERVICE_ROLE_KEY"), "Recovery callback service-role kullanmamalı");
pass(recovery.includes('Cache-Control", "private, no-store"'), "Recovery callback cache fail-closed değil");

pass(update.includes("supabase.auth.getUser()"), "Yeni şifre sayfası recovery session doğrulamıyor");
pass(update.includes("getPasswordValidationMessage"), "Yeni şifre sayfası parola doğrulama yardımcısını çağırmıyor");
pass(/password\.length\s*>=\s*(?:10|PASSWORD_MIN_LENGTH)/.test(updateWithPolicy), "Yeni şifre sayfası minimum 10 karakter doğrulamıyor");
pass(updateWithPolicy.includes("/[^A-Za-z0-9]/.test(password)"), "Yeni şifre sayfası sembol gereksinimini doğrulamıyor");
pass(update.includes("newPassword !== confirmPassword"), "Yeni şifre doğrulama eşleşmesi yok");
pass(update.includes("supabase.auth.updateUser"), "Yeni şifre sayfası updateUser çağırmıyor");
pass(/signOut\s*\(\s*\{\s*scope\s*:\s*["']local["']\s*,?\s*\}\s*\)/.test(update), "Recovery session başarı sonrası yerel olarak kapatılmıyor");

pass(settings.includes('href="/reset-password"'), "Ayarlar şifre yenileme akışı güvenli public reset sayfasına gitmiyor");


if (failures.length) {
  console.error("PASSWORD RECOVERY VERIFY: FAIL");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("PASSWORD RECOVERY VERIFY: PASS");
