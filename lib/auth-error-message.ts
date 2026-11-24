type AuthAction = "sign-in" | "sign-up" | "oauth" | "reset" | "update";

const AUTH_ERROR_MESSAGES: Array<[RegExp, string]> = [
  [/invalid login credentials/i, "E-posta adresi veya şifre hatalı."],
  [/email not confirmed/i, "E-posta adresiniz henüz doğrulanmamış."],
  [/user already registered/i, "Bu e-posta adresi zaten kayıtlı. Lütfen giriş yapın."],
  [/password should be at least/i, "Şifreniz güvenlik koşullarını karşılamıyor."],
  [/same password/i, "Yeni şifreniz mevcut şifrenizden farklı olmalı."],
  [/rate limit|too many requests|over_email_send_rate_limit/i, "Çok fazla istek gönderildi. Lütfen kısa bir süre sonra tekrar deneyin."],
  [/captcha|turnstile/i, "Güvenlik doğrulaması tamamlanamadı. Lütfen tekrar deneyin."],
  [/network|fetch|timeout|failed to fetch/i, "Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin."],
  [/expired|invalid.*token|token.*invalid/i, "Bu bağlantı geçersiz veya süresi dolmuş. Lütfen yeni bir bağlantı isteyin."],
];

const FALLBACK_MESSAGES: Record<AuthAction, string> = {
  "sign-in": "Giriş şu anda tamamlanamadı. Lütfen tekrar deneyin.",
  "sign-up": "Hesabınız şu anda oluşturulamadı. Lütfen tekrar deneyin.",
  oauth: "Google ile giriş şu anda tamamlanamadı. Lütfen tekrar deneyin.",
  reset: "Şifre yenileme isteği şu anda gönderilemedi. Lütfen tekrar deneyin.",
  update: "Şifreniz şu anda güncellenemedi. Lütfen tekrar deneyin.",
};

export function getAuthErrorMessage(
  error: unknown,
  action: AuthAction
): string {
  const message = error instanceof Error ? error.message : "";
  const matchedMessage = AUTH_ERROR_MESSAGES.find(([pattern]) =>
    pattern.test(message)
  );

  return matchedMessage?.[1] ?? FALLBACK_MESSAGES[action];
}
