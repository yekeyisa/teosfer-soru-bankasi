"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import OfficialBrandLogo from "@/components/brand/OfficialBrandLogo";
import TurnstileChallenge, {
  type TurnstileChallengeHandle,
} from "@/components/auth/TurnstileChallenge";
import { supabase } from "@/lib/supabaseClient";
import { getAuthErrorMessage } from "@/lib/auth-error-message";
import {
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
} from "lucide-react";

function getSafeRedirectTarget(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return null;
  }

  try {
    const baseOrigin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://teosfer.local";
    const parsed = new URL(trimmed, baseOrigin);
    if (parsed.origin !== baseOrigin) {
      return null;
    }

    const path = parsed.pathname;
    if (
      path === "/sign-in" ||
      path === "/sign-up" ||
      path === "/reset-password" ||
      path === "/update-password" ||
      path.startsWith("/auth/")
    ) {
      return null;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);

  const captchaRef = useRef<TurnstileChallengeHandle>(null);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      const safeRedirect = getSafeRedirectTarget(
        new URLSearchParams(window.location.search).get("redirectedFrom")
      );
      const oauthDestination = safeRedirect
        ? `${window.location.origin}${safeRedirect}`
        : window.location.origin;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: oauthDestination },
      });
      if (error) throw error;
    } catch (error: unknown) {
      setErrorMsg(getAuthErrorMessage(error, "oauth"));
      setGoogleLoading(false);
    }
  };

  const handleSignIn = async (event: React.FormEvent) => {
    event.preventDefault();

    setErrorMsg(null);

    if (!captchaToken) {
      setErrorMsg("Lütfen güvenlik doğrulamasını tamamlayın.");
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
        options: {
          captchaToken,
        },
      });

      if (error) {
        throw error;
      }

      if (data?.user) {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .maybeSingle();

        if (profileError) {
          /*
           * Rol sorgusu girişi engellememeli: oturum zaten kuruldu.
           * Rol alınamazsa güvenli varsayılan (öğrenci paneli) kullanılır.
           */
          console.warn("Profil rolü alınamadı, varsayılan panele yönlendiriliyor:", profileError.message);
        }

        const isAdmin = profile?.role === "admin";
        const safeRedirect = getSafeRedirectTarget(
          new URLSearchParams(window.location.search).get("redirectedFrom")
        );
        const resolvedRedirect =
          safeRedirect && (!safeRedirect.startsWith("/admin") || isAdmin)
            ? safeRedirect
            : isAdmin
              ? "/admin"
              : "/panel";

        router.replace(resolvedRedirect);
        router.refresh();
        return;
      }
    } catch (error: unknown) {
      setErrorMsg(getAuthErrorMessage(error, "sign-in"));

      setCaptchaToken(null);
      captchaRef.current?.reset();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 py-4 sm:py-6 bg-[var(--ts-bg)] transition-colors relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-[var(--ts-brand)]/[0.10] rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-[var(--ts-teal)]/[0.07] rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 mx-auto w-full max-w-[380px]">
        <div className="space-y-5">
          <div className="text-center space-y-2">
            <OfficialBrandLogo
              width={48}
              priority
              className="mx-auto mb-3 !w-[min(52vw,190px)] max-w-full [&_img]:!w-full [&_svg]:!w-full"
            />

            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-white tracking-tight">
              Aday Girişi
            </h1>

            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
              Çalışmalarına devam etmek için giriş yap.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--ts-border)] bg-transparent px-3.5 py-3 text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              <AlertCircle
                size={16}
                className="mt-0.5 shrink-0 text-rose-500"
              />

              <span>{errorMsg}</span>
            </div>
          )}

          <form
            onSubmit={handleSignIn}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="sign-in-email"
                className="text-xs font-black text-slate-700 dark:text-slate-300 block"
              >
                E-Posta Adresi
              </label>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail size={16} />
                </div>

                <input
                  id="sign-in-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);

                    if (errorMsg) {
                      setErrorMsg(null);
                    }
                  }}
                  placeholder="E-posta adresiniz"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-base font-semibold text-slate-900 transition focus:border-[var(--ts-brand)] focus:outline-none focus:ring-4 focus:ring-[var(--ts-brand-soft)] dark:border-slate-800 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="sign-in-password"
                  className="text-xs font-black text-slate-700 dark:text-slate-300 block"
                >
                  Şifre
                </label>

                <Link
                  href="/reset-password"
                  className="text-[11px] font-bold text-[var(--ts-brand-strong)] dark:text-[var(--ts-brand-strong)] hover:underline"
                >
                  Şifremi Unuttum?
                </Link>
              </div>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock size={16} />
                </div>

                <input
                  id="sign-in-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);

                    if (errorMsg) {
                      setErrorMsg(null);
                    }
                  }}
                  placeholder="••••••••"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-10 text-base font-semibold text-slate-900 transition focus:border-[var(--ts-brand)] focus:outline-none focus:ring-4 focus:ring-[var(--ts-brand-soft)] dark:border-slate-800 dark:bg-slate-950/60 dark:text-white"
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
                <span>Giriş yapılıyor...</span>
              ) : (
                <>
                  <span>Giriş Yap</span>
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>

          <div className="relative py-1 text-center" aria-hidden="true">
            <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200 dark:border-slate-800 dark:bg-slate-800" />

            <span className="relative bg-[var(--ts-bg)] px-3 text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
              veya
            </span>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
            className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-5 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            {googleLoading ? (
              <span>Google&apos;a bağlanılıyor...</span>
            ) : (
              <>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 18 18"
                  aria-hidden="true"
                >
                  <path
                    d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62Z"
                    fill="#4285F4"
                  />
                  <path
                    d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A8.99 8.99 0 0 0 9 18Z"
                    fill="#34A853"
                  />
                  <path
                    d="M3.97 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33Z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A8.99 8.99 0 0 0 9 0 8.99 8.99 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
                    fill="#EA4335"
                  />
                </svg>
                <span>Google ile Giriş Yap</span>
              </>
            )}
          </button>

          <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 font-medium">
              Hesabın yok mu?{" "}
              <Link
                href="/sign-up"
                className="font-black text-[var(--ts-brand-strong)] dark:text-[var(--ts-brand-strong)] hover:underline"
              >
                Hemen Kayıt Ol
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
