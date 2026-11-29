"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BarChart3,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Coins,
  Crown,
  Edit2,
  Flame,
  LogOut,
  Mail,
  Save,
  Settings,
  Target,
  X,
} from "lucide-react";

import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import { uploadAvatarObject } from "@/lib/storage/avatar";

type ExamType = "DKAB" | "DHBT" | "MBSTS";

type ProfileExtras = {
  daily_study_hours?: number | null;
  weekly_study_days?: number | null;
  is_premium?: boolean | null;
  streak_days?: number | null;
};

function normalizeExamType(value: string | null | undefined): ExamType {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();
  if (normalized === "DKAB" || normalized === "DHBT" || normalized === "MBSTS")
    return normalized;
  return "DHBT";
}

function displayExam(value: ExamType) {
  return value === "DKAB" ? "DKAB ÖABT" : value;
}

function ProfileLoadingSkeleton() {
  return (
    <div
      className="mx-auto max-w-3xl pb-8"
      aria-busy="true"
      aria-label="Profil yükleniyor"
    >
      <section className="relative overflow-hidden rounded-3xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 pb-4 pt-5">
        <div className="absolute inset-x-0 top-0 h-[72px] bg-[var(--ts-brand-soft)] opacity-70" />
        <div className="absolute right-3 top-3 h-8 w-8 rounded-lg bg-[var(--ts-surface-muted)]" />
        <div className="relative flex flex-col items-center">
          <div className="h-[72px] w-[72px] rounded-full border-4 border-[var(--ts-surface)] bg-[var(--ts-surface-muted)]" />
          <div className="mt-3 h-5 w-32 max-w-full rounded bg-[var(--ts-surface-muted)]" />
        </div>
      </section>

      <div className="mt-3 grid min-h-[64px] grid-cols-3 divide-x divide-[var(--ts-border)] rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-1 py-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="flex flex-col items-center justify-center px-2"
          >
            <div className="h-3 w-14 rounded bg-[var(--ts-surface-muted)]" />
            <div className="mt-1.5 h-4 w-12 rounded bg-[var(--ts-surface-muted)]" />
          </div>
        ))}
      </div>

      {[0, 1, 2, 3].map((item) => (
        <section key={item} className="mt-7">
          <div className="mb-2.5 h-4 w-24 rounded bg-[var(--ts-surface-muted)]" />
          <div className="space-y-2.5">
            <div className="flex min-h-[68px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5">
              <div className="h-10 w-10 rounded-full bg-[var(--ts-surface-muted)]" />
              <div className="h-4 w-36 rounded bg-[var(--ts-surface-muted)]" />
            </div>
            <div className="flex min-h-[68px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5">
              <div className="h-10 w-10 rounded-full bg-[var(--ts-surface-muted)]" />
              <div className="h-4 w-44 rounded bg-[var(--ts-surface-muted)]" />
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

export default function ProfilPage() {
  const {
    user,
    profile: authProfile,
    loading: authLoading,
    refreshProfile,
    signOut,
  } = useAuth();
  const { selectedExam, setSelectedExam } = useExam();
  const { confirm, toast } = useAppFeedback();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [credits, setCredits] = useState(0);
  const [examType, setExamType] = useState<ExamType>("DHBT");
  const [originalExamType, setOriginalExamType] = useState<ExamType>("DHBT");
  const [dailyStudyHours, setDailyStudyHours] = useState(2.5);
  const [weeklyStudyDays, setWeeklyStudyDays] = useState(6);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [nameError, setNameError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [avatarMessage, setAvatarMessage] = useState("");
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const profileData = authProfile as
    (typeof authProfile & ProfileExtras) | null;

  useEffect(() => {
    if (authLoading || !user) return;

    const timeoutId = window.setTimeout(() => {
      const profileExam = normalizeExamType(selectedExam);

      setEmail(user.email || "");
      setFullName(
        authProfile?.full_name || user.user_metadata?.full_name || "",
      );
      setCredits(Math.max(0, Number(authProfile?.credits ?? 0)));
      setExamType(profileExam);
      setOriginalExamType(profileExam);
      setDailyStudyHours(Number(profileData?.daily_study_hours ?? 2.5));
      setWeeklyStudyDays(Number(profileData?.weekly_study_days ?? 6));
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    user,
    authProfile,
    authLoading,
    selectedExam,
    profileData?.daily_study_hours,
    profileData?.weekly_study_days,
  ]);

  const isPremium = profileData?.is_premium === true;
  const streakDays = Math.max(0, Number(profileData?.streak_days ?? 0));
  const displayName = fullName.trim() || "Öğrenci";
  const initial = displayName.charAt(0).toLocaleUpperCase("tr-TR");
  const avatarUrl =
    typeof authProfile?.avatar_url === "string" &&
    authProfile.avatar_url.trim().length > 0
      ? authProfile.avatar_url.trim()
      : null;

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setAvatarFailed(false);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [avatarUrl]);

  const handleAvatarFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";

    if (!file || !user?.id || avatarBusy) return;

    try {
      setAvatarBusy(true);
      setAvatarError("");
      setAvatarMessage("");

      const objectPath = await uploadAvatarObject(user.id, file);

      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          object_path: objectPath,
        }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          typeof payload?.error === "string"
            ? payload.error
            : "Profil fotoğrafı kaydedilemedi.",
        );
      }

      await refreshProfile();
      setAvatarMessage("Profil fotoğrafın güncellendi.");
    } catch (error) {
      console.error("Profil fotoğrafı güncellenemedi:", error);
      setAvatarError(
        error instanceof Error
          ? error.message
          : "Profil fotoğrafı güncellenemedi.",
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!avatarUrl || avatarBusy) return;

    const confirmed = await confirm({
      title: "Profil Fotoğrafını Kaldır",
      description: "Profil fotoğrafını kaldırmak istediğine emin misin?",
      confirmLabel: "Kaldır",
      cancelLabel: "Vazgeç",
      tone: "danger",
    });

    if (!confirmed) return;

    try {
      setAvatarBusy(true);
      setAvatarError("");
      setAvatarMessage("");

      const response = await fetch("/api/profile/avatar", {
        method: "DELETE",
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          typeof payload?.error === "string"
            ? payload.error
            : "Profil fotoğrafı kaldırılamadı.",
        );
      }

      await refreshProfile();
      setAvatarMessage("Profil fotoğrafın kaldırıldı.");
      toast({
        message: "Profil fotoğrafın kaldırıldı.",
        variant: "success",
      });
    } catch (error) {
      console.error("Profil fotoğrafı kaldırılamadı:", error);
      setAvatarError(
        error instanceof Error
          ? error.message
          : "Profil fotoğrafı kaldırılamadı.",
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSave = async () => {
    if (!user?.id) return;
    const normalizedName = fullName.trim();
    if (!normalizedName) {
      setNameError("Ad soyad alanı boş bırakılamaz.");
      return;
    }

    try {
      setIsSaving(true);
      setNameError("");
      setSaveError("");
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: normalizedName,
          exam_type: examType,
          onboarding_completed: true,
          daily_study_hours: Number(dailyStudyHours),
          weekly_study_days: Number(weeklyStudyDays),
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);
      if (error) throw error;

      const examChanged = examType !== originalExamType;
      setFullName(normalizedName);
      setOriginalExamType(examType);
      setIsEditing(false);
      if (examChanged) {
        await setSelectedExam(examType, { syncProfile: false });
      }
      await refreshProfile();
      toast({
        message: "Profil bilgilerin kaydedildi.",
        variant: "success",
      });
    } catch (error) {
      console.error("Profil güncellenemedi:", error);
      setSaveError("Profil güncellenirken bir hata oluştu.");
      toast({
        message: "Profil güncellenirken bir hata oluştu.",
        variant: "error",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    const profileExam = normalizeExamType(selectedExam);
    setFullName(authProfile?.full_name || user?.user_metadata?.full_name || "");
    setExamType(profileExam);
    setDailyStudyHours(Number(profileData?.daily_study_hours ?? 2.5));
    setWeeklyStudyDays(Number(profileData?.weekly_study_days ?? 6));
    setNameError("");
    setSaveError("");
    setIsEditing(false);
  };

  if (authLoading) {
    return <ProfileLoadingSkeleton />;
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-sm font-medium text-[var(--ts-text-secondary)]">
          Lütfen giriş yapın.
        </p>
        <Link
          href="/sign-in"
          className="inline-flex h-12 items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)]"
        >
          Giriş Yap
        </Link>
      </div>
    );
  }

  return (
    <div
      className={[
        "mx-auto max-w-3xl",
        isEditing ? "pb-[calc(7rem+env(safe-area-inset-bottom))]" : "pb-8",
      ].join(" ")}
    >
      <section className="relative overflow-hidden rounded-3xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 pb-4 pt-5 shadow-sm">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[72px] bg-[var(--ts-brand-soft)] opacity-70"
          aria-hidden="true"
        />

        <button
          type="button"
          aria-label={
            isEditing ? "Profil düzenlemeyi iptal et" : "Profili düzenle"
          }
          title={isEditing ? "İptal" : "Düzenle"}
          onClick={() => {
            if (isEditing) {
              handleCancelEdit();
              return;
            }

            setIsEditing(true);
          }}
          className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-brand-soft)] hover:text-[var(--ts-brand-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25"
        >
          {isEditing ? (
            <X size={15} aria-hidden="true" />
          ) : (
            <Edit2 size={15} aria-hidden="true" />
          )}
        </button>

        <div className="relative flex flex-col items-center text-center">
          <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[var(--ts-surface)] bg-[var(--ts-brand-soft)] text-xl font-extrabold text-[var(--ts-brand-strong)] shadow-sm">
            {avatarUrl && !avatarFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt="Profil fotoğrafı"
                className="h-full w-full object-cover"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              initial
            )}
          </div>

          <h1 className="mt-3 max-w-full truncate text-[18px] font-extrabold tracking-[-0.025em] text-[var(--ts-text)]">
            {displayName}
          </h1>
        </div>
      </section>

      {!isEditing ? (
        <ProfileSummary
          dailyStudyHours={dailyStudyHours}
          weeklyStudyDays={weeklyStudyDays}
          streakDays={streakDays}
        />
      ) : null}

      {isEditing ? (
        <section
          aria-label="Profil düzenleme formu"
          className="mt-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)] sm:p-5"
        >
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-sm font-semibold text-[var(--ts-text-secondary)]">
                Profil fotoğrafı
              </p>

              <input
                ref={avatarInputRef}
                id="profile-avatar-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={handleAvatarFile}
                disabled={avatarBusy}
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarBusy}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3 text-xs font-bold text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-brand-soft)] hover:text-[var(--ts-text)] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25"
                >
                  <Camera size={15} aria-hidden="true" />
                  {avatarBusy
                    ? "Yükleniyor..."
                    : avatarUrl
                      ? "Fotoğrafı değiştir"
                      : "Fotoğraf ekle"}
                </button>

                {avatarUrl ? (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={avatarBusy}
                    className="inline-flex min-h-10 items-center justify-center rounded-xl px-2.5 text-xs font-bold text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25"
                  >
                    Fotoğrafı kaldır
                  </button>
                ) : null}
              </div>

              <div aria-live="polite">
                {avatarError ? (
                  <StatusMessage icon={AlertCircle} tone="error">
                    {avatarError}
                  </StatusMessage>
                ) : null}

                {avatarMessage ? (
                  <StatusMessage icon={CheckCircle2} tone="success">
                    {avatarMessage}
                  </StatusMessage>
                ) : null}
              </div>
            </div>

            <FieldLabel label="Ad Soyad">
              <input
                value={fullName}
                aria-invalid={Boolean(nameError)}
                aria-describedby={nameError ? "profile-name-error" : undefined}
                onChange={(event) => {
                  setFullName(event.target.value);
                  if (nameError) setNameError("");
                }}
                className="h-12 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 text-[15px] font-semibold text-[var(--ts-text)] outline-none transition focus:border-[var(--ts-brand)] focus:ring-4 focus:ring-[var(--ts-brand-soft)]"
              />
            </FieldLabel>

            {nameError ? (
              <p
                id="profile-name-error"
                className="-mt-3 flex items-center gap-1.5 text-xs font-semibold text-[var(--ts-text-secondary)]"
              >
                <AlertCircle
                  size={14}
                  className="shrink-0 text-rose-500"
                  aria-hidden="true"
                />
                {nameError}
              </p>
            ) : null}

            <FieldLabel
              label="E-posta"
              icon={<Mail size={14} aria-hidden="true" />}
            >
              <input
                type="email"
                value={email}
                readOnly
                className="h-12 w-full cursor-default rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-muted)] px-4 text-[15px] font-medium text-[var(--ts-muted)] outline-none"
              />
            </FieldLabel>

            <FieldLabel label="Hazırlandığın sınav">
              <div
                role="group"
                aria-label="Hazırlandığın sınav"
                className="grid w-full grid-cols-1 gap-2 sm:grid-cols-3"
              >
                {([
                  ["DKAB", "DKAB ÖABT"],
                  ["DHBT", "DHBT"],
                  ["MBSTS", "MBSTS"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={examType === value}
                    onClick={() => setExamType(value)}
                    className={[
                      "min-h-12 w-full min-w-0 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors",
                      examType === value
                        ? "border-[var(--ts-brand)] bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]"
                        : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text)] hover:border-[var(--ts-brand)]/50",
                    ].join(" ")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </FieldLabel>

            <div className="grid grid-cols-2 gap-3">
              <FieldLabel
                label="Günlük çalışma"
                icon={<Clock3 size={14} aria-hidden="true" />}
              >
                <select
                  value={dailyStudyHours}
                  onChange={(event) =>
                    setDailyStudyHours(Number(event.target.value))
                  }
                  className="h-12 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3 text-sm font-semibold text-[var(--ts-text)] outline-none transition focus:border-[var(--ts-brand)] focus:ring-4 focus:ring-[var(--ts-brand-soft)]"
                >
                  {[1, 1.5, 2, 2.5, 3, 3.5, 4].map((value) => (
                    <option key={value} value={value}>
                      {value} saat
                    </option>
                  ))}
                </select>
              </FieldLabel>

              <FieldLabel
                label="Haftalık gün"
                icon={<CalendarDays size={14} aria-hidden="true" />}
              >
                <select
                  value={weeklyStudyDays}
                  onChange={(event) =>
                    setWeeklyStudyDays(Number(event.target.value))
                  }
                  className="h-12 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3 text-sm font-semibold text-[var(--ts-text)] outline-none transition focus:border-[var(--ts-brand)] focus:ring-4 focus:ring-[var(--ts-brand-soft)]"
                >
                  {[3, 4, 5, 6, 7].map((value) => (
                    <option key={value} value={value}>
                      {value} gün
                    </option>
                  ))}
                </select>
              </FieldLabel>
            </div>

            <div aria-live="polite">
              {saveError ? (
                <StatusMessage icon={AlertCircle} tone="error">
                  {saveError}
                </StatusMessage>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(180deg,#2EA9E4,#168BC7)] px-5 text-sm font-bold text-white shadow-[0_9px_22px_-17px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-white/[0.12] transition-[filter,transform] hover:brightness-105 active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              {!isSaving ? <Save size={17} aria-hidden="true" /> : null}
              {isSaving ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
            </button>
          </div>
        </section>
      ) : (
        <>
          <ProfileSection title="Çalışma">
            <ProfileRow
              href="/panel/gelisim"
              icon={BarChart3}
              title="İstatistikler"
              subtitle="Gelişim ve performansını incele"
            />
            <button
              type="button"
              onClick={() => {
                setIsEditing(true);
                window.setTimeout(() => {
                  const examSelect = document.getElementById(
                    "profile-exam-select",
                  );
                  examSelect?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                  examSelect?.focus();
                }, 0);
              }}
              className="group flex min-h-[68px] w-full items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 text-left shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)] transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EAF3FF] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
                <Target size={19} strokeWidth={1.8} aria-hidden="true" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
                  Sınav tercihi
                </span>
              </span>

              <span className="max-w-[38%] truncate text-[13px] font-semibold text-[var(--ts-brand-strong)]">
                {displayExam(examType)}
              </span>

              <ChevronRight
                size={17}
                strokeWidth={1.9}
                aria-hidden="true"
                className="shrink-0 text-[var(--ts-muted)] transition-transform group-hover:translate-x-0.5"
              />
            </button>
          </ProfileSection>

          <ProfileSection title="Üyelik">
            <ProfileRow
              href="/panel/premium"
              icon={Crown}
              title="Premium"
              trailing={isPremium ? "Aktif" : "Standart"}
            />
            <ProfileRow
              href="/panel/market"
              icon={Coins}
              title="Krediler"
              trailing={credits.toLocaleString("tr-TR")}
            />
          </ProfileSection>

          <ProfileSection title="Uygulama">
            <ProfileRow href="/panel/ayarlar" icon={Settings} title="Ayarlar" />
          </ProfileSection>

          <ProfileSection title="Hesap">
            {signOut ? (
              <button
                type="button"
                onClick={() => signOut()}
                className="flex min-h-[68px] w-full items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 text-left shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)] transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ts-surface-muted)] text-[var(--ts-text-secondary)]">
                  <LogOut size={19} aria-hidden="true" />
                </span>
                <span className="text-[15px] font-bold tracking-[-0.015em] text-[var(--ts-text)]">
                  Çıkış Yap
                </span>
              </button>
            ) : null}
          </ProfileSection>
        </>
      )}
    </div>
  );
}

function FieldLabel({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--ts-text-secondary)]">
        {icon}
        {label}
      </span>
      {children}
    </label>
  );
}

function StatusMessage({
  icon: Icon,
  tone,
  children,
}: {
  icon: React.ElementType;
  tone: "error" | "success";
  children: React.ReactNode;
}) {
  return (
    <p className="mt-2 flex items-start gap-2 text-xs font-semibold text-[var(--ts-text-secondary)]">
      <Icon
        size={15}
        className={
          tone === "error"
            ? "mt-px shrink-0 text-rose-500"
            : "mt-px shrink-0 text-emerald-500"
        }
        aria-hidden="true"
      />
      <span>{children}</span>
    </p>
  );
}

function ProfileSummary({
  dailyStudyHours,
  weeklyStudyDays,
  streakDays,
}: {
  dailyStudyHours: number;
  weeklyStudyDays: number;
  streakDays: number;
}) {
  const items = [
    {
      label: "Günlük",
      value: `${dailyStudyHours.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} saat`,
      icon: Clock3,
    },
    {
      label: "Haftalık",
      value: `${weeklyStudyDays} gün`,
      icon: CalendarDays,
    },
    {
      label: "Seri",
      value: `${streakDays} gün`,
      icon: Flame,
    },
  ];

  return (
    <section
      aria-label="Çalışma özeti"
      className="mt-3 grid min-h-[64px] grid-cols-3 divide-x divide-[var(--ts-border)] rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-1 py-3 shadow-sm"
    >
      {items.map(({ label, value, icon: Icon }) => (
        <div key={label} className="min-w-0 px-2 text-center">
          <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--ts-muted)]">
            <Icon size={13} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </div>
          <p className="mt-1 truncate text-[13px] font-bold text-[var(--ts-text)]">
            {value}
          </p>
        </div>
      ))}
    </section>
  );
}

function ProfileSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-7">
      <h2 className="mb-2.5 px-1 text-[14px] font-bold tracking-[-0.01em] text-[var(--ts-text-secondary)]">
        {title}
      </h2>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

function ProfileRow({
  href,
  icon: Icon,
  title,
  subtitle,
  trailing,
}: {
  href: string;
  icon: React.ElementType;
  title: string;
  subtitle?: string;
  trailing?: string;
}) {
  return (
    <Link
      href={href}
      className="group flex min-h-[68px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)] transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EAF3FF] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
        <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
          {title}
        </span>
        {subtitle ? (
          <span className="mt-1 block truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
            {subtitle}
          </span>
        ) : null}
      </span>
      {trailing ? (
        <span className="max-w-[38%] truncate text-[13px] font-semibold text-[var(--ts-brand-strong)]">
          {trailing}
        </span>
      ) : null}
      <ChevronRight
        size={17}
        strokeWidth={1.9}
        aria-hidden="true"
        className="shrink-0 text-[var(--ts-muted)] transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}
