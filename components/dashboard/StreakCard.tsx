"use client";

import Link from "next/link";

import {
  ArrowRight,
  Flame,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";

function istanbulDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return year && month && day
    ? `${year}-${month}-${day}`
    : null;
}

export default function StreakCard() {
  const { profile } =
    useAuth();

  const storedStreakDays = Math.max(
    0,
    Number(profile?.streak_days ?? 0)
  );

  const now = new Date();
  const today = istanbulDateKey(now);
  const yesterday = istanbulDateKey(
    new Date(now.getTime() - 24 * 60 * 60 * 1000)
  );

  const lastStudyDate =
    profile?.last_study_date ?? null;

  const streakDays =
    lastStudyDate === today || lastStudyDate === yesterday
      ? storedStreakDays
      : 0;

  return (
    <article
      className="
        relative flex h-full
        flex-col overflow-hidden
        rounded-[24px]
        border border-[#1657C8]/25
        bg-gradient-to-br
        from-[#1657C8]/[0.08]
        via-[#1657C8]/[0.05]
        to-amber-50
        p-5
        shadow-[0_10px_30px_-24px_rgba(249,115,22,0.4)]
        dark:border-[#1657C8]/20
        dark:from-[#1657C8]/[0.10]
        dark:via-[#1657C8]/[0.06]
        dark:to-amber-500/[0.04]
      "
    >
      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute -right-14 -top-16
          h-44 w-44
          rounded-full
          bg-[#1657C8]/[0.12]
          blur-3xl
        "
      />

      <div className="relative flex flex-1 flex-col">
        <div
          className="
            flex items-start
            justify-between
            gap-3
          "
        >
          <div
            className="
              flex h-10 w-10
              items-center justify-center
              rounded-[14px]
              bg-[#1657C8]
              text-white
              shadow-sm
            "
          >
            <Flame
              size={20}
              className="fill-current"
            />
          </div>

          <span
            className="
              rounded-full
              bg-white/70
              px-2.5 py-1.5
              text-[10px]
              font-bold
              text-[#123E82]
              dark:bg-white/[0.05]
              dark:text-[#8EB4FF]
            "
          >
            Çalışma serisi
          </span>
        </div>

        <div className="mt-6">
          <div
            className="
              flex items-end
              gap-2
            "
          >
            <span
              className="
                text-[38px]
                font-extrabold
                leading-none
                tracking-[-0.045em]
                text-slate-950
                dark:text-white
              "
            >
              {streakDays}
            </span>

            <span
              className="
                pb-1
                text-[13px]
                font-bold
                text-[#123E82]
                dark:text-[#8EB4FF]
              "
            >
              gün
            </span>
          </div>

          <p
            className="
              mt-3
              text-xs
              font-medium
              leading-5
              text-slate-500
              dark:text-slate-400
            "
          >
            {streakDays > 0
              ? "Ritmini koru. Bugünkü çalışmanı tamamlayarak serini sürdür."
              : "İlk gününü bugün tamamla ve çalışma serini başlat."}
          </p>
        </div>

        <Link
          href="/panel/gunluk-10"
          className="
            group mt-auto
            pt-5
          "
        >
          <span
            className="
              inline-flex min-h-12
              w-full
              items-center justify-center
              gap-2
              rounded-2xl
              bg-[#1657C8]
              px-4
              text-[13px]
              font-bold
              text-white
              shadow-[0_10px_24px_-18px_rgba(249,115,22,0.7)]
              transition
              hover:bg-[var(--ts-brand-pressed)]
              active:scale-[0.98]
            "
          >
            Günlük 10&apos;a Git

            <ArrowRight
              size={15}
              strokeWidth={2.3}
              className="
                transition-transform
                group-hover:translate-x-0.5
              "
            />
          </span>
        </Link>
      </div>
    </article>
  );
}