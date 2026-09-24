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

      <span className="shrink-0 text-[#637B96] dark:text-[#A4BAD3]" aria-hidden="true">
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
    <h2 id={id} className="mb-2.5 px-0.5 text-[14px] font-bold text-[var(--ts-text)]">
      {title}
    </h2>
  );
}

export default function KesfetPage() {
  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-3">
      <section aria-labelledby="work-title">
        <SectionHeading
          id="work-title"
          title="Çalış"
        />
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
        <SectionHeading
          id="exam-title"
          title="Kendini sına"
        />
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
        <SectionHeading
          id="track-title"
          title="Takip et"
        />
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
