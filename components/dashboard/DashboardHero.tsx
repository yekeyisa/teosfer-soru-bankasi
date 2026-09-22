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

  const [avatarFailed, setAvatarFailed] =
    useState(false);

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
    setAvatarFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDayKey(getIstanbulDateKey());
    }, getMsUntilIstanbulMidnight() + 1000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [dayKey]);

  return (
    <header className="relative w-full overflow-visible bg-transparent [color-scheme:light] pb-[26px] md:mx-auto md:max-w-3xl">
      {/* ==================================================
          HERO FOTOĞRAF ALANI
          ================================================== */}
      <div className="relative h-[302px] w-full overflow-hidden bg-[#F5F8FA] min-[390px]:h-[316px] min-[412px]:h-[328px] md:h-[342px] md:rounded-b-[24px]">
        {/* 31 günlük hero görseli */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-[72%_center] bg-no-repeat"
          style={{
            backgroundImage: `url('${heroImagePath}')`,
          }}
        />

        {/* Sol taraftaki yazı okunabilirliği */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,0.86)_0%,rgba(255,255,255,0.60)_26%,rgba(255,255,255,0.26)_46%,rgba(255,255,255,0.07)_65%,rgba(255,255,255,0)_83%)]"
        />

        {/* Hafif üst atmosfer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.07)_0%,rgba(255,255,255,0.015)_46%,rgba(255,255,255,0)_100%)]"
        />

        {/* Fotoğrafın altına sis */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px] bg-[linear-gradient(180deg,rgba(248,250,252,0)_0%,rgba(248,250,252,0.03)_18%,rgba(248,250,252,0.08)_34%,rgba(248,250,252,0.18)_52%,rgba(248,250,252,0.34)_70%,rgba(248,250,252,0.56)_86%,rgba(248,250,252,0.72)_100%)]"
        />

        {/* ==================================================
            ÜST İÇERİK
            ================================================== */}
        <div className="relative z-10 px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] min-[390px]:px-6">
          {/* Üst bar */}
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
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#063A70] transition-colors hover:bg-white/65 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#063A70]/30"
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
                className="flex h-10 w-10 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#063A70]/30"
              >
                <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[linear-gradient(145deg,#159A9C,#07598E)] text-[13px] font-bold text-white shadow-[0_7px_16px_-12px_rgba(6,58,112,0.72)]">
                  {avatarUrl && !avatarFailed ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt=""
                      aria-hidden="true"
                      className="h-full w-full object-cover"
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    initial
                  )}
                </span>
              </Link>
            </div>
          </div>

          {/* Karşılama */}
          <div className="mt-4">
            <p className="text-[12px] font-medium leading-none text-[#53697B]">
              Merhaba,
            </p>

            <h1 className="mt-1.5 max-w-[210px] text-[17px] font-bold leading-[1.2] tracking-[-0.025em] text-[#081F43] min-[390px]:max-w-[228px] min-[390px]:text-[18px] min-[412px]:max-w-[240px] min-[412px]:text-[19px]">
              {dailyCopy.primary}
            </h1>
          </div>
        </div>
      </div>

      {/* ==================================================
          HERO ALTI SİSLİ GEÇİŞ
          Siyah çizginin sert görünmesini kırar
          ================================================== */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[74px] bg-[linear-gradient(180deg,rgba(248,250,252,0)_0%,rgba(248,250,252,0.08)_18%,rgba(248,250,252,0.22)_38%,rgba(248,250,252,0.42)_58%,rgba(248,250,252,0.64)_76%,rgba(248,250,252,0.82)_100%)]"
      />

      {/* ==================================================
          QUOTE KARTI
          Artık daha aşağıda ve siyah çizginin üstüne oturuyor
          ================================================== */}
      <div className="absolute inset-x-5 bottom-[8px] z-20 min-[390px]:inset-x-6 min-[390px]:bottom-[10px]">
        <div className="mx-auto flex min-h-[50px] items-center gap-3 rounded-[18px] border border-white/55 bg-white/52 px-4 py-2.5 shadow-[0_10px_28px_-16px_rgba(23,48,70,0.14)] backdrop-blur-[10px]">
          <Quote
            size={20}
            className="shrink-0 text-[#8BA0B6]"
            strokeWidth={1.8}
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="font-serif text-[12.5px] italic leading-[1.3] text-[#4A6176] min-[390px]:text-[13px]">
              {dailyCopy.quote}
            </p>

            <p className="mt-1 text-[10px] font-medium leading-none text-[#8798A8]">
              — Sen yaparsın.
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}