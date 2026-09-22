"use client";

import Link from "next/link";

import TeosferLogo from "@/components/brand/TeosferLogo";
import ExamSelector from "@/components/exams/ExamSelector";

export default function MobileTopBar() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--ts-border)] bg-[color:var(--ts-surface)]/95 backdrop-blur-xl">
      <div className="flex h-14 items-center justify-between gap-3 px-4 pt-[env(safe-area-inset-top)]">
        <Link
          href="/panel"
          aria-label="TEOSFER Bugün"
          className="min-w-0 shrink rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/45"
        >
          <TeosferLogo variant="wordmark" wordmarkSize={15} />
        </Link>

        <div className="w-[106px] shrink-0">
          <ExamSelector compact />
        </div>
      </div>
    </header>
  );
}