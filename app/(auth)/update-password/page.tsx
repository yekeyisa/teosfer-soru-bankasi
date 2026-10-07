"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import OfficialBrandLogo from "@/components/brand/OfficialBrandLogo";
import { supabase } from "@/lib/supabaseClient";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
} from "lucide-react";

function isStrongPassword(password: string) {
  return (
    password.length >= 8 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password)
  );
}

function getPasswordValidationMessage(password: string) {
  if (password.length < 8) {
    return "En az 8 karakter kullanın.";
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
  return null;
}

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [checkingSession, setCheckingSession] = useState(true);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [loading, setLoading] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const verifyRecoverySession = async () => {
      // Önce mevcut session var mı kontrol et
      const { data: sessionData } = await supabase.auth.getSession();
      
      if (!active) return;

      if (sessionData?.session) {
        setRecoveryReady(true);
        setCheckingSession(false);
        return;
      }

      // Session henüz oturmadıysa kullanıcıyı kontrol et
      const { data, error } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !data.user) {
        setRecoveryReady(false);
        setErrorMsg("Şifre yenileme oturumu bulunamadı veya süresi dolmuş. Lütfen yeni bir bağlantı isteyin.");
      } else {
        setRecoveryReady(true);
      }

      setCheckingSession(false);
    };

    void verifyRecoverySession();

    return () => {
      active = false;
    };
  }, []);

  const handleUpdatePassword = async (event: React.FormEvent) => {
    event.preventDefault();

    setErrorMsg(null);
    setSuccessMsg(null);
    setPasswordError(null);
    setConfirmPasswordError(null);

    if (!recoveryReady) {
      setErrorMsg("Geçerli bir şifre yenileme oturumu bulunamadı. Lütfen yeni bağlantı isteyin.");
      return;
    }

    if (!isStrongPassword(newPassword)) {
      setPasswordError(getPasswordValidationMessage(newPassword));
      return;
    }

    if (newPassword !== confirmPassword) {
      setConfirmPasswordError("Şifreler birbiriyle eşleşmiyor.");
      return;
    }

    setLoading(true);

    try {
      // 1. Şifreyi güncelle
      const { data, error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        throw error;
      }

      if (!data?.user) {
        throw new Error("Şifre güncellenemedi, lütfen tekrar deneyin.");
      }

      setSuccessMsg("Şifreniz başarıyla güncellendi! Yönlendiriliyorsunuz...");

      // Şifre güncellendikten sonra oturumu nazikçe kapat ve login ekranına gönder
      setTimeout(async () => {
        await supabase.auth.signOut();
        router.replace("/sign-in");
        router.refresh();
      }, 1500);

    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Şifre güncellenirken bir hata oluştu.";

      setErrorMsg(message);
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
          <div className="text-center">
            <OfficialBrandLogo
              width={48}
              priority
              className="mx-auto mb-3 !w-[min(52vw,190px)] max-w-full [&_img]:!w-full [&_svg]:!w-full"
            />

            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-white tracking-tight">
              Yeni Şifre Belirle
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Hesabınız için güçlü ve yeni bir şifre girin.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-start gap-2.5 text-rose-700 dark:text-rose-300 text-xs">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 flex items-start gap-2.5 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              <span>{successMsg}</span>
            </div>
          )}

          {checkingSession ? (
            <div className="text-center py-6 text-xs text-slate-500 font-semibold animate-pulse">
              Oturum doğrulanıyor...
            </div>
          ) : recoveryReady ? (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-password"
                  className="text-xs font-black text-slate-700 dark:text-slate-300 block"
                >
                  Yeni Şifre
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock size={16} />
                  </div>
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••••"
                    className="w-full pl-10 pr-10 py-3 rounded-2xl border bg-slate-50 dark:bg-slate-950/60 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-4 transition border-slate-200 dark:border-slate-800 focus:border-[var(--ts-brand)] focus:ring-[var(--ts-brand-soft)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {passwordError && (
                  <p className="px-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {passwordError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-password"
                  className="text-xs font-black text-slate-700 dark:text-slate-300 block"
                >
                  Yeni Şifre (Tekrar)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock size={16} />
                  </div>
                  <input
                    id="confirm-password"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••••"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl border bg-slate-50 dark:bg-slate-950/60 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-4 transition border-slate-200 dark:border-slate-800 focus:border-[var(--ts-brand)] focus:ring-[var(--ts-brand-soft)]"
                  />
                </div>
                {confirmPasswordError && (
                  <p className="px-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {confirmPasswordError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Güncelleniyor..." : "Şifreyi Güncelle"}
              </button>
            </form>
          ) : (
            <Link
              href="/reset-password"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)]"
            >
              Yeni Bağlantı İste
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
