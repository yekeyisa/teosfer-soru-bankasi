"use client";

import { useEffect, useRef, useState } from "react";
import type { ElementType, FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  KeyRound,
  LogOut,
  Mail,
  Palette,
  Save,
  Settings,
  ShieldCheck,
  Target,
  Trash2,
  User,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import TurnstileChallenge, { type TurnstileChallengeHandle } from "@/components/auth/TurnstileChallenge";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { supabase } from "@/lib/supabaseClient";

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

export default function AyarlarPage() {
  const { user, profile, signOut } = useAuth();
  const [fullName, setFullName] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [passwordResetCaptchaToken, setPasswordResetCaptchaToken] = useState<string | null>(null);
  const passwordResetCaptchaRef = useRef<TurnstileChallengeHandle>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [subscriptionAcknowledged, setSubscriptionAcknowledged] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const displayEmail = profile?.email || user?.email || "";
  const examType = profile?.exam_type?.trim().toUpperCase() || "Sınav seçilmedi";

  useEffect(() => {
    setFullName(profile?.full_name || user?.user_metadata?.full_name || "");
  }, [profile?.full_name, user?.user_metadata?.full_name]);

  const handleUpdateProfile = async (event: FormEvent) => {
    event.preventDefault();

    if (!user?.id) {
      setMessage({ type: "error", text: "Oturum bilgisi bulunamadı." });
      return;
    }

    const normalizedName = fullName.trim();

    if (!normalizedName) {
      setMessage({ type: "error", text: "Ad soyad alanı boş bırakılamaz." });
      return;
    }

    try {
      setIsUpdating(true);
      setMessage(null);

      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: normalizedName,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);

      if (error) throw error;

      setFullName(normalizedName);
      setMessage({
        type: "success",
        text: "Profil bilgilerin başarıyla güncellendi.",
      });
    } catch (error: unknown) {
      console.error("Profil güncellenemedi:", error);
      setMessage({
        type: "error",
        text: getErrorMessage(error, "Profil güncellenirken bir hata oluştu."),
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!displayEmail || deleteConfirmation.trim().toLocaleLowerCase("tr-TR") !== displayEmail.toLocaleLowerCase("tr-TR")) {
      setMessage({
        type: "error",
        text: "Hesabı silmek için kayıtlı e-posta adresini eksiksiz yazmalısınız.",
      });
      return;
    }

    if (!subscriptionAcknowledged) {
      setMessage({
        type: "error",
        text: "Aktif mağaza aboneliği uyarısını onaylamalısınız.",
      });
      return;
    }

    try {
      setIsDeletingAccount(true);
      setMessage(null);

      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          confirmation: deleteConfirmation.trim(),
          subscription_acknowledged: subscriptionAcknowledged,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | { success?: boolean; error?: string }
        | null;

      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error || "Hesap silme işlemi tamamlanamadı.");
      }

      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      window.location.replace("/");
    } catch (error: unknown) {
      console.error("Hesap silinemedi:", error);
      setMessage({
        type: "error",
        text: getErrorMessage(error, "Hesap silme işlemi tamamlanamadı."),
      });
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!displayEmail) {
      setMessage({
        type: "error",
        text: "Şifre sıfırlama için e-posta adresi bulunamadı.",
      });
      return;
    }

    if (!passwordResetCaptchaToken) {
      setMessage({
        type: "error",
        text: "Lütfen güvenlik doğrulamasını tamamlayın.",
      });
      return;
    }

    try {
      setIsResettingPassword(true);
      setMessage(null);

      const recoveryRedirect = `${window.location.origin}/auth/recovery`;
      const { error } = await supabase.auth.resetPasswordForEmail(displayEmail, {
        redirectTo: recoveryRedirect,
        captchaToken: passwordResetCaptchaToken,
      });
      if (error) throw error;

      setMessage({
        type: "success",
        text: "Şifre yenileme bağlantısı kayıtlı e-posta adresine gönderildi.",
      });
    } catch (error: unknown) {
      console.error("Şifre sıfırlama isteği gönderilemedi:", error);
      setMessage({
        type: "error",
        text: getErrorMessage(
          error,
          "Şifre yenileme isteği gönderilirken bir hata oluştu."
        ),
      });
    } finally {
      setIsResettingPassword(false);
      setPasswordResetCaptchaToken(null);
      passwordResetCaptchaRef.current?.reset();
    }
  };

  return (
    <div className="mx-auto max-w-4xl pb-8">
      <div className="mb-5 flex items-center gap-3">
        <Link
          href="/panel/profil"
          aria-label="Profile dön"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-[var(--ts-brand)]/30 hover:text-[var(--ts-brand)] dark:border-white/10 dark:bg-[#10141d] dark:text-slate-400"
        >
          <ArrowLeft size={18} />
        </Link>

        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[var(--ts-brand)] dark:text-[var(--ts-brand-strong)]">
            Hesabım
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-950 dark:text-white">
            Ayarlar
          </h1>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className={`mb-4 rounded-2xl border p-4 text-xs font-bold ${
            message.type === "success"
              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-5">
          <form
            onSubmit={handleUpdateProfile}
            className="rounded-[26px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10141d] sm:p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] sm:h-10 sm:w-10 dark:border-[var(--ts-brand)]/20 dark:bg-[var(--ts-brand-soft)] dark:text-[var(--ts-brand-strong)]">
                <User size={19} strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-950 dark:text-white">
                  Hesap bilgileri
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Ad soyad ve giriş hesabına bağlı e-posta bilgilerini burada görürsün.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Ad Soyad
                </span>
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 transition focus-within:border-[var(--ts-brand)] focus-within:ring-4 focus-within:ring-[var(--ts-brand-soft)] dark:border-white/10 dark:bg-slate-950/40">
                  <User size={17} className="shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Adınız ve Soyadınız"
                    className="h-12 w-full bg-transparent text-sm font-bold text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
                  />
                </div>
              </label>

              <div>
                <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                  E-posta
                </span>
                <div className="flex min-h-12 items-center gap-3 rounded-2xl bg-slate-50 px-4 dark:bg-slate-950/40">
                  <Mail size={17} className="shrink-0 text-slate-400" />
                  <span className="min-w-0 truncate text-sm font-bold text-slate-700 dark:text-slate-200">
                    {displayEmail || "E-posta bulunamadı"}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isUpdating}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save size={16} />
              {isUpdating ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
            </button>
          </form>

          <section className="rounded-[26px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10141d] sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] sm:h-10 sm:w-10 dark:border-[var(--ts-brand)]/20 dark:bg-[var(--ts-brand-soft)] dark:text-[var(--ts-brand-strong)]">
                <Palette size={19} strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-black text-slate-950 dark:text-white">
                  Görünüm
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Tema tercihin aynı tarayıcıda ve uygulama görünümünde korunur.
                </p>
              </div>
              <ThemeToggle className="shrink-0" />
            </div>
          </section>

          <section id="guvenlik" className="scroll-mt-24 rounded-[26px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10141d] sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] sm:h-10 sm:w-10 dark:border-[var(--ts-brand)]/20 dark:bg-[var(--ts-brand-soft)] dark:text-[var(--ts-brand-strong)]">
                <ShieldCheck size={19} strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-950 dark:text-white">
                  Güvenlik
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Şifre işlemi kayıtlı e-posta adresine güvenli yenileme bağlantısı gönderir.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-4 rounded-2xl bg-slate-50 p-4 dark:bg-slate-950/40">
              <TurnstileChallenge
                ref={passwordResetCaptchaRef}
                onTokenChange={setPasswordResetCaptchaToken}
                className="flex min-h-[65px] justify-center sm:justify-start"
              />

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <KeyRound size={18} className="shrink-0 text-slate-400" />
                <div>
                  <p className="text-sm font-black text-slate-900 dark:text-white">
                    Şifreyi yenile
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {displayEmail || "Kayıtlı e-posta bulunamadı"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={isResettingPassword || !displayEmail || !passwordResetCaptchaToken}
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-black text-slate-700 transition hover:border-[var(--ts-brand)]/30 hover:text-[var(--ts-brand)] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
              >
                {isResettingPassword ? "Gönderiliyor..." : "Bağlantı Gönder"}
              </button>
              </div>
            </div>
          </section>

          <section id="hesap-silme" className="scroll-mt-24 rounded-[26px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/15 bg-rose-500/[0.08] text-rose-600 sm:h-10 sm:w-10 dark:text-rose-400">
                <Trash2 size={19} strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-950 dark:text-white">
                  Hesabı Sil
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Hesabın ve hesaba bağlı çalışma verilerin kalıcı olarak silinir. Bu işlem geri alınamaz.
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] p-4 text-xs leading-5 text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2">
                <AlertTriangle size={17} className="mt-0.5 shrink-0 text-[var(--ts-brand)]" />
                <p>
                  Aktif Google Play aboneliğin varsa hesap silme mağaza aboneliğini otomatik iptal etmeyebilir.
                  Önce Google Play aboneliklerinden iptal et.
                </p>
              </div>
            </div>

            <label className="mt-4 flex items-start gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={subscriptionAcknowledged}
                onChange={(event) => setSubscriptionAcknowledged(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              <span>
                Aktif mağaza aboneliğim varsa önce iptal etmem gerektiğini ve hesap silmenin kalıcı olduğunu anladım.
              </span>
            </label>

            <label className="mt-4 block">
              <span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">
                Onay için e-posta adresini yaz
              </span>
              <input
                type="email"
                value={deleteConfirmation}
                onChange={(event) => setDeleteConfirmation(event.target.value)}
                placeholder={displayEmail || "eposta@ornek.com"}
                autoComplete="off"
                className="h-12 w-full rounded-2xl border border-rose-500/20 bg-white px-4 text-sm font-bold text-slate-900 outline-none transition focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10 dark:bg-slate-950/40 dark:text-white"
              />
            </label>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={
                  isDeletingAccount ||
                  !displayEmail ||
                  !subscriptionAcknowledged ||
                  deleteConfirmation.trim().toLocaleLowerCase("tr-TR") !== displayEmail.toLocaleLowerCase("tr-TR")
                }
                className="min-h-11 flex-1 rounded-xl bg-rose-600 px-4 text-xs font-black text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeletingAccount ? "Hesap siliniyor..." : "Hesabımı Kalıcı Olarak Sil"}
              </button>
              <Link
                href="/marketing/hesap-silme"
                className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 px-4 text-center text-xs font-black text-slate-700 transition hover:border-[var(--ts-brand)]/35 hover:text-[var(--ts-brand)] dark:border-white/10 dark:text-slate-200"
              >
                Hesap silme hakkında
              </Link>
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-[26px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10141d]">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">
              <Settings size={13} />
              Hızlı Ayarlar
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-100 dark:border-white/[0.06]">
              <QuickLink
                href="/panel/profil"
                icon={Target}
                title="Sınav tercihi"
                description={examType}
              />
              <QuickLink
                href="/panel/premium"
                icon={ShieldCheck}
                title="Premium"
                description={profile?.is_premium ? "Aktif üyelik" : "Üyelik ve planlar"}
              />
            </div>
          </section>

          {signOut && (
            <button
              type="button"
              onClick={() => signOut()}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/[0.06] px-4 text-sm font-black text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
            >
              <LogOut size={17} />
              Çıkış Yap
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}

function QuickLink({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: ElementType;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group flex min-h-[70px] items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0 hover:bg-slate-50 dark:border-white/[0.06] dark:hover:bg-white/[0.03]"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] dark:bg-[var(--ts-brand-soft)] dark:text-[var(--ts-brand-strong)]">
        <Icon size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-black text-slate-900 dark:text-white">{title}</span>
        <span className="mt-0.5 block truncate text-[10px] text-slate-500 dark:text-slate-400">
          {description}
        </span>
      </span>
      <ChevronRight size={16} className="text-slate-300 transition group-hover:translate-x-0.5" />
    </Link>
  );
}
