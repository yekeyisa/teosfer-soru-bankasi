"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Quote } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import TeosferLogo from "@/components/brand/TeosferLogo";
import { getDailyDashboardCopy } from "@/lib/dashboard/dailyMessages";
import {
  getIstanbulDateKey,
  getMsUntilIstanbulMidnight,
} from "@/lib/istanbulDate";

function getHeroImagePath(dayKey: string): string {
  const match = /^\d{4}-\d{2}-(\d{2})$/.exec(dayKey);
  const parsedDay = match ? Number(match[1]) : 1;

  const safeDay = Math.min(
    Math.max(Number.isFinite(parsedDay) ? parsedDay : 1, 1),
    31
  );

  const paddedDay = String(safeDay).padStart(2, "0");

  return `/assets/dashboard-hero/teosfer-hero-photo-${paddedDay}.webp`;
}

export default function DashboardHero() {
  const { profile, user } = useAuth();
  const { selectedExam } = useExam();

  const rawName = profile?.full_name || user?.user_metadata?.full_name;
  const firstName = rawName?.trim()?.split(/\s+/)[0] || "Öğrenci";
  const heroName =
    firstName.charAt(0).toLocaleUpperCase("tr-TR") + firstName.slice(1);
  const initial = heroName.charAt(0).toLocaleUpperCase("tr-TR") || "Ö";

  const avatarUrl =
    typeof profile?.avatar_url === "string" &&
    profile.avatar_url.trim().length > 0
      ? profile.avatar_url.trim()
      : null;

  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [avatarSource, setAvatarSource] = useState(avatarUrl);
  if (avatarSource !== avatarUrl) {
    setAvatarSource(avatarUrl);
    setFailedAvatarUrl(null);
  }
  const avatarFailed = avatarUrl !== null && failedAvatarUrl === avatarUrl;

  const [dayKey, setDayKey] = useState(() => getIstanbulDateKey());

  const dailyCopy = useMemo(() => getDailyDashboardCopy(dayKey), [dayKey]);
  const heroImagePath = useMemo(() => getHeroImagePath(dayKey), [dayKey]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDayKey(getIstanbulDateKey());
    }, getMsUntilIstanbulMidnight() + 1000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [dayKey]);

  return (
    <header className="mx-auto w-full max-w-3xl px-4 pt-2 pb-[24px] sm:px-6 lg:px-0">
      <div className="relative">
        {/* FOTOĞRAF KARTI — Temaya duyarlı semantik yüzey değişkenleri */}
        <div className="relative h-[228px] w-full overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--ts-shadow)] min-[390px]:h-[236px] min-[412px]:h-[244px] md:h-[258px]">
          {/* 31 günlük hero görseli */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-cover bg-[72%_center] bg-no-repeat opacity-95 transition-opacity dark:opacity-55"
            style={{
              backgroundImage: `url('${heroImagePath}')`,
            }}
          />

          {/* Sol yazı okunabilirliği — semantik surface tabanlı geçiş */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, color-mix(in srgb, var(--surface) 92%, transparent) 0%, color-mix(in srgb, var(--surface) 74%, transparent) 30%, color-mix(in srgb, var(--surface) 38%, transparent) 54%, color-mix(in srgb, var(--surface) 10%, transparent) 74%, transparent 90%)",
            }}
          />

          {/* Alt yumuşak geçiş — semantik background tabanlı geçiş */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[84px]"
            style={{
              background:
                "linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--background) 28%, transparent) 50%, color-mix(in srgb, var(--background) 68%, transparent) 100%)",
            }}
          />

          {/* ÜST İÇERİK */}
          <div className="relative z-10 px-4 pt-3.5 min-[390px]:px-5">
            <div className="flex items-center justify-between gap-3">
              <TeosferLogo
                variant="wordmark"
                wordmarkSize={17}
                className="shrink-0"
              />

              <div className="flex shrink-0 items-center gap-2">
                <span className="inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_82%,transparent)] px-2.5 text-[11px] font-bold text-[var(--foreground)] backdrop-blur-md lg:hidden">
                  {selectedExam}
                </span>

                <Link
                  href="/panel/profil"
                  aria-label={`${heroName} profili`}
                  className="flex h-9 w-9 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
                >
                  <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface-soft)_92%,transparent)] text-[13px] font-bold text-[var(--foreground)] backdrop-blur-md">
                    {avatarUrl && !avatarFailed ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-cover"
                        onError={() => setFailedAvatarUrl(avatarUrl)}
                      />
                    ) : (
                      initial
                    )}
                  </span>
                </Link>
              </div>
            </div>

            {/* Karşılama */}
            <div className="mt-2.5">
              <p className="text-[11px] font-medium leading-none text-[var(--ts-text-secondary)]">
                Merhaba,
              </p>

              <h1 className="mt-1.5 max-w-[216px] text-[16px] font-bold leading-[1.2] tracking-[-0.025em] text-[var(--foreground)] min-[390px]:max-w-[232px] min-[390px]:text-[17px] min-[412px]:max-w-[246px]">
                {dailyCopy.primary}
              </h1>
              <p className="mt-2 max-w-[244px] text-[11px] font-medium leading-[1.4] text-[var(--ts-text-secondary)]">
                {dailyCopy.primarySource}
              </p>
            </div>
          </div>
        </div>

        {/* SÖZ KARTI — semantik cam yüzey */}
        <div className="absolute inset-x-3.5 bottom-0 z-20 translate-y-1/2 min-[390px]:inset-x-4">
          <div className="mx-auto flex min-h-[43px] items-center gap-2.5 rounded-[15px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_84%,transparent)] px-3.5 py-2 shadow-[var(--ts-shadow)] backdrop-blur-[10px]">
            <Quote
              size={17}
              className="shrink-0 text-[var(--ts-muted)]"
              strokeWidth={1.5}
              aria-hidden="true"
            />

            <div className="min-w-0">
              <p className="font-serif text-[11px] italic leading-[1.25] text-[var(--foreground)] min-[390px]:text-[11.5px]">
                {dailyCopy.quote}
              </p>

              <p className="mt-0.5 text-[11px] font-medium leading-none text-[var(--ts-muted)]">
                — Sen yaparsın.
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
