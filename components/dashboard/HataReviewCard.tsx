"use client";

import React, {
  useEffect,
  useState,
} from "react";

import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { TeosferReviewIcon } from "@/components/icons/TeosferIcons";
import { supabase } from "@/lib/supabaseClient";
import { withQuestionSubjects } from "@/lib/question-subjects";

type ExamType =
  | "DKAB"
  | "DHBT"
  | "MBSTS";

type DueErrorRow = {
  id: string;
  stage: number | null;

  questions:
    | {
        subject: string | null;
      }
    | {
        subject: string | null;
      }[]
    | null;
};

type DueError = {
  id: string;
  subject: string;
  stage: number;
};

function normalizeExamType(
  value: unknown
): ExamType | null {
  const normalized = String(
    value ?? ""
  )
    .trim()
    .toUpperCase();

  if (
    normalized === "DKAB" ||
    normalized === "DHBT" ||
    normalized === "MBSTS"
  ) {
    return normalized;
  }

  return null;
}

function getNextIstanbulMidnightIso() {
  const parts =
    new Intl.DateTimeFormat(
      "en-CA",
      {
        timeZone:
          "Europe/Istanbul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }
    ).formatToParts(
      new Date()
    );

  const values =
    Object.fromEntries(
      parts.map((part) => [
        part.type,
        part.value,
      ])
    );

  const year = Number(
    values.year
  );

  const month = Number(
    values.month
  );

  const day = Number(
    values.day
  );

  /*
   * Europe/Istanbul is UTC+03:00.
   * The exclusive cutoff is tomorrow
   * 00:00 in Istanbul, matching the
   * daily Leitner semantics.
   */
  return new Date(
    Date.UTC(
      year,
      month - 1,
      day + 1,
      -3,
      0,
      0,
      0
    )
  ).toISOString();
}

export default function HataReviewCard() {
  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [loading, setLoading] =
    useState(true);

  const [failed, setFailed] =
    useState(false);

  const [dueCount, setDueCount] =
    useState(0);

  const [dueItems, setDueItems] =
    useState<DueError[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadDueErrors() {
      if (!user?.id) {
        if (!cancelled) {
          setDueCount(0);
          setDueItems([]);
          setFailed(false);
          setLoading(false);
        }

        return;
      }

      /*
       * AuthContext can finish auth loading
       * before the profile fetch completes.
       * Do not fall back to another exam.
       */
      if (!profile) {
        if (!cancelled) {
          setLoading(true);
        }

        return;
      }

      const examType =
        normalizeExamType(
          profile.exam_type
        );

      if (!examType) {
        if (!cancelled) {
          setDueCount(0);
          setDueItems([]);
          setFailed(true);
          setLoading(false);
        }

        return;
      }

      try {
        setLoading(true);
        setFailed(false);

        const tomorrowStartIso =
          getNextIstanbulMidnightIso();

        const {
          data: rawSubjectRows,
          error,
          count,
        } = await supabase
          .from("error_notebook")
          .select(
            `
              id,
              stage,
              question_id
            `,
            {
              count: "exact",
            }
          )
          .eq(
            "user_id",
            user.id
          )
          .eq(
            "exam_type",
            examType
          )
          .eq(
            "is_resolved",
            false
          )
          .lt(
            "next_review_at",
            tomorrowStartIso
          )
          .order(
            "next_review_at",
            {
              ascending: true,
            }
          )
          .limit(3);

        if (error) {
          throw error;
        }

        const data = await withQuestionSubjects(rawSubjectRows ?? []);

        const normalized =
          (
            (data ?? []) as DueErrorRow[]
          ).map((row) => {
            const question =
              Array.isArray(
                row.questions
              )
                ? row.questions[0]
                : row.questions;

            return {
              id: row.id,

              subject:
                question?.subject?.trim() ||
                "Genel",

              stage: Math.min(
                Math.max(
                  Number(
                    row.stage ?? 1
                  ),
                  1
                ),
                3
              ),
            };
          });

        if (!cancelled) {
          setDueCount(
            Math.max(
              Number(count ?? 0),
              0
            )
          );

          setDueItems(
            normalized
          );

          setFailed(false);
        }
      } catch (error) {
        console.error(
          "Hata tekrarları yüklenemedi:",
          error
        );

        if (!cancelled) {
          setDueCount(0);
          setDueItems([]);
          setFailed(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!authLoading) {
      void loadDueErrors();
    }

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    user,
    profile,
  ]);

  const isLoading =
    loading || authLoading;

  const hasDue =
    !failed &&
    dueCount > 0;

  const ariaLabel =
    failed
      ? "Hata tekrarları, yüklenemedi"
      : hasDue
        ? `Hata tekrarları, ${dueCount} soru tekrar bekliyor`
        : "Hata tekrarları";

  return (
    <Link
      href="/panel/calisma/yanlis-havuzu"
      aria-label={ariaLabel}
      className="group flex min-h-[64px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)] transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-teal)]/30"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E7F7F6] text-[#159A9C] dark:bg-[#159A9C]/15 dark:text-[#52C2C0]">
        <TeosferReviewIcon
          size={21}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
            Hata tekrarları
          </h3>

          <div className="ml-auto shrink-0">
            {isLoading ? (
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-8 rounded bg-slate-200/70 dark:bg-white/[0.06]"
              />
            ) : failed ? (
              <span className="text-[11px] font-semibold text-[var(--ts-text-secondary)]">
                Yüklenemedi
              </span>
            ) : hasDue ? (
              <span className="text-[11px] font-semibold tabular-nums text-[var(--ts-teal)]">
                {dueCount} soru
              </span>
            ) : null}
          </div>
        </div>

        <p className="mt-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
          {failed
            ? "Tekrar bilgisi alınamadı"
            : "Zorlandığın sorulara dön"}
        </p>

        {hasDue &&
        dueItems[0]?.subject ? (
          <span className="sr-only">
            Öncelikli alan:{" "}
            {dueItems[0].subject}
          </span>
        ) : null}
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
