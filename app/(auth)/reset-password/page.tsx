"use client";

import React, { useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import OfficialBrandLogo from "@/components/brand/OfficialBrandLogo";
import TurnstileChallenge, {
  type TurnstileChallengeHandle,
} from "@/components/auth/TurnstileChallenge";
import { supabase } from "@/lib/supabaseClient";
import { getAuthErrorMessage } from "@/lib/auth-error-message";
import { clearUserSessionStorage } from "@/lib/exam-type";
import { useClientReady } from "@/lib/use-client-ready";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Mail,
} from "lucide-react";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const clientReady = useClientReady();

  const captchaRef = useRef<TurnstileChallengeHandle>(null);

  const queryErrorMsg = useMemo(() => {
    if (!clientReady) return null;

    const recoveryError = new URLSearchParams(window.location.search).get("error");

    if (recoveryError === "recovery_invalid") {
      return "Şifre yenileme bağlantısı geçersiz veya süresi dolmuş. Yeni bir bağlantı isteyin.";
    }

    if (recoveryError === "recovery_unavailable") {
      return "Şifre yenileme şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.";
    }

    return null;
  }, [clientReady]);

  const displayedErrorMsg = errorMsg ?? (successMsg ? null : queryErrorMsg);

  const handleResetPassword = async (event: React.FormEvent) => {
    event.preventDefault();

    setErrorMsg(null);
    setSuccessMsg(null);

    if (!captchaToken) {
      setErrorMsg("Lütfen güvenlik doğrulamasını tamamlayın.");
      return;
    }

    setLoading(true);

    try {
      const configuredSiteUrl = (
        process.env.NEXT_PUBLIC_SITE_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        ""
      )
        .trim()
        .replace(/\/+$/, "");

      const isNative = Capacitor.isNativePlatform();
      const baseRecoveryRedirect =
        isNative && configuredSiteUrl
          ? `${configuredSiteUrl}/auth/recovery`
          : `${window.location.origin}/auth/recovery`;

      const recoveryRedirect =
        isNative && Capacitor.getPlatform() === "android"
          ? `${baseRecoveryRedirect}?platform=android`
          : baseRecoveryRedirect;

      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: recoveryRedirect,
          captchaToken,
        }
      );

      if (error) {
        throw error;
      }

      // Kullanıcının sistemde kayıtlı olup olmadığını açığa çıkarmamak için
      // güvenlik gereği genel bir yanıt gösterilir.
      setSuccessMsg(
        "E-posta adresi sistemde kayıtlıysa şifre yenileme bağlantısı gönderildi. Gelen kutunuzu kontrol edin."
      );
    } catch (error: unknown) {
      setErrorMsg(getAuthErrorMessage(error, "reset"));
    } finally {
      setLoading(false);
      setCaptchaToken(null);
      captchaRef.current?.reset();
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 py-4 sm:py-6 bg-[var(--ts-bg)] transition-colors relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-[var(--ts-brand)]/[0.10] rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-[var(--ts-teal)]/[0.07] rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 mx-auto w-full max-w-[380px]">
        <div className="space-y-5">
          <div className="text-center">
            <OfficialBrandLogo
              width={48}
              priority
              className="mx-auto mb-3 !w-[min(52vw,190px)] max-w-full [&_img]:!w-full [&_svg]:!w-full"
            />

            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-white tracking-tight">
              Şifremi Unuttum
            </h1>
          </div>

          {displayedErrorMsg && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[var(--ts-border)] bg-transparent px-3.5 py-3 text-sm font-medium text-slate-700 dark:text-slate-200">
              <AlertCircle
                size={16}
                className="mt-0.5 shrink-0 text-rose-500"
              />
              <span>{displayedErrorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div role="status" className="flex items-start gap-2.5 rounded-xl border border-[var(--ts-border)] bg-transparent px-3.5 py-3 text-sm font-medium text-slate-700 dark:text-slate-200">
              <CheckCircle2
                size={16}
                className="mt-0.5 shrink-0 text-emerald-500"
              />
              <span>{successMsg}</span>
            </div>
          )}

          <form
            onSubmit={handleResetPassword}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-700 dark:text-slate-300 block">
                E-Posta Adresi
              </label>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail size={16} />
                </div>

                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder="E-posta adresiniz"
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-900 dark:text-white text-base font-semibold focus:outline-none focus:border-[var(--ts-brand)] focus:ring-4 focus:ring-[var(--ts-brand-soft)] transition"
                />
              </div>
            </div>

            <TurnstileChallenge
              ref={captchaRef}
              onTokenChange={setCaptchaToken}
              className="flex min-h-[65px] justify-center"
            />

            <button
              type="submit"
              disabled={loading || !captchaToken}
              className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? "Gönderiliyor..."
                : "Şifre Yenileme Bağlantısı Gönder"}
            </button>
          </form>

          <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={async () => {
                const {
                  data: { session },
                } = await supabase.auth.getSession();

                if (session) {
                  const { error } = await supabase.auth.signOut({
                    scope: "local",
                  });

                  if (error) {
                    console.error(
                      "Giriş ekranına dönmeden önce çıkış yapılamadı:",
                      error
                    );
                    return;
                  }
                  clearUserSessionStorage();
                }

                window.location.replace("/sign-in");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-black text-[var(--ts-brand-strong)] dark:text-[var(--ts-brand-strong)] hover:underline"
            >
              <ArrowLeft size={14} />
              Giriş ekranına dön
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
