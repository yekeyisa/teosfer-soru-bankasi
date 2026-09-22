"use client";

import Link from "next/link";

import {
  BookOpen,
  ChevronRight,
  FileText,
  FolderKanban,
  Layers3,
  LineChart,
  Target,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";

type ExamType =
  | "DKAB"
  | "DHBT"
  | "MBSTS";

function normalizeExamType(
  value: string | null | undefined
): ExamType {
  const normalized = String(
    value ?? ""
  )
    .trim()
    .toUpperCase();

  if (
    normalized === "DKAB" ||
    normalized === "DHBT" ||
    normalized === "MBSTS"
  ) {
    return normalized;
  }

  return "DHBT";
}

function examDisplayName(
  examType: ExamType
) {
  return examType === "DKAB"
    ? "DKAB ÖABT"
    : examType;
}

type DiscoverRowProps = {
  href: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  tone?: "blue" | "teal";
};

function DiscoverRow({
  href,
  title,
  description,
  icon,
  tone = "blue",
}: DiscoverRowProps) {
  const iconTone =
    tone === "teal"
      ? "bg-[#E7F7F6] text-[#159A9C] dark:bg-[#159A9C]/15 dark:text-[#52C2C0]"
      : "bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]";

  return (
    <Link
      href={href}
      className="group flex min-h-[68px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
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

function SectionHeading({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  return (
    <h2
      id={id}
      className="px-1 text-[14px] font-bold tracking-[-0.01em] text-[#40566F] dark:text-slate-300"
    >
      {children}
    </h2>
  );
}

export default function KesfetPage() {
  const { profile } = useAuth();

  const examType =
    normalizeExamType(
      profile?.exam_type
    );

  const examName =
    examDisplayName(
      examType
    );

  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-3">
      {/* Mobil sayfa girişi.
          Masaüstünde başlık PanelHeader tarafından gösterilir. */}
      <header className="md:hidden">
        <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
          Keşfet
        </h1>

        <p className="mt-1.5 max-w-xl text-[13px] leading-[1.5] text-[var(--ts-text-secondary)]">
          Çalış, kendini sına ve gelişimini tek yerden takip et.
        </p>
      </header>

      {/* Çalış */}
      <section
        aria-labelledby="work-title"
        className="mt-5 md:mt-0"
      >
        <SectionHeading id="work-title">
          Çalış
        </SectionHeading>

        <div className="mt-2.5 space-y-2.5">
          <DiscoverRow
            href="/panel/calisma"
            title="Çalışma"
            description="Günlük planını ve çalışma araçlarını yönet."
            tone="teal"
            icon={
              <Target
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            }
          />

          <DiscoverRow
            href="/panel/brans-testleri"
            title="Branş Testleri"
            description="Branş bazında çalış, konu hâkimiyetini ölç."
            icon={
              <BookOpen
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            }
          />
        </div>
      </section>

      {/* Kendini sına */}
      <section
        aria-labelledby="exam-title"
        className="mt-5"
      >
        <SectionHeading id="exam-title">
          Kendini sına
        </SectionHeading>

        <div className="mt-2.5 space-y-2.5">
          <DiscoverRow
            href="/panel/denemeler/genel"
            title="Genel Denemeler"
            description={`${examName} dağılımına uygun tam deneme provası.`}
            icon={
              <FileText
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            }
          />

          <DiscoverRow
            href="/panel/denemeler/brans"
            title="Branş Denemeleri"
            description="Tek branşta sınav temposunu ve doğruluğunu ölç."
            icon={
              <Layers3
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            }
          />
        </div>
      </section>

      {/* Takip et */}
      <section
        aria-labelledby="track-title"
        className="mt-5"
      >
        <SectionHeading id="track-title">
          Takip et
        </SectionHeading>

        <div className="mt-2.5 space-y-2.5">
          <DiscoverRow
            href="/panel/gelisim"
            title="Gelişim"
            description="Gelişimini ve öncelikli çalışma alanlarını gör."
            icon={
              <LineChart
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            }
          />
        </div>
      </section>

      {/* Genel içerik kataloğu */}
      <section
        aria-label="Tüm içerikler"
        className="mt-5"
      >
        <Link
          href="/panel/icerikler"
          className="group flex min-h-[68px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
            <FolderKanban
              size={20}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
              Tüm İçerikler
            </h2>

            <p className="mt-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
              Tüm çalışma ve deneme içeriklerini bir arada bul.
            </p>
          </div>

          <ChevronRight
            size={17}
            strokeWidth={1.9}
            aria-hidden="true"
            className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
          />
        </Link>
      </section>
    </div>
  );
}