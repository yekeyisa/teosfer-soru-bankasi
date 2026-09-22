"use client";

import ExamSelector from "@/components/exams/ExamSelector";

export default function MobileTopBar() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--ts-border)] bg-[color:var(--ts-surface)]/95 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="flex h-14 items-center justify-end px-4">
        <div className="w-[106px] shrink-0">
          <ExamSelector compact />
        </div>
      </div>
    </header>
  );
}
