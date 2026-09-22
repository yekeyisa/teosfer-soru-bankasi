"use client";

import { ChevronRight } from "lucide-react";

type QuestionMetaBarProps = {
  examLabel?: string | null;
  branchLabel?: string | null;
  difficulty?: string | null;
  compact?: boolean;
};

export default function QuestionMetaBar({
  examLabel,
  branchLabel,
  difficulty,
  compact = false,
}: QuestionMetaBarProps) {
  if (!examLabel && !branchLabel && !difficulty) return null;

  return (
    <div
      className={[
        "flex items-center justify-between gap-3 bg-[var(--ts-surface-soft)]",
        compact
          ? "mb-4 min-h-11 rounded-xl px-3 py-2 sm:px-3.5"
          : "mb-5 min-h-14 rounded-2xl px-4 py-3 sm:px-5",
      ].join(" ")}
    >
      <div
        className={[
          "flex min-w-0 items-center gap-2 font-bold",
          compact ? "text-[12px]" : "text-[13px] sm:text-sm",
        ].join(" ")}
      >
        {examLabel ? (
          <span className="shrink-0 text-[var(--ts-brand-strong)]">
            {examLabel}
          </span>
        ) : null}

        {examLabel && branchLabel ? (
          <ChevronRight
            size={compact ? 13 : 14}
            className="shrink-0 text-[var(--ts-muted)]"
            aria-hidden="true"
          />
        ) : null}

        {branchLabel ? (
          <span className="truncate text-[var(--ts-text-secondary)]">
            {branchLabel}
          </span>
        ) : null}
      </div>

      {difficulty ? (
        <span
          className={[
            "shrink-0 bg-[var(--ts-surface-muted)] font-extrabold text-[var(--ts-brand-strong)]",
            compact
              ? "rounded-lg px-2.5 py-1 text-[10px]"
              : "rounded-xl px-3 py-1.5 text-xs",
          ].join(" ")}
        >
          {difficulty}
        </span>
      ) : null}
    </div>
  );
}
