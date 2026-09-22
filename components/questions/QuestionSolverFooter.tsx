"use client";

import type { LucideIcon } from "lucide-react";

type FooterAction = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  icon?: LucideIcon;
};

type QuestionSolverFooterProps = {
  secondary?: FooterAction | null;
  primary: FooterAction;
  keepFixedUntilDesktop?: boolean;
};

export default function QuestionSolverFooter({
  secondary = null,
  primary,
  keepFixedUntilDesktop = false,
}: QuestionSolverFooterProps) {
  const SecondaryIcon =
    secondary?.icon;

  const PrimaryIcon =
    primary.icon;

  const responsiveStaticClass =
    keepFixedUntilDesktop
      ? "xl:static xl:mt-8 xl:rounded-2xl xl:border xl:p-3 xl:shadow-none"
      : "sm:static sm:mt-8 sm:rounded-2xl sm:border sm:p-3 sm:shadow-none";

  return (
    <div
      className={[
        "fixed inset-x-0 bottom-0 z-40 border-t border-[var(--ts-border)] bg-[color:var(--ts-surface)]/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-10px_28px_-24px_rgba(15,23,42,0.30)] backdrop-blur-xl",
        responsiveStaticClass,
      ].join(" ")}
    >
      <div className="mx-auto w-full max-w-4xl">
        <div
          className={[
            "gap-2",
            secondary
              ? "grid grid-cols-[42fr_58fr]"
              : "flex justify-end",
          ].join(" ")}
        >
          {secondary ? (
            <button
              type="button"
              onClick={
                secondary.onClick
              }
              disabled={
                secondary.disabled
              }
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 text-sm font-bold text-[var(--ts-text-secondary)] transition-colors hover:border-[var(--ts-brand)]/35 hover:text-[var(--ts-brand)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {SecondaryIcon ? (
                <SecondaryIcon
                  size={18}
                  aria-hidden="true"
                />
              ) : null}

              {secondary.label}
            </button>
          ) : null}

          <button
            type="button"
            onClick={
              primary.onClick
            }
            disabled={
              primary.disabled
            }
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand-strong)] px-5 text-sm font-extrabold text-white shadow-[0_14px_30px_-24px_rgba(18,62,130,0.75)] transition-colors hover:bg-[var(--ts-brand)] disabled:cursor-not-allowed disabled:opacity-50 xl:min-w-48"
          >
            {primary.label}

            {PrimaryIcon ? (
              <PrimaryIcon
                size={18}
                aria-hidden="true"
              />
            ) : null}
          </button>
        </div>
      </div>
    </div>
  );
}