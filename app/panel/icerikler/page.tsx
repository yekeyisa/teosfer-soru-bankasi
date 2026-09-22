"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  FileText,
  Info,
  Layers3,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";

type ExamType = "DKAB" | "DHBT" | "MBSTS";

function normalizeExamType(value: string | null | undefined): ExamType {
  const normalized = String(value ?? "").trim().toUpperCase();

  if (normalized === "DKAB" || normalized === "DHBT" || normalized === "MBSTS") {
    return normalized;
  }

  return "DHBT";
}

function examDisplayName(examType: ExamType) {
  return examType === "DKAB" ? "DKAB ÖABT" : examType;
}

type CatalogItem = {
  title: string;
  description: string;
  href: string;
  icon: React.ComponentType<{
    size?: number;
    strokeWidth?: number;
    className?: string;
  }>;
};

function CatalogRow({
  title,
  description,
  href,
  icon: Icon,
}: CatalogItem) {
  return (
    <Link
      href={href}
      className="group flex min-h-[76px] items-center gap-3 border-b border-[var(--ts-border)] px-1 py-3.5 last:border-b-0 sm:px-2"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
        <Icon size={19} strokeWidth={1.9} />
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-[var(--ts-text)]">
          {title}
        </h2>

        <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-[18px] text-[var(--ts-text-secondary)] sm:line-clamp-1">
          {description}
        </p>
      </div>

      <ChevronRight
        size={17}
        strokeWidth={1.9}
        className="shrink-0 text-[var(--ts-muted)] transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}

export default function AllContentPage() {
  const router = useRouter();
  const { profile } = useAuth();

  const exam = normalizeExamType(profile?.exam_type);
  const examKey = exam.toLowerCase();
  const examName = examDisplayName(exam);

  const items: CatalogItem[] = [
    {
      title: "Branş Testleri",
      description: "Branş bazında yayınlanmış testleri incele.",
      href: "/panel/brans-testleri",
      icon: BookOpen,
    },
    {
      title: "Genel Denemeler",
      description: `${examName} dağılımına uygun tam kapsamlı denemeleri incele.`,
      href: `/panel/denemeler#${examKey}-genel-denemeler`,
      icon: FileText,
    },
    {
      title: "Branş Denemeleri",
      description: "Tek branşta sınav temposunu ve performansını ölç.",
      href: `/panel/denemeler#${examKey}-brans-denemeleri`,
      icon: Layers3,
    },
  ];

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }

    router.push("/panel/kesfet");
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-[calc(7rem+env(safe-area-inset-bottom))]">
      <header className="pt-1">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Keşfet sayfasına geri dön"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] transition-colors hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
          >
            <ArrowLeft size={17} strokeWidth={1.9} />
          </button>

          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.11em] text-[var(--ts-brand-strong)]">
              {examName}
            </p>

            <h1 className="mt-0.5 text-[22px] font-extrabold tracking-[-0.035em] text-[var(--ts-text)] sm:text-2xl">
              Tüm İçerikler
            </h1>

            <p className="mt-1.5 max-w-xl text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              Yayınlanmış test ve denemelere tek yerden ulaş.
            </p>
          </div>
        </div>
      </header>

      <section
        aria-label="Yayınlanmış içerik türleri"
        className="overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] sm:px-4"
      >
        {items.map((item) => (
          <CatalogRow
            key={item.title}
            title={item.title}
            description={item.description}
            href={item.href}
            icon={item.icon}
          />
        ))}
      </section>

      <aside className="flex items-start gap-2 px-1 text-[12px] leading-5 text-[var(--ts-muted)]">
        <Info
          size={14}
          strokeWidth={1.7}
          className="mt-[3px] shrink-0"
          aria-hidden="true"
        />
        <p>
          Bu katalog yalnızca yayınlanmış sabit test ve denemeleri içerir.
          Günlük 10 ve AI Koç akışlarına ana panelden ulaşabilirsiniz.
        </p>
      </aside>
    </div>
  );
}
