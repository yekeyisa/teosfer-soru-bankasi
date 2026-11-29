"use client";

import React, {
  useEffect,
  useMemo,
  useState,
} from "react";

import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import { TeosferShieldIcon } from "@/components/icons/TeosferIcons";
import { examBranchName } from "@/lib/exams";
import { supabase } from "@/lib/supabaseClient";
import { withQuestionSubjects } from "@/lib/question-subjects";

type ExamType =
  | "DKAB"
  | "DHBT"
  | "MBSTS";

type PerformanceRow = {
  is_correct: boolean;

  questions:
    | {
        subject: string | null;
      }
    | {
        subject: string | null;
      }[]
    | null;
};

type BranchStat = {
  name: string;
  accuracy: number;
  wrongCount: number;
  correctCount: number;
  total: number;
  hasEnoughData: boolean;
};

const MIN_SAMPLE_SIZE = 10;
const DASHBOARD_VISIBLE_COUNT = 1;

function normalizeExamType(
  value: string | null | undefined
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

export default function WeakBranchesCard() {
  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();
  const { selectedExam, examReady } = useExam();

  const activeExamType = normalizeExamType(selectedExam);

  const [rows, setRows] =
    useState<PerformanceRow[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [failed, setFailed] =
    useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadWeakBranches() {
      if (!user?.id) {
        if (!cancelled) {
          setRows([]);
          setFailed(false);
          setLoading(false);
        }

        return;
      }

      /*
       * AuthContext can finish auth loading before
       * the profile fetch completes. Never fall back
       * to another exam while profile is still null.
       */
      if (!profile || !examReady) {
        if (!cancelled) {
          setLoading(true);
        }

        return;
      }

      if (!activeExamType) {
        if (!cancelled) {
          setRows([]);
          setFailed(true);
          setLoading(false);
        }

        return;
      }

      try {
        setLoading(true);
        setFailed(false);

        /*
         * Current-exam performance only.
         * Do not remove the exam filter on error:
         * mixing DKAB/DHBT/MBSTS rows would produce
         * invalid branch analytics.
         */
        const {
          data: rawSubjectRows,
          error: perfError,
        } = await supabase
          .from("user_performance")
          .select(
            "is_correct, question_id"
          )
          .eq(
            "user_id",
            user.id
          )
          .eq(
            "exam_type",
            activeExamType
          );

        if (perfError) {
          throw perfError;
        }

        const perfData = await withQuestionSubjects(rawSubjectRows ?? []);

        if (!cancelled) {
          setRows(
            (perfData ?? []) as unknown as PerformanceRow[]
          );
          setFailed(false);
        }
      } catch (error) {
        console.error(
          "Çalışma önceliği verileri yüklenemedi:",
          error
        );

        if (!cancelled) {
          setRows([]);
          setFailed(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!authLoading) {
      void loadWeakBranches();
    }

    return () => {
      cancelled = true;
    };
  }, [
    user,
    profile,
    examReady,
    activeExamType,
    authLoading,
  ]);

  const branches =
    useMemo<BranchStat[]>(
      () => {
        if (!activeExamType) {
          return [];
        }

        const grouped: Record<
          string,
          {
            correct: number;
            wrong: number;
            total: number;
          }
        > = {};

        for (const row of rows) {
          const question =
            Array.isArray(
              row.questions
            )
              ? row.questions[0]
              : row.questions;

          const branch =
            examBranchName(
              activeExamType,
              question?.subject
            );

          if (!branch) {
            continue;
          }

          if (!grouped[branch]) {
            grouped[branch] = {
              correct: 0,
              wrong: 0,
              total: 0,
            };
          }

          grouped[branch].total += 1;

          if (
            row.is_correct === true
          ) {
            grouped[branch].correct += 1;
          } else {
            grouped[branch].wrong += 1;
          }
        }

        return Object.entries(
          grouped
        )
          .map(
            ([
              name,
              stat,
            ]) => ({
              name,

              accuracy:
                stat.total > 0
                  ? Math.round(
                      (stat.correct /
                        stat.total) *
                        100
                    )
                  : 0,

              wrongCount:
                stat.wrong,

              correctCount:
                stat.correct,

              total:
                stat.total,

              hasEnoughData:
                stat.total >=
                MIN_SAMPLE_SIZE,
            })
          )
          .filter(
            (item) =>
              item.total > 0
          );
      },
      [
        rows,
        activeExamType,
      ]
    );

  const orderedBranches =
    useMemo(() => {
      const ready =
        branches
          .filter(
            (branch) =>
              branch.hasEnoughData
          )
          .sort(
            (a, b) =>
              a.accuracy -
                b.accuracy ||
              b.wrongCount -
                a.wrongCount ||
              b.total -
                a.total ||
              a.name.localeCompare(
                b.name,
                "tr"
              )
          );

      const preliminary =
        branches
          .filter(
            (branch) =>
              !branch.hasEnoughData
          )
          .sort(
            (a, b) =>
              b.total -
                a.total ||
              b.wrongCount -
                a.wrongCount ||
              a.name.localeCompare(
                b.name,
                "tr"
              )
          );

      return [
        ...ready,
        ...preliminary,
      ];
    }, [branches]);

  const visibleBranches =
    orderedBranches.slice(
      0,
      DASHBOARD_VISIBLE_COUNT
    );

  const hiddenCount =
    Math.max(
      orderedBranches.length -
        DASHBOARD_VISIBLE_COUNT,
      0
    );

  const isLoading =
    loading || authLoading;

  const primaryBranch =
    visibleBranches[0] ?? null;

  const subtitle =
    failed
      ? "Performans verisi yüklenemedi"
      : primaryBranch
        ? primaryBranch.hasEnoughData
          ? `${primaryBranch.name} · %${primaryBranch.accuracy} başarı`
          : `${primaryBranch.name} · Veri birikiyor`
        : "Soru çözdükçe öncelikli alanın burada görünecek";

  const ariaLabel =
    failed
      ? "Çalışma önceliği, performans verisi yüklenemedi"
      : primaryBranch
        ? primaryBranch.hasEnoughData
          ? `Çalışma önceliği: ${primaryBranch.name}, yüzde ${primaryBranch.accuracy} başarı`
          : `Çalışma önceliği: ${primaryBranch.name}, veri birikiyor`
        : "Çalışma önceliği";

  return (
    <Link
      href="/panel/gelisim?sekme=zayif-branslar"
      aria-label={ariaLabel}
      className="group flex min-h-[64px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)] transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text)]">
        <TeosferShieldIcon
          size={20}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
            Çalışma önceliği
          </h3>

          <div className="ml-auto shrink-0">
            {isLoading ? (
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-8 rounded bg-slate-200/70 dark:bg-white/[0.06]"
              />
            ) : !failed &&
              primaryBranch?.hasEnoughData ? (
              <span className="text-[11px] font-semibold tabular-nums text-[var(--ts-brand-strong)]">
                %{primaryBranch.accuracy}
              </span>
            ) : null}
          </div>
        </div>

        <p className="mt-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
          {isLoading
            ? "Performansın analiz ediliyor…"
            : subtitle}
        </p>

        {!failed &&
        primaryBranch ? (
          <span className="sr-only">
            {primaryBranch.correctCount} doğru,{" "}
            {primaryBranch.wrongCount} yanlış,{" "}
            {primaryBranch.total} toplam soru.
          </span>
        ) : null}

        {!failed &&
        hiddenCount > 0 ? (
          <span className="sr-only">
            {hiddenCount} alan daha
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
