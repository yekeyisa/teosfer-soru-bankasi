"use client";

import {
  ArrowLeft,
  Bookmark,
  Clock3,
  EllipsisVertical,
} from "lucide-react";

type QuestionSolverHeaderProps = {
  current: number;
  total: number;
  progress: number;

  onBack: () => void;
  backDisabled?: boolean;

  timerText?: string | null;
  timerCritical?: boolean;

  bookmarked?: boolean;
  bookmarkDisabled?: boolean;
  onToggleBookmark?: (() => void) | null;

  onOpenTools?: (() => void) | null;

  title?: string;
};

export default function QuestionSolverHeader({
  current,
  total,
  progress,

  onBack,
  backDisabled = false,

  timerText = null,
  timerCritical = false,

  bookmarked = false,
  bookmarkDisabled = false,
  onToggleBookmark = null,

  onOpenTools = null,

  title,
}: QuestionSolverHeaderProps) {
  return (
    <header className="sticky top-0 z-30 -mx-4 bg-[color:var(--ts-bg)]/95 px-4 pb-3 pt-1 backdrop-blur-xl sm:-mx-6 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <div className="grid min-h-12 grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2">
          {/* Geri */}
          <button
            type="button"
            onClick={onBack}
            disabled={backDisabled}
            aria-label="Geri"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--ts-text)] transition-colors hover:bg-[var(--ts-surface-soft)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowLeft
              size={23}
              strokeWidth={1.9}
            />
          </button>

          {/* Soru sayacı */}
          <div className="min-w-0 text-center">
            <div className="truncate text-[17px] font-extrabold tracking-[-0.02em] text-[var(--ts-text)] sm:text-lg">
              Soru {current} / {total}
            </div>

            {title ? (
              <div className="mt-0.5 hidden truncate text-[11px] font-semibold text-[var(--ts-text-secondary)] sm:block">
                {title}
              </div>
            ) : null}
          </div>

          {/* Sağ araçlar */}
          <div className="flex min-w-[44px] items-center justify-end gap-0.5">
            {timerText ? (
              <div
                className={[
                  "mr-0.5 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-1.5 text-sm font-bold tabular-nums sm:px-2",
                  timerCritical
                    ? "bg-red-500/10 text-red-600 dark:text-red-300"
                    : "text-[var(--ts-text)]",
                ].join(" ")}
              >
                <Clock3
                  size={18}
                  className={
                    timerCritical
                      ? "text-red-500"
                      : "text-[var(--ts-brand-strong)]"
                  }
                />

                {timerText}
              </div>
            ) : null}

            {onToggleBookmark ? (
              <button
                type="button"
                onClick={onToggleBookmark}
                disabled={bookmarkDisabled}
                aria-label={
                  bookmarked
                    ? "İşareti kaldır"
                    : "Soruyu işaretle"
                }
                aria-pressed={bookmarked}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--ts-text)] transition-colors hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-brand)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Bookmark
                  size={21}
                  strokeWidth={1.9}
                  fill={
                    bookmarked
                      ? "currentColor"
                      : "none"
                  }
                />
              </button>
            ) : null}

            {onOpenTools ? (
              <button
                type="button"
                onClick={onOpenTools}
                aria-label="Soru Araçları ve Gezinti"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--ts-text)] transition-colors hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25"
              >
                <EllipsisVertical
                  size={21}
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              </button>
            ) : null}
          </div>
        </div>

        {/* Progress */}
        <div
          role="progressbar"
          aria-label="Test ilerlemesi"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(Math.min(Math.max(progress, 0), 100))}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--ts-surface-muted)]"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--ts-brand)] to-[var(--ts-brand-strong)] transition-[width] duration-300 ease-out"
            style={{
              width: `${Math.min(
                Math.max(progress, 0),
                100
              )}%`,
            }}
          />
        </div>
      </div>
    </header>
  );
}