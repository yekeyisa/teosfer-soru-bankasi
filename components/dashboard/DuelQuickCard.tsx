"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { TeosferDuelIcon } from "@/components/icons/TeosferIcons";

export default function DuelQuickCard() {
  return (
    <Link
      href="/duello"
      className="group flex min-h-[64px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 shadow-sm transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
    >
      <div
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E2EDF8] text-[#0B548B] dark:bg-[#1D4463] dark:text-[#8AB9E2]"
      >
        <TeosferDuelIcon
          size={21}
          isActive
        />
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
          Düelloya hızlı giriş
        </h3>

        <p className="mt-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
          Bilgini hemen test et
        </p>
      </div>

      <ChevronRight
        size={17}
        strokeWidth={1.9}
        aria-hidden="true"
        className="shrink-0 text-[#0B548B] transition-transform group-hover:translate-x-0.5 dark:text-[#8AB9E2]"
      />
    </Link>
  );
}