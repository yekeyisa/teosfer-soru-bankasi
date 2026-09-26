"use client";

import Link from "next/link";
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Layers,
  LayoutGrid,
  TrendingUp,
} from "lucide-react";

type DiscoverItemProps = {
  href: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  tone?: "blue" | "teal";
};

function DiscoverItem({
  href,
  title,
  description,
  icon,
  tone = "blue",
}: DiscoverItemProps) {
  const iconTone =
    tone === "teal"
      ? "bg-[#E7F7F6] text-[#159A9C] dark:bg-[#0F2B39] dark:text-[#52C2C0]"
      : "bg-[#EDF4FC] text-[#2464D8] dark:bg-[#112342] dark:text-[#74A2F2]";

  return (
    <Link
      href={href}
      className="flex min-h-[76px] items-center gap-3.5 rounded-[16px] border border-slate-200 bg-white px-4 py-3 shadow-[0_5px_18px_-16px_rgba(15,23,42,0.16)] hover:bg-[#F7FAFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#74D3D6] dark:border-white/[0.09] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)] sm:px-5"
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${iconTone}`}
        aria-hidden="true"
      >
        {icon}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold leading-tight text-[var(--ts-text)]">
          {title}
        </span>

        <span className="mt-1 block text-[12px] leading-[1.4] text-[var(--ts-text-secondary)]">
          {description}
        </span>
      </span>

      <span
        className="shrink-0 text-[#637B96] dark:text-[#A4BAD3]"
        aria-hidden="true"
      >
        <ChevronRight size={17} strokeWidth={1.9} />
      </span>
    </Link>
  );
}

function SectionHeading({
  id,
  title,
}: {
  id: string;
  title: string;
}) {
  return (
    <h2
      id={id}
      className="mb-2.5 px-0.5 text-[14px] font-bold text-[var(--ts-text)]"
    >
      {title}
    </h2>
  );
}

function LibraryHero() {
  return (
    <div
      aria-hidden="true"
      className="relative mb-5 overflow-hidden rounded-[22px] border border-slate-200 bg-gradient-to-br from-[#F7FAFE] via-[#F4F8FC] to-[#EDF4FA] px-5 pt-5 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.28)] dark:border-white/[0.08] dark:from-[#101A29] dark:via-[#122033] dark:to-[#102738]"
    >
      {/* Soft ambient light */}
      <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[#9FD7E8]/20 blur-3xl dark:bg-[#2A8796]/15" />

      <div className="relative">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#72849A] dark:text-[#91A7BD]">
          Keşfet
        </p>

        <p className="mt-1 text-[18px] font-extrabold tracking-[-0.02em] text-[#0B1C38] dark:text-white">
          Çalışma kütüphanen
        </p>

        <p className="mt-1 max-w-md text-[12px] leading-[1.5] text-[#66778D] dark:text-[#A7B7C8]">
          Branş testleri, denemeler ve gelişim araçları tek yerde.
        </p>

        {/* Decorative books */}
        <div className="relative mt-5 flex h-[96px] items-end gap-[6px] px-2">
          <div className="h-[60px] w-[24px] rounded-t-[4px] border border-[#BFCFE0] bg-[#DCE9F5] dark:border-[#37516A] dark:bg-[#1D3650]" />

          <div className="h-[76px] w-[28px] rounded-t-[4px] bg-[#143C6B] shadow-sm dark:bg-[#1F5A88]">
            <div className="mx-auto mt-3 h-[2px] w-4 rounded-full bg-white/45" />
          </div>

          <div className="h-[67px] w-[25px] rounded-t-[4px] bg-[#BFE8E5] dark:bg-[#195758]">
            <div className="mx-auto mt-3 h-[2px] w-4 rounded-full bg-[#278E8E]/45 dark:bg-[#63C8C5]/50" />
          </div>

          <div className="flex h-[84px] w-[30px] items-start justify-center rounded-t-[5px] bg-[#2464D8] pt-3 shadow-sm dark:bg-[#2E6CC5]">
            <BookOpen
              size={15}
              strokeWidth={1.8}
              className="text-white"
            />
          </div>

          <div className="h-[70px] w-[25px] rounded-t-[4px] bg-[#E2D5C4] dark:bg-[#5E5144]" />

          <div className="h-[79px] w-[28px] rounded-t-[4px] bg-[#159A9C] shadow-sm dark:bg-[#177C7F]">
            <div className="mx-auto mt-3 h-[2px] w-4 rounded-full bg-white/45" />
          </div>

          <div className="h-[63px] w-[24px] rounded-t-[4px] bg-[#D9E8F6] dark:bg-[#25445F]" />

          {/* Horizontal stack */}
          <div className="ml-auto flex flex-col items-end gap-[4px] pb-[1px]">
            <div className="h-[14px] w-[66px] rounded-[3px] bg-[#11385F] dark:bg-[#315E86]" />
            <div className="h-[14px] w-[76px] rounded-[3px] bg-[#7CCACB] dark:bg-[#267C7E]" />
            <div className="h-[15px] w-[59px] rounded-[3px] bg-[#D8C7B1] dark:bg-[#665748]" />
          </div>

          {/* Shelf */}
          <div className="absolute inset-x-0 bottom-0">
            <div className="h-[5px] rounded-t-[4px] bg-[#A8BACB] dark:bg-[#425A70]" />
            <div className="h-[9px] bg-[#8197AA] dark:bg-[#314658]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function KesfetPage() {
  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-3">
      <LibraryHero />

      <section aria-labelledby="work-title">
        <SectionHeading id="work-title" title="Çalış" />

        <div className="space-y-2.5">
          <DiscoverItem
            href="/panel/brans-testleri"
            title="Branş Testleri"
            description="Branşını seç, konu konu sorular çöz."
            icon={<BookOpen size={19} strokeWidth={1.9} />}
          />

          <DiscoverItem
            href="/panel/calisma"
            title="Çalışma"
            description="Günlük planın ve çalışma araçların."
            tone="teal"
            icon={<CalendarDays size={19} strokeWidth={1.9} />}
          />
        </div>
      </section>

      <section aria-labelledby="exam-title" className="mt-6">
        <SectionHeading id="exam-title" title="Kendini sına" />

        <div className="space-y-2.5">
          <DiscoverItem
            href="/panel/denemeler/genel"
            title="Genel Denemeler"
            description="Sınav dağılımına uygun tam deneme."
            icon={<ClipboardList size={19} strokeWidth={1.9} />}
          />

          <DiscoverItem
            href="/panel/denemeler/brans"
            title="Branş Denemeleri"
            description="Tek branşta sınav temponu ölç."
            tone="teal"
            icon={<Layers size={19} strokeWidth={1.9} />}
          />
        </div>
      </section>

      <section aria-labelledby="track-title" className="mt-6">
        <SectionHeading id="track-title" title="Takip et" />

        <DiscoverItem
          href="/panel/gelisim"
          title="Gelişim"
          description="Performansını ve öncelikli alanlarını incele."
          tone="teal"
          icon={<TrendingUp size={19} strokeWidth={1.9} />}
        />
      </section>

      <section aria-label="Tüm içerikler" className="mt-5">
        <DiscoverItem
          href="/panel/icerikler"
          title="Tüm İçerikler"
          description="Çalışma ve deneme içeriklerini bir arada bul."
          icon={<LayoutGrid size={19} strokeWidth={1.9} />}
        />
      </section>
    </div>
  );
}