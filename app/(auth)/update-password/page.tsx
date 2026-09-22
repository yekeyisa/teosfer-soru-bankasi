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
    password.length >= 10 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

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

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [checkingSession, setCheckingSession] = useState(true);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [loading, setLoading] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] =
    useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const verifyRecoverySession = async () => {
      const { data, error } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !data.user) {
        setRecoveryReady(false);
        setErrorMsg(
          "Şifre yenileme oturumu bulunamadı veya süresi dolmuş. Yeni bir şifre yenileme bağlantısı isteyin."
        );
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
    setPasswordError(null);
    setConfirmPasswordError(null);

    if (!recoveryReady) {
      setErrorMsg(
        "Geçerli bir şifre yenileme oturumu bulunamadı. Lütfen yeni bağlantı isteyin."
      );
      return;
    }

    if (!isStrongPassword(newPassword)) {
      setPasswordError(
        getPasswordValidationMessage(newPassword)
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setConfirmPasswordError("Şifreler eşleşmiyor.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        throw error;
      }

      await supabase.auth.signOut({
        scope: "local",
      });

      router.replace("/sign-in");
      router.refresh();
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
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-12 bg-[var(--ts-bg)] transition-colors relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-[var(--ts-brand)]/[0.10] rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-[var(--ts-teal)]/[0.07] rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        <div className="rounded-[28px] border border-[var(--ts-border)] bg-[color:var(--ts-surface)]/95 backdrop-blur-xl p-8 sm:p-10 shadow-[var(--ts-shadow)] space-y-7">
          <div className="text-center">
            <OfficialBrandLogo
              width={72}
              priority
              className="mx-auto mb-5"
            />

            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-white tracking-tight">
              Yeni Şifre Belirle
            </h1>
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

          {checkingSession ? (
            <div
              className="py-6 text-center text-xs font-medium text-slate-500 dark:text-slate-400"
              role="status"
            >
              Şifre yenileme oturumu doğrulanıyor...
            </div>
          ) : recoveryReady ? (
            <form
              onSubmit={handleUpdatePassword}
              className="space-y-4"
            >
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
                    required
                    minLength={10}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value);

                      if (passwordError) {
                        setPasswordError(null);
                      }

                      if (confirmPasswordError) {
                        setConfirmPasswordError(null);
                      }
                    }}
                    placeholder="••••••••••"
                    aria-invalid={Boolean(passwordError)}
                    aria-describedby={
                      passwordError
                        ? "new-password-error"
                        : undefined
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
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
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

                {passwordError && (
                  <p
                    id="new-password-error"
                    className="px-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                  >
                    {passwordError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-password"
                  className="text-xs font-black text-slate-700 dark:text-slate-300 block"
                >
                  Yeni Şifre Tekrar
                </label>

                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock size={16} />
                  </div>

                  <input
                    id="confirm-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={10}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);

                      if (confirmPasswordError) {
                        setConfirmPasswordError(null);
                      }
                    }}
                    placeholder="••••••••••"
                    aria-invalid={Boolean(confirmPasswordError)}
                    aria-describedby={
                      confirmPasswordError
                        ? "confirm-password-error"
                        : undefined
                    }
                    className={[
                      "w-full pl-10 pr-4 py-3 rounded-2xl border bg-slate-50 dark:bg-slate-950/60 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-4 transition",
                      confirmPasswordError
                        ? "border-rose-300 dark:border-rose-800 focus:border-rose-400 focus:ring-rose-500/10"
                        : "border-slate-200 dark:border-slate-800 focus:border-[var(--ts-brand)] focus:ring-[var(--ts-brand-soft)]",
                    ].join(" ")}
                  />
                </div>

                {confirmPasswordError && (
                  <p
                    id="confirm-password-error"
                    className="px-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                  >
                    {confirmPasswordError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading
                  ? "Güncelleniyor..."
                  : "Şifreyi Güncelle"}
              </button>
            </form>
          ) : (
            <Link
              href="/reset-password"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)]"
            >
              Yeni Şifre Yenileme Bağlantısı İste
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}