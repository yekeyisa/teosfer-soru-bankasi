"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bell,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock3,
  Coins,
  Crown,
  Edit2,
  Eye,
  Flame,
  HelpCircle,
  LogOut,
  Mail,
  Save,
  Settings,
  Target,
  Trash2,
  X,
} from "lucide-react";

import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";
import { uploadAvatarObject } from "@/lib/storage/avatar";

type ExamType = "DKAB" | "DHBT" | "MBSTS";

type ProfileExtras = {
  daily_study_hours?: number | null;
  weekly_study_days?: number | null;
  is_premium?: boolean | null;
  streak_days?: number | null;
};

function normalizeExamType(value: string | null | undefined): ExamType {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (normalized === "DKAB" || normalized === "DHBT" || normalized === "MBSTS") return normalized;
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
      <header className="mb-7">
        <div className="h-4 w-48 rounded bg-[var(--ts-surface-muted)]" />
        <div className="mt-2 h-8 w-24 rounded-lg bg-[var(--ts-surface-muted)]" />
      </header>

      <section className="border-b border-[var(--ts-border)] pb-6">
        <div className="flex items-start gap-4">
          <div className="h-16 w-16 shrink-0 rounded-2xl bg-[var(--ts-surface-muted)]" />
          <div className="min-w-0 flex-1">
            <div className="h-6 w-40 max-w-full rounded bg-[var(--ts-surface-muted)]" />
            <div className="mt-2 h-4 w-52 max-w-full rounded bg-[var(--ts-surface-muted)]" />
            <div className="mt-4 h-9 w-36 rounded-xl bg-[var(--ts-surface-muted)]" />
          </div>
        </div>
      </section>

      {[0, 1, 2, 3].map((item) => (
        <section key={item} className="mt-8">
          <div className="mb-2 h-4 w-24 rounded bg-[var(--ts-surface-muted)]" />
          <div className="overflow-hidden border-y border-[var(--ts-border)] bg-[var(--ts-surface)] sm:rounded-2xl sm:border">
            <div className="flex min-h-[64px] items-center gap-3 px-1 sm:px-4">
              <div className="h-10 w-10 rounded-xl bg-[var(--ts-surface-muted)]" />
              <div className="h-4 w-36 rounded bg-[var(--ts-surface-muted)]" />
            </div>
            <div className="flex min-h-[64px] items-center gap-3 border-t border-[var(--ts-border)] px-1 sm:px-4">
              <div className="h-10 w-10 rounded-xl bg-[var(--ts-surface-muted)]" />
              <div className="h-4 w-44 rounded bg-[var(--ts-surface-muted)]" />
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

export default function ProfilPage() {
  const { user, profile: authProfile, loading: authLoading, refreshProfile, signOut } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [credits, setCredits] = useState(0);
  const [examType, setExamType] = useState<ExamType>("DHBT");
  const [originalExamType, setOriginalExamType] = useState<ExamType>("DHBT");
  const [dailyStudyHours, setDailyStudyHours] = useState(2.5);
  const [weeklyStudyDays, setWeeklyStudyDays] = useState(6);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [avatarMessage, setAvatarMessage] = useState("");
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const profileData = authProfile as (typeof authProfile & ProfileExtras) | null;

  useEffect(() => {
    if (authLoading || !user) return;
    const profileExam = normalizeExamType(authProfile?.exam_type);
    setEmail(user.email || "");
    setFullName(authProfile?.full_name || user.user_metadata?.full_name || "");
    setCredits(Math.max(0, Number(authProfile?.credits ?? 0)));
    setExamType(profileExam);
    setOriginalExamType(profileExam);
    setDailyStudyHours(Number(profileData?.daily_study_hours ?? 2.5));
    setWeeklyStudyDays(Number(profileData?.weekly_study_days ?? 6));
  }, [user, authProfile, authLoading, profileData?.daily_study_hours, profileData?.weekly_study_days]);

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
    setAvatarFailed(false);
  }, [avatarUrl]);

  const handleAvatarFile = async (
    event: React.ChangeEvent<HTMLInputElement>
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
            : "Profil fotoğrafı kaydedilemedi."
        );
      }

      await refreshProfile();
      setAvatarMessage("Profil fotoğrafın güncellendi.");
    } catch (error) {
      console.error("Profil fotoğrafı güncellenemedi:", error);
      setAvatarError(
        error instanceof Error
          ? error.message
          : "Profil fotoğrafı güncellenemedi."
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!avatarUrl || avatarBusy) return;

    const confirmed = window.confirm(
      "Profil fotoğrafını kaldırmak istediğine emin misin?"
    );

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
            : "Profil fotoğrafı kaldırılamadı."
        );
      }

      await refreshProfile();
      setAvatarMessage("Profil fotoğrafın kaldırıldı.");
    } catch (error) {
      console.error("Profil fotoğrafı kaldırılamadı:", error);
      setAvatarError(
        error instanceof Error
          ? error.message
          : "Profil fotoğrafı kaldırılamadı."
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSave = async () => {
    if (!user?.id) return;
    const normalizedName = fullName.trim();
    if (!normalizedName) {
      setSaveError("Ad soyad alanı boş bırakılamaz.");
      return;
    }

    try {
      setIsSaving(true);
      setSaveError("");
      setSaveSuccess(false);
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: normalizedName,
          exam_type: examType,
          daily_study_hours: Number(dailyStudyHours),
          weekly_study_days: Number(weeklyStudyDays),
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);
      if (error) throw error;

      const examChanged = examType !== originalExamType;
      setFullName(normalizedName);
      setOriginalExamType(examType);
      setSaveSuccess(true);
      setIsEditing(false);
      if (examChanged) {
        window.setTimeout(() => window.location.reload(), 500);
        return;
      }
      window.setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      console.error("Profil güncellenemedi:", error);
      setSaveError("Profil güncellenirken bir hata oluştu.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    const profileExam = normalizeExamType(authProfile?.exam_type);
    setFullName(authProfile?.full_name || user?.user_metadata?.full_name || "");
    setExamType(profileExam);
    setDailyStudyHours(Number(profileData?.daily_study_hours ?? 2.5));
    setWeeklyStudyDays(Number(profileData?.weekly_study_days ?? 6));
    setSaveError("");
    setSaveSuccess(false);
    setIsEditing(false);
  };

  if (authLoading) {
    return <ProfileLoadingSkeleton />;
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-sm font-medium text-[var(--ts-text-secondary)]">Lütfen giriş yapın.</p>
        <Link href="/sign-in" className="inline-flex h-12 items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)]">
          Giriş Yap
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl pb-8">
      <header className="mb-7">
        <p className="text-sm font-semibold text-[var(--ts-text-secondary)]">Hesabın ve çalışma tercihlerin</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-[-0.03em] text-[var(--ts-text)]">Profil</h1>
      </header>

      <section className="border-b border-[var(--ts-border)] pb-6">
        <div className="flex items-start gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[var(--ts-brand-soft)] text-xl font-extrabold text-[var(--ts-brand)]">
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
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-xl font-extrabold text-[var(--ts-text)]">{displayName}</h2>
                <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-[var(--ts-text-secondary)]">
                  <Mail size={15} className="shrink-0" /> <span className="truncate">{email}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => (isEditing ? handleCancelEdit() : setIsEditing(true))}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 text-sm font-bold text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)]"
              >
                {isEditing ? <X size={16} /> : <Edit2 size={16} />}
                {isEditing ? "İptal" : "Düzenle"}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                ref={avatarInputRef}
                id="profile-avatar-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={handleAvatarFile}
                disabled={avatarBusy}
              />

              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={avatarBusy}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 text-xs font-bold text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25"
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
                  className="inline-flex min-h-10 items-center justify-center rounded-xl px-2.5 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25 dark:hover:bg-rose-500/[0.08]"
                >
                  Fotoğrafı kaldır
                </button>
              ) : null}
            </div>

            <div aria-live="polite">
              {avatarError ? (
                <p className="mt-2 text-xs font-semibold text-rose-600">
                  {avatarError}
                </p>
              ) : null}

              {avatarMessage ? (
                <p className="mt-2 text-xs font-semibold text-emerald-600">
                  {avatarMessage}
                </p>
              ) : null}
            </div>

            {!isEditing ? (
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ts-text-secondary)]"><Target size={16} className="text-[var(--ts-brand)]" />{displayExam(examType)}</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ts-text-secondary)]"><Flame size={16} className="text-amber-500" />{streakDays > 0 ? `${streakDays} gün seri` : "Seri başlamadı"}</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ts-text-secondary)]"><Crown size={16} className={isPremium ? "text-[var(--ts-brand)]" : "text-[var(--ts-muted)]"} />{isPremium ? "Premium" : "Standart"}</span>
              </div>
            ) : null}
          </div>
        </div>

        {isEditing ? (
          <div className="mt-6 space-y-5 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-4 sm:p-5">
            <FieldLabel label="Ad Soyad">
              <input value={fullName} onChange={(event) => setFullName(event.target.value)} className="h-12 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 text-[15px] font-semibold text-[var(--ts-text)] outline-none focus:border-[var(--ts-brand)] focus:ring-4 focus:ring-[var(--ts-brand-soft)]" />
            </FieldLabel>
            <FieldLabel label="Hazırlandığın sınav">
              <select value={examType} onChange={(event) => setExamType(event.target.value as ExamType)} className="h-12 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 text-[15px] font-semibold text-[var(--ts-text)] outline-none focus:border-[var(--ts-brand)] focus:ring-4 focus:ring-[var(--ts-brand-soft)]">
                <option value="DKAB">DKAB ÖABT</option><option value="DHBT">DHBT</option><option value="MBSTS">MBSTS</option>
              </select>
            </FieldLabel>
            <div className="grid grid-cols-2 gap-3">
              <FieldLabel label="Günlük çalışma" icon={<Clock3 size={14} />}>
                <select value={dailyStudyHours} onChange={(event) => setDailyStudyHours(Number(event.target.value))} className="h-12 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 text-sm font-semibold text-[var(--ts-text)] outline-none">
                  {[1,1.5,2,2.5,3,3.5,4].map((v) => <option key={v} value={v}>{v} saat</option>)}
                </select>
              </FieldLabel>
              <FieldLabel label="Haftalık gün" icon={<CalendarDays size={14} />}>
                <select value={weeklyStudyDays} onChange={(event) => setWeeklyStudyDays(Number(event.target.value))} className="h-12 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 text-sm font-semibold text-[var(--ts-text)] outline-none">
                  {[3,4,5,6,7].map((v) => <option key={v} value={v}>{v} gün</option>)}
                </select>
              </FieldLabel>
            </div>
            {saveError ? <p className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-600">{saveError}</p> : null}
            {saveSuccess ? <p className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-600"><CheckCircle2 size={16} />Profil güncellendi.</p> : null}
            <button type="button" onClick={handleSave} disabled={isSaving} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] disabled:opacity-50">
              {!isSaving ? <Save size={17} aria-hidden="true" /> : null}
              {isSaving ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
            </button>
          </div>
        ) : null}
      </section>

      <ProfileSection title="Çalışma">
        <ProfileRow href="/panel/gelisim" icon={BarChart3} title="İstatistikler" subtitle="Gelişim ve performansını incele" />
        <ProfileRow href="/panel/ayarlar" icon={Target} title="Sınav tercihi" trailing={displayExam(examType)} divided />
      </ProfileSection>

      <ProfileSection title="Üyelik">
        <ProfileRow href="/panel/premium" icon={Crown} title="Premium" trailing={isPremium ? "Aktif" : "Standart"} accent />
        <ProfileRow href="/panel/market" icon={Coins} title="Krediler" trailing={credits.toLocaleString("tr-TR")} divided />
      </ProfileSection>

      <ProfileSection title="Uygulama">
        <ProfileRow href="/panel/ayarlar" icon={Bell} title="Bildirimler" />
        <ProfileRow href="/panel/ayarlar" icon={Eye} title="Görünüm" divided />
        <ProfileRow href="/marketing/iletisim" icon={HelpCircle} title="Yardım" divided />
        <ProfileRow href="/panel/ayarlar" icon={Settings} title="Tüm ayarlar" divided />
      </ProfileSection>

      <ProfileSection title="Hesap">
        <ProfileRow href="/panel/ayarlar#hesap-silme" icon={Trash2} title="Hesabı Sil" danger />
        {signOut ? (
          <button type="button" onClick={() => signOut()} className="flex min-h-[60px] w-full items-center gap-3 border-t border-[var(--ts-border)] px-1 text-left text-[15px] font-semibold text-rose-600 transition hover:bg-rose-50/60 dark:hover:bg-rose-500/[0.06]">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10"><LogOut size={19} /></span>
            Çıkış Yap
          </button>
        ) : null}
      </ProfileSection>
    </div>
  );
}

function FieldLabel({ label, icon, children }: { label: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return <label className="block"><span className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[var(--ts-text-secondary)]">{icon}{label}</span>{children}</label>;
}

function ProfileSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 px-1 text-sm font-extrabold uppercase tracking-[0.08em] text-[var(--ts-muted)]">{title}</h2>
      <div className="overflow-hidden border-y border-[var(--ts-border)] bg-[var(--ts-surface)] sm:rounded-2xl sm:border">{children}</div>
    </section>
  );
}

function ProfileRow({ href, icon: Icon, title, subtitle, trailing, divided = false, accent = false, danger = false }: {
  href: string; icon: React.ElementType; title: string; subtitle?: string; trailing?: string; divided?: boolean; accent?: boolean; danger?: boolean;
}) {
  return (
    <Link href={href} className={`group flex min-h-[64px] items-center gap-3 px-1 transition hover:bg-[var(--ts-surface-soft)] sm:px-4 ${divided ? "border-t border-[var(--ts-border)]" : ""}`}>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${danger ? "bg-rose-500/10 text-rose-600" : "bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]"}`}><Icon size={19} /></span>
      <span className="min-w-0 flex-1"><span className={`block text-[15px] font-semibold ${danger ? "text-rose-600" : "text-[var(--ts-text)]"}`}>{title}</span>{subtitle ? <span className="mt-0.5 block text-sm text-[var(--ts-text-secondary)]">{subtitle}</span> : null}</span>
      {trailing ? <span className="max-w-[40%] truncate text-sm font-semibold text-[var(--ts-text-secondary)]">{trailing}</span> : null}
      <ArrowRight size={17} className="shrink-0 text-[var(--ts-muted)] transition group-hover:translate-x-0.5" />
    </Link>
  );
}
