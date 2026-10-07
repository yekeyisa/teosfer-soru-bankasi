"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, Quote } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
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

  const rawName =
    profile?.full_name ||
    user?.user_metadata?.full_name;

  const firstName =
    rawName?.trim()?.split(/\s+/)[0] ||
    "Öğrenci";

  const heroName =
    firstName.charAt(0).toLocaleUpperCase("tr-TR") +
    firstName.slice(1);

  const initial =
    heroName.charAt(0).toLocaleUpperCase("tr-TR") ||
    "Ö";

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

  const [dayKey, setDayKey] = useState(
    () => getIstanbulDateKey()
  );

  const dailyCopy = useMemo(
    () => getDailyDashboardCopy(dayKey),
    [dayKey]
  );

  const heroImagePath = useMemo(
    () => getHeroImagePath(dayKey),
    [dayKey]
  );


  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDayKey(getIstanbulDateKey());
    }, getMsUntilIstanbulMidnight() + 1000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [dayKey]);

  return (
    <header className="mx-auto w-full max-w-3xl px-4 pt-3 pb-[24px] [color-scheme:light] sm:px-5 md:px-0">
      <div className="relative">
        {/* FOTOĞRAF KARTI */}
        <div className="relative h-[228px] w-full overflow-hidden rounded-[24px] border border-white/55 bg-[#F5F8FA] shadow-[0_18px_42px_-30px_rgba(23,48,70,0.28)] min-[390px]:h-[236px] min-[412px]:h-[244px] md:h-[258px]">
          {/* 31 günlük hero görseli */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-cover bg-[72%_center] bg-no-repeat"
            style={{
              backgroundImage: `url('${heroImagePath}')`,
            }}
          />

          {/* Sol yazı okunabilirliği */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,0.86)_0%,rgba(255,255,255,0.60)_26%,rgba(255,255,255,0.26)_46%,rgba(255,255,255,0.07)_65%,rgba(255,255,255,0)_83%)]"
          />

          {/* Üst atmosfer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.07)_0%,rgba(255,255,255,0.015)_46%,rgba(255,255,255,0)_100%)]"
          />

          {/* Alt yumuşak geçiş */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[82px] bg-[linear-gradient(180deg,rgba(248,250,252,0)_0%,rgba(248,250,252,0.04)_24%,rgba(248,250,252,0.15)_48%,rgba(248,250,252,0.34)_72%,rgba(248,250,252,0.56)_100%)]"
          />

          {/* ÜST İÇERİK */}
          <div className="relative z-10 px-4 pt-[calc(0.55rem+env(safe-area-inset-top))] min-[390px]:px-5">
            <div className="flex items-center justify-between gap-4">
              <TeosferLogo
                variant="wordmark"
                wordmarkSize={18}
                className="shrink-0"
              />

              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href="/panel/ayarlar"
                  aria-label="Bildirim ve hesap ayarları"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#063A70] transition-colors hover:bg-white/65 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#063A70]/30"
                >
                  <Bell
                    size={18}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </Link>

                <Link
                  href="/panel/profil"
                  aria-label={`${heroName} profili`}
                  className="flex h-9 w-9 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#063A70]/30"
                >
                  <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[linear-gradient(145deg,#159A9C,#07598E)] text-[13px] font-bold text-white shadow-[0_7px_16px_-12px_rgba(6,58,112,0.72)]">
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
            <div className="mt-2">
              <p className="text-[11px] font-medium leading-none text-[#53697B]">
                Merhaba,
              </p>

              <h1 className="mt-1.5 max-w-[210px] text-[16px] font-bold leading-[1.18] tracking-[-0.025em] text-[#081F43] min-[390px]:max-w-[228px] min-[390px]:text-[17px] min-[412px]:max-w-[240px]">
                {dailyCopy.primary}
              </h1>
              <p className="mt-2 max-w-[240px] text-[11px] font-medium leading-[1.4] text-[#53697B]">
                {dailyCopy.primarySource}
              </p>
            </div>
          </div>
        </div>

        {/* SÖZ KARTI
            Merkezi, fotoğraf kartının alt sınır çizgisine oturur. */}
        <div className="absolute inset-x-3.5 bottom-0 z-20 translate-y-1/2 min-[390px]:inset-x-4">
          <div className="mx-auto flex min-h-[43px] items-center gap-2.5 rounded-[15px] border border-white/60 bg-white/58 px-3.5 py-2 shadow-[0_10px_28px_-16px_rgba(23,48,70,0.16)] backdrop-blur-[10px]">
            <Quote
              size={17}
              className="shrink-0 text-[#8BA0B6]"
              strokeWidth={1.8}
              aria-hidden="true"
            />

            <div className="min-w-0">
              <p className="font-serif text-[11px] italic leading-[1.2] text-[#4A6176] min-[390px]:text-[11.5px]">
                {dailyCopy.quote}
              </p>

              <p className="mt-0.5 text-[9px] font-medium leading-none text-[#8798A8]">
                — Sen yaparsın.
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}