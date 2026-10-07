"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { Capacitor } from "@capacitor/core";
import { useRouter } from "next/navigation";
import OfficialBrandLogo from "@/components/brand/OfficialBrandLogo";
import TurnstileChallenge, {
  type TurnstileChallengeHandle,
} from "@/components/auth/TurnstileChallenge";
import { supabase } from "@/lib/supabaseClient";
import {
  User,
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
} from "lucide-react";

function getPasswordValidationMessage(password: string) {
  if (password.length < 10) {
    return "En az 10 karakter kullanın.";
  }

  if (!/[A-Z]/.test(password)) {
    return "En az bir büyük harf ekleyin.";
  }

  if (!/[a-z]/.test(password)) {
    return "En az bir küçük harf ekleyin.";
  }

  if (!/[0-9]/.test(password)) {
    return "En az bir rakam ekleyin.";
  }

  if (!/[^A-Za-z0-9]/.test(password)) {
    return "En az bir sembol ekleyin.";
  }

  return null;
}

export default function SignUpPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [captchaToken, setCaptchaToken] = useState<string | null>(null);

  const captchaRef = useRef<TurnstileChallengeHandle>(null);

  const handleSignUp = async (event: React.FormEvent) => {
    event.preventDefault();

    setErrorMsg(null);
    setSuccessMsg(null);
    setPasswordError(null);

    if (!captchaToken) {
      setErrorMsg("Lütfen güvenlik doğrulamasını tamamlayın.");
      return;
    }

    const passwordValidationMessage =
      getPasswordValidationMessage(password);

    if (passwordValidationMessage) {
      setPasswordError(passwordValidationMessage);
      return;
    }

    setLoading(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android"
              ? "com.teosfer.app://auth/confirmed"
              : `${window.location.origin}/sign-in`,
            data: {
              full_name: fullName.trim(),
            },
            captchaToken,
          },
        });

      if (authError) {
        throw authError;
      }

      if (authData.user) {
        try {
          await supabase.from("profiles").upsert({
            id: authData.user.id,
            email: email.trim(),
            full_name: fullName.trim(),
            credits: 10,
          });
        } catch (dbErr) {
          console.warn("Profil oluşturma logu:", dbErr);
        }

        if (authData.session) {
          router.replace("/panel");
          router.refresh();
          return;
        }

        setSuccessMsg(
          "Kaydınız oluşturuldu. Hesabınızı etkinleştirmek için e-posta adresinize gönderilen doğrulama bağlantısını açın."
        );
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "";

      if (message.includes("User already registered")) {
        setErrorMsg(
          "Bu e-posta adresi zaten kayıtlı. Lütfen giriş yapın."
        );
      } else {
        setErrorMsg(
          message || "Kayıt olunurken bir hata oluştu."
        );
      }
    } finally {
      setLoading(false);
      setCaptchaToken(null);
      captchaRef.current?.reset();
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 py-4 sm:py-6 bg-[var(--ts-bg)] transition-colors relative overflow-hidden">
      <div className="absolute -top-40 -right-40 w-96 h-96 bg-[var(--ts-brand)]/[0.10] rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-[var(--ts-teal)]/[0.07] rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 mx-auto w-full max-w-[380px]">
        <div className="space-y-5">
          <div className="text-center space-y-2">
            <OfficialBrandLogo
              width={48}
              priority
              className="mx-auto mb-3 !w-[min(52vw,190px)] max-w-full [&_img]:!w-full [&_svg]:!w-full"
            />

            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-white tracking-tight">
              Aday Hesabı Oluştur
            </h1>

            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Çalışmalarına başlamak için hesabını oluştur.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--ts-border)] bg-transparent px-3.5 py-3 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <AlertCircle
                size={16}
                className="mt-0.5 shrink-0 text-rose-500"
              />

              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--ts-border)] bg-transparent px-3.5 py-3 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <Mail
                size={16}
                className="mt-0.5 shrink-0 text-[var(--ts-brand)]"
              />

              <span>{successMsg}</span>
            </div>
          )}

          <form
            onSubmit={handleSignUp}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="sign-up-full-name"
                className="text-xs font-black text-slate-700 dark:text-slate-300 block"
              >
                Ad Soyad
              </label>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User size={16} />
                </div>

                <input
                  id="sign-up-full-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(event) => {
                    setFullName(event.target.value);

                    if (errorMsg) {
                      setErrorMsg(null);
                    }
                  }}
                  placeholder="Adınız ve soyadınız"
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-[var(--ts-brand)] focus:ring-4 focus:ring-[var(--ts-brand-soft)] transition"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sign-up-email"
                className="text-xs font-black text-slate-700 dark:text-slate-300 block"
              >
                E-Posta Adresi
              </label>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail size={16} />
                </div>

                <input
                  id="sign-up-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);

                    if (errorMsg) {
                      setErrorMsg(null);
                    }

                    if (successMsg) {
                      setSuccessMsg(null);
                    }
                  }}
                  placeholder="E-posta adresiniz"
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-[var(--ts-brand)] focus:ring-4 focus:ring-[var(--ts-brand-soft)] transition"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sign-up-password"
                className="text-xs font-black text-slate-700 dark:text-slate-300 block"
              >
                Şifre
              </label>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock size={16} />
                </div>

                <input
                  id="sign-up-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);

                    if (passwordError) {
                      setPasswordError(null);
                    }

                    if (errorMsg) {
                      setErrorMsg(null);
                    }
                  }}
                  placeholder="••••••••"
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby={
                    passwordError
                      ? "sign-up-password-error"
                      : "sign-up-password-help"
                  }
                  className={[
                    "w-full pl-10 pr-10 py-3 rounded-2xl border bg-slate-50 dark:bg-slate-950/60 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-4 transition",
                    passwordError
                      ? "border-rose-300 dark:border-rose-800 focus:border-rose-400 focus:ring-rose-500/10"
                      : "border-slate-200 dark:border-slate-800 focus:border-[var(--ts-brand)] focus:ring-[var(--ts-brand-soft)]",
                  ].join(" ")}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((value) => !value)
                  }
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label={
                    showPassword
                      ? "Şifreyi gizle"
                      : "Şifreyi göster"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={16} />
                  ) : (
                    <Eye size={16} />
                  )}
                </button>
              </div>

              {passwordError ? (
                <p
                  id="sign-up-password-error"
                  className="px-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                >
                  {passwordError}
                </p>
              ) : (
                <p
                  id="sign-up-password-help"
                  className="px-1 text-[10px] font-medium leading-relaxed text-slate-400 dark:text-slate-500"
                >
                  En az 10 karakter; büyük/küçük harf, rakam ve sembol içermeli.
                </p>
              )}
            </div>

            <TurnstileChallenge
              ref={captchaRef}
              onTokenChange={(token) => {
                setCaptchaToken(token);

                if (token && errorMsg) {
                  setErrorMsg(null);
                }
              }}
              className="flex min-h-[65px] justify-center"
            />

            <button
              type="submit"
              disabled={loading || !captchaToken}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <span>Hesap oluşturuluyor...</span>
              ) : (
                <>
                  <span>Hesap Oluştur ve Başla</span>
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>

          <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 font-medium">
              Zaten bir hesabın var mı?{" "}
              <Link
                href="/sign-in"
                className="font-black text-[var(--ts-brand-strong)] dark:text-[var(--ts-brand-strong)] hover:underline"
              >
                Giriş Yap
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}