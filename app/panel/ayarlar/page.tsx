"use client";

import { useClientReady } from "@/lib/use-client-ready";

import { useState } from "react";
import type { ElementType } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FileText,
  HelpCircle,
  KeyRound,
  LockKeyhole,
  LogOut,
  Palette,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { clearUserSessionStorage } from "@/lib/exam-type";
import { supabase } from "@/lib/supabaseClient";
import { Capacitor } from "@capacitor/core";
import { AdMob } from "@capacitor-community/admob";

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
}

export default function AyarlarPage() {
  const { user, profile, signOut } = useAuth();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [subscriptionAcknowledged, setSubscriptionAcknowledged] =
    useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const clientReady = useClientReady();
  const isAndroidNative = clientReady && Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  const [isOpeningPrivacyOptions, setIsOpeningPrivacyOptions] =
    useState(false);
  const [privacyOptionsMessage, setPrivacyOptionsMessage] =
    useState("");

  const displayEmail = profile?.email || user?.email || "";


  const handleOpenPrivacyOptions = async () => {
    if (!isAndroidNative || isOpeningPrivacyOptions) {
      return;
    }

    try {
      setIsOpeningPrivacyOptions(true);
      setPrivacyOptionsMessage("");

      await AdMob.initialize();

      const consentInfo =
        await AdMob.requestConsentInfo();

      if (
        String(consentInfo.privacyOptionsRequirementStatus) !==
        "REQUIRED"
      ) {
        setPrivacyOptionsMessage(
          "Bu cihaz için şu anda yönetilmesi gereken reklam gizlilik tercihi bulunmuyor.",
        );
        return;
      }

      await AdMob.showPrivacyOptionsForm();
    } catch (error: unknown) {
      console.error(
        "Reklam gizlilik tercihleri açılamadı:",
        error,
      );

      setPrivacyOptionsMessage(
        getErrorMessage(
          error,
          "Reklam gizlilik tercihleri şu anda açılamıyor.",
        ),
      );
    } finally {
      setIsOpeningPrivacyOptions(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (
      !displayEmail ||
      deleteConfirmation.trim().toLocaleLowerCase("tr-TR") !==
        displayEmail.toLocaleLowerCase("tr-TR")
    ) {
      setDeleteError(
        "Hesabı silmek için kayıtlı e-posta adresini eksiksiz yazmalısın.",
      );
      return;
    }

    if (!subscriptionAcknowledged) {
      setDeleteError("Aktif mağaza aboneliği uyarısını onaylamalısın.");
      return;
    }

    try {
      setIsDeletingAccount(true);
      setDeleteError("");

      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          confirmation: deleteConfirmation.trim(),
          subscription_acknowledged: subscriptionAcknowledged,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error || "Hesap silme işlemi tamamlanamadı.");
      }

      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      clearUserSessionStorage();
      window.location.replace("/");
    } catch (error: unknown) {
      console.error("Hesap silinemedi:", error);
      setDeleteError(
        getErrorMessage(error, "Hesap silme işlemi tamamlanamadı."),
      );
    } finally {
      setIsDeletingAccount(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl pb-8">
      <header className="mb-6 flex items-center gap-3">
        <Link
          href="/panel/profil"
          aria-label="Profile dön"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>

        <h1 className="min-w-0 flex-1 text-[21px] font-extrabold tracking-[-0.03em] text-[var(--ts-text)]">
          Ayarlar
        </h1>
      </header>

      <section>
        <h2 className="mb-2.5 px-1 text-[14px] font-bold tracking-[-0.01em] text-[var(--ts-text-secondary)]">
          Görünüm
        </h2>

        <div className="flex min-h-[68px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 shadow-sm">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
            <Palette size={19} strokeWidth={1.8} aria-hidden="true" />
          </span>

          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
              Tema
            </span>
          </span>

          <ThemeToggle className="shrink-0" />
        </div>
      </section>

      <section className="mt-7">
        <h2 className="mb-2.5 px-1 text-[14px] font-bold tracking-[-0.01em] text-[var(--ts-text-secondary)]">
          Güvenlik
        </h2>

        <QuickLink
          href="/reset-password"
          icon={KeyRound}
          title="Şifreyi yenile"
          nativeNavigation
        />
      </section>

      <section className="mt-7">
        <h2 className="mb-2.5 px-1 text-[14px] font-bold tracking-[-0.01em] text-[var(--ts-text-secondary)]">
          Yardım ve Destek
        </h2>

        <QuickLink
          href={isAndroidNative ? "/panel/bilgiler/iletisim" : "/marketing/iletisim"}
          icon={HelpCircle}
          title="Yardım"
        />
      </section>

      <section className="mt-7">
        <h2 className="mb-2.5 px-1 text-[14px] font-bold tracking-[-0.01em] text-[var(--ts-text-secondary)]">
          Yasal ve Gizlilik
        </h2>

        <div className="space-y-2.5">
          <QuickLink
            href={isAndroidNative ? "/panel/bilgiler/kullanim-kosullari" : "/marketing/kullanim-kosullari"}
            icon={FileText}
            title="Kullanım Koşulları"
          />
          <QuickLink
            href={isAndroidNative ? "/panel/bilgiler/gizlilik-politikasi" : "/marketing/gizlilik-politikasi"}
            icon={LockKeyhole}
            title="Gizlilik Politikası"
          />

          {isAndroidNative ? (
            <>
              <button
                type="button"
                onClick={handleOpenPrivacyOptions}
                disabled={isOpeningPrivacyOptions}
                className="group flex min-h-[68px] w-full items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 text-left shadow-sm transition-colors hover:bg-[var(--ts-surface-soft)] disabled:cursor-wait disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
                  <ShieldCheck
                    size={19}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
                    Reklam izinlerini yönet
                  </span>
                </span>

                <ChevronRight
                  size={17}
                  strokeWidth={1.9}
                  aria-hidden="true"
                  className="shrink-0 text-[var(--ts-muted)]"
                />
              </button>

              {privacyOptionsMessage ? (
                <p
                  role="status"
                  className="px-1 text-xs font-semibold leading-5 text-[var(--ts-text-secondary)]"
                >
                  {privacyOptionsMessage}
                </p>
              ) : null}
            </>
          ) : null}
          <QuickLink
            href={isAndroidNative ? "/panel/bilgiler/iade-kosullari" : "/marketing/iade-kosullari"}
            icon={RotateCcw}
            title="İptal ve İade"
          />
        </div>
      </section>

      <section className="mt-7">
        <h2 className="mb-2.5 px-1 text-[14px] font-bold tracking-[-0.01em] text-[var(--ts-text-secondary)]">
          Üyelik
        </h2>

        <QuickLink
          href="/panel/premium"
          icon={ShieldCheck}
          title="Premium"
        />
      </section>

      <section className="mt-7">
        <h2 className="mb-2.5 px-1 text-[14px] font-bold tracking-[-0.01em] text-[var(--ts-text-secondary)]">
          Hesap
        </h2>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => void signOut()}
            className="group flex min-h-[68px] w-full items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 text-left shadow-sm transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text)]">
              <LogOut size={18} strokeWidth={1.5} aria-hidden="true" />
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
                Oturumu kapat
              </span>
            </span>

            <ChevronRight
              size={17}
              strokeWidth={1.5}
              aria-hidden="true"
              className="shrink-0 text-[var(--ts-muted)] transition-transform group-hover:translate-x-0.5"
            />
          </button>

          <div className="overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-sm">
          <button
            type="button"
            aria-expanded={deleteOpen}
            aria-controls="account-delete-details"
            onClick={() => {
              setDeleteOpen((current) => !current);
              setDeleteError("");
            }}
            className="group flex min-h-[68px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ts-brand)]/30"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-500/[0.08] text-rose-400">
              <Trash2 size={19} strokeWidth={1.8} aria-hidden="true" />
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
                Hesabı sil
              </span>
            </span>

            <ChevronDown
              size={17}
              strokeWidth={1.9}
              aria-hidden="true"
              className={[
                "shrink-0 text-[var(--ts-muted)] transition-transform",
                deleteOpen ? "rotate-180" : "",
              ].join(" ")}
            />
          </button>

          {deleteOpen ? (
            <div
              id="account-delete-details"
              className="border-t border-[var(--ts-border)] px-3.5 pb-4 pt-4"
            >
              <div className="rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    size={16}
                    className="mt-0.5 shrink-0 text-[var(--ts-brand-strong)]"
                    aria-hidden="true"
                  />
                  <p className="text-xs leading-5 text-[var(--ts-text-secondary)]">
                    Aktif Google Play aboneliğin varsa hesap silme işlemi mağaza
                    aboneliğini otomatik iptal etmeyebilir. Önce Google Play
                    aboneliklerinden iptal et.
                  </p>
                </div>
              </div>

              <label className="mt-4 flex items-start gap-3 text-xs font-semibold leading-5 text-[var(--ts-text-secondary)]">
                <input
                  type="checkbox"
                  checked={subscriptionAcknowledged}
                  onChange={(event) => {
                    setSubscriptionAcknowledged(event.target.checked);
                    if (deleteError) setDeleteError("");
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--ts-border-strong)] accent-[var(--ts-brand)]"
                />
                <span>
                  Aktif mağaza aboneliğim varsa önce iptal etmem gerektiğini ve
                  hesap silmenin kalıcı olduğunu anladım.
                </span>
              </label>

              <label className="mt-4 block">
                <span className="mb-1.5 block text-[11px] font-semibold text-[var(--ts-text-secondary)]">
                  Onay için e-posta adresini yaz
                </span>

                <input
                  type="email"
                  value={deleteConfirmation}
                  onChange={(event) => {
                    setDeleteConfirmation(event.target.value);
                    if (deleteError) setDeleteError("");
                  }}
                  placeholder={displayEmail || "eposta@ornek.com"}
                  autoComplete="off"
                  aria-invalid={Boolean(deleteError)}
                  className="h-12 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 text-sm font-semibold text-[var(--ts-text)] outline-none transition placeholder:text-[var(--ts-muted)] focus:border-rose-500/70 focus:ring-4 focus:ring-rose-500/10"
                />
              </label>

              {deleteError ? (
                <p
                  role="alert"
                  className="mt-2 flex items-start gap-2 text-xs font-semibold leading-5 text-[var(--ts-text-secondary)]"
                >
                  <AlertCircle
                    size={15}
                    className="mt-0.5 shrink-0 text-rose-400"
                    aria-hidden="true"
                  />
                  <span>{deleteError}</span>
                </p>
              ) : null}

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={
                    isDeletingAccount ||
                    !displayEmail ||
                    !subscriptionAcknowledged ||
                    deleteConfirmation.trim().toLocaleLowerCase("tr-TR") !==
                      displayEmail.toLocaleLowerCase("tr-TR")
                  }
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-rose-600 px-4 text-xs font-bold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/35"
                >
                  {isDeletingAccount
                    ? "Hesap siliniyor..."
                    : "Hesabımı kalıcı olarak sil"}
                </button>

                <Link
                  href={isAndroidNative ? "/panel/bilgiler/hesap-silme" : "/marketing/hesap-silme"}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 text-center text-xs font-bold text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-surface-muted)] hover:text-[var(--ts-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
                >
                  Hesap silme hakkında
                </Link>
              </div>
            </div>
          ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

function QuickLink({
  href,
  icon: Icon,
  title,
  nativeNavigation = false,
}: {
  href: string;
  icon: ElementType;
  title: string;
  nativeNavigation?: boolean;
}) {
  const content = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
        <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
          {title}
        </span>
      </span>

      <ChevronRight
        size={17}
        strokeWidth={1.9}
        aria-hidden="true"
        className="shrink-0 text-[var(--ts-muted)] transition-transform group-hover:translate-x-0.5"
      />
    </>
  );

  const className =
    "group flex min-h-[68px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 shadow-sm transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30";

  if (nativeNavigation) {
    return (
      <a href={href} className={className}>
        {content}
      </a>
    );
  }

  return (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}
