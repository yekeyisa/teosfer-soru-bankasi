"use client";

import React, {
  useEffect,
  useState,
} from "react";

import Link from "next/link";

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  FileText,
  Target,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { TeosferNotebookIcon } from "@/components/icons/TeosferIcons";
import { supabase } from "@/lib/supabaseClient";

type DailyPlanStatus = {
  resolved: boolean;
  exists: boolean;
  total: number;
  completed: number;
  status:
    | "not_started"
    | "in_progress"
    | "completed";
  is_completed: boolean;
};

type StudyRowProps = {
  href: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  tone?: "blue" | "teal";
};

function StudyRow({
  href,
  title,
  description,
  icon,
  tone = "blue",
}: StudyRowProps) {
  const iconTone =
    tone === "teal"
      ? "bg-[#E7F7F6] text-[#159A9C] dark:bg-[#159A9C]/15 dark:text-[#52C2C0]"
      : "bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]";

  return (
    <Link
      href={href}
      className="group flex min-h-[68px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)] transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
    >
      <div
        className={[
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
          iconTone,
        ].join(" ")}
      >
        {icon}
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
          {title}
        </h3>

        <p className="mt-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
          {description}
        </p>
      </div>

      <ChevronRight
        size={17}
        strokeWidth={1.9}
        aria-hidden="true"
        className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
      />
    </Link>
  );
}

export default function CalismaPage() {
  const {
    user,
    loading: authLoading,
  } = useAuth();

  const [
    dailyStatus,
    setDailyStatus,
  ] = useState<DailyPlanStatus | null>(
    null
  );

  const [
    statusLoading,
    setStatusLoading,
  ] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadStatus() {
      if (!user) {
        if (!cancelled) {
          setDailyStatus(null);
          setStatusLoading(false);
        }

        return;
      }

      try {
        setStatusLoading(true);

        const {
          data,
          error,
        } = await supabase.rpc(
          "get_global_daily_plan_status"
        );

        if (error) {
          throw error;
        }

        if (!cancelled) {
          setDailyStatus(
            data as DailyPlanStatus
          );
        }
      } catch (error) {
        console.error(
          "Günlük çalışma durumu yüklenemedi:",
          error
        );

        if (!cancelled) {
          setDailyStatus(null);
        }
      } finally {
        if (!cancelled) {
          setStatusLoading(false);
        }
      }
    }

    if (!authLoading) {
      void loadStatus();
    }

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    user,
  ]);

  const statusResolved =
    Boolean(
      dailyStatus?.resolved
    );

  const total =
    statusResolved
      ? Math.max(
          dailyStatus?.total ?? 10,
          1
        )
      : 10;

  const completed =
    statusResolved
      ? Math.min(
          Math.max(
            dailyStatus?.completed ?? 0,
            0
          ),
          total
        )
      : 0;

  const completedToday =
    statusResolved &&
    Boolean(
      dailyStatus?.is_completed
    );

  const startedToday =
    statusResolved &&
    dailyStatus?.status ===
      "in_progress";

  let progressText =
    "Günlük çalışma planın";

  let actionText =
    "Devam Et";

  if (
    !statusLoading &&
    statusResolved
  ) {
    if (completedToday) {
      progressText = `${completed} / ${total} soru tamamlandı`;
      actionText = "Görüntüle";
    } else if (startedToday) {
      progressText = `${completed} / ${total} soru tamamlandı`;
      actionText = "Devam Et";
    } else {
      progressText = `${total} soru · Henüz başlanmadı`;
      actionText = "Başla";
    }
  }

  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-3">
      {/* Sayfa başlığı */}
      <header className="flex items-start gap-3">
        <Link
          href="/panel/kesfet"
          aria-label="Keşfet sayfasına dön"
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] transition-colors hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
        >
          <ArrowLeft
            size={18}
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
            Çalışma
          </h1>
        </div>
      </header>

      {/* AI Koç · Bugünün Görevi */}
      <section
        aria-labelledby="today-program-title"
        className="mt-4"
      >
        <Link
          href="/panel/calisma/bugun"
          className="group block overflow-hidden rounded-[20px] bg-[#063A70] shadow-[0_14px_34px_-22px_rgba(6,58,112,0.9)] transition-transform duration-200 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D97C2]/50 focus-visible:ring-offset-2 dark:ring-offset-slate-950"
        >
          <div className="px-4 py-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/12 text-white ring-1 ring-white/15">
                <CheckCircle2
                  size={22}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8FD1E8]">
                  Bugün
                </p>

                <h2
                  id="today-program-title"
                  className="mt-0.5 text-[18px] font-extrabold tracking-[-0.025em] text-white"
                >
                  AI Koç · Bugünün Görevi
                </h2>

                <p className="mt-1 text-[12.5px] leading-[1.45] text-white/75">
                  Günlük 10 soruluk çalışmanı AI Koç ile tamamla.
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/12 pt-3">
              <span className="min-w-0 truncate text-[11px] font-medium tabular-nums text-white/70">
                {progressText}
              </span>

              <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-bold text-white">
                {actionText}

                <ArrowRight
                  size={15}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </span>
            </div>
          </div>
        </Link>
      </section>

      {/* Çalışma Araçları */}
      <section
        aria-labelledby="study-tools-title"
        className="mt-6"
      >
        <h2
          id="study-tools-title"
          className="px-1 text-[18px] font-extrabold tracking-[-0.025em] text-[var(--ts-text)]"
        >
          Çalışma Araçları
        </h2>

        <div className="mt-3 space-y-2.5">
          <StudyRow
            href="/panel/calisma/hata-defteri"
            title="Hata Defteri"
            description="Yanlış yaptığın soruları ve çözümleri incele."
            tone="teal"
            icon={
              <TeosferNotebookIcon
                size={20}
              />
            }
          />

          <StudyRow
            href="/panel/calisma/yanlis-havuzu"
            title="Yanlış Havuzu"
            description="Aralıklı tekrar zamanı gelen soruları çöz."
            tone="teal"
            icon={
              <Target
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            }
          />

          <StudyRow
            href="/panel/calisma/aylik-program"
            title="Aylık Program"
            description="Çalışma takvimini ve ilerlemeni takip et."
            icon={
              <CalendarDays
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            }
          />

          <StudyRow
            href="/panel/calisma/notlar"
            title="Konu Özetleri"
            description="Sınav konularına ait özetleri ve kavramları incele."
            icon={
              <FileText
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            }
          />
        </div>
      </section>
    </div>
  );
}