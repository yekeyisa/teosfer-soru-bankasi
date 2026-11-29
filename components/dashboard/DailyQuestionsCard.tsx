"use client";

import React, {
  useEffect,
  useState,
} from "react";

import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { TeosferTargetIcon } from "@/components/icons/TeosferIcons";

export default function DailyQuestionsCard() {
  const dailyGoal = 10;

  const [
    solvedCount,
    setSolvedCount,
  ] =
    useState(0);

  const [loading, setLoading] =
    useState(true);

  const [failed, setFailed] =
    useState(false);

  useEffect(() => {
    let mounted = true;

    async function loadProgress() {
      try {
        if (mounted) {
          setFailed(false);
          setLoading(true);
        }

        const response =
          await fetch(
            "/api/daily-question",
            {
              method: "GET",
              cache: "no-store",
            }
          );

        const result =
          await response.json();

        if (!mounted) {
          return;
        }

        if (
          response.ok &&
          result?.success
        ) {
          setSolvedCount(
            Math.min(
              Math.max(
                Number(
                  result?.progress
                    ?.solvedCount || 0
                ),
                0
              ),
              dailyGoal
            )
          );
          setFailed(false);
        } else {
          setFailed(true);
        }
      } catch {
        if (mounted) {
          setFailed(true);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadProgress();

    return () => {
      mounted = false;
    };
  }, []);

  const safeSolved =
    Math.min(
      Math.max(
        solvedCount,
        0
      ),
      dailyGoal
    );

  const percentage =
    Math.round(
      (safeSolved /
        dailyGoal) *
        100
    );

  const completed =
    safeSolved >= dailyGoal;

  return (
    <Link
      href="/panel/gunluk-10"
      className="group flex min-h-[68px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)] transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/35"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text)]">
        <TeosferTargetIcon
          size={20}
        />
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
          Günlük 10
        </h3>

        <div className="mt-1 flex min-w-0 items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
            {failed
              ? "İlerleme yüklenemedi"
              : completed
                ? "Bugünün seti tamamlandı"
                : "Bugünün ücretsiz seti"}
          </p>

          {!loading && !failed ? (
            <div className="hidden h-[4px] w-11 shrink-0 overflow-hidden rounded-full bg-[var(--ts-surface-muted)] min-[350px]:block">
              <div
                className={[
                  "h-full rounded-full transition-[width] duration-300",
                  completed
                    ? "bg-[var(--ts-success)]"
                    : "bg-[var(--ts-teal)]",
                ].join(" ")}
                style={{
                  width: `${percentage}%`,
                }}
              />
            </div>
          ) : null}

          {loading ? (
            <span
              aria-hidden="true"
              className="inline-block h-3.5 w-7 shrink-0 rounded bg-slate-200/70 dark:bg-white/[0.06]"
            />
          ) : failed ? (
            <span className="shrink-0 text-[11px] font-semibold text-[var(--ts-text-secondary)]">
              Yüklenemedi
            </span>
          ) : (
            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[var(--ts-text-secondary)]">
              {safeSolved}/{dailyGoal}
            </span>
          )}
        </div>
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
