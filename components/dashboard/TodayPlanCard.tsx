"use client";

import React, {
  useEffect,
  useState,
} from "react";

import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { TeosferBrainIcon } from "@/components/icons/TeosferIcons";
import { supabase } from "@/lib/supabaseClient";

interface DailyPlanResult {
  question_ids: string[];
  completed_ids: string[];
  ai_rationale: string | null;

  status:
    | "pending"
    | "in_progress"
    | "completed";

  cached?: boolean;
  no_questions_available?: boolean;

  total_question_count?: number;
  free_question_limit?: number;
  locked_question_count?: number;

  exam_type?: string;
  profile_exam_type?: string;
  scope_locked?: boolean;
  global_daily_scope?: boolean;
}

export default function TodayPlanCard() {
  const {
    user,
    loading: authLoading,
  } = useAuth();

  const [plan, setPlan] =
    useState<DailyPlanResult | null>(
      null
    );

  const [loading, setLoading] =
    useState(true);

  const [failed, setFailed] =
    useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadPlan() {
      if (!user) {
        if (!cancelled) {
          setPlan(null);
          setLoading(false);
        }

        return;
      }

      try {
        setLoading(true);
        setFailed(false);

        const {
          data,
          error,
        } = await supabase.rpc(
          "get_or_create_global_daily_plan"
        );

        if (error) {
          throw error;
        }

        if (!cancelled) {
          setPlan(
            data as DailyPlanResult
          );
        }
      } catch (error) {
        console.error(
          "Bugünkü AI planı yüklenemedi:",
          error
        );

        if (!cancelled) {
          setPlan(null);
          setFailed(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!authLoading) {
      void loadPlan();
    }

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    user,
  ]);

  const questionIds =
    plan?.question_ids ?? [];

  const completedIds =
    plan?.completed_ids ?? [];

  const totalCount =
    questionIds.length;

  const fullPlanCount =
    plan?.total_question_count ??
    totalCount;

  const lockedCount =
    plan?.locked_question_count ??
    Math.max(
      fullPlanCount - totalCount,
      0
    );

  const completedCount =
    Math.min(
      completedIds.length,
      totalCount
    );

  const remaining =
    Math.max(
      totalCount -
        completedCount,
      0
    );

  const hasPlan =
    totalCount > 0 &&
    !plan?.no_questions_available;

  const completed =
    hasPlan &&
    completedCount >= totalCount;

  const summary = failed
    ? "AI Koç şu anda yüklenemedi. Çalışma ekranından tekrar deneyebilirsin."
    : !hasPlan
      ? "Bugünün görevi hazırlanıyor."
      : completed
        ? "Bugünkü kişisel tekrarını tamamladın."
        : plan?.ai_rationale ||
          `${remaining} soruluk kişisel tekrarın hazır.`;

  return (
    <Link
      href="/panel/calisma/bugun"
      className="group flex min-h-[68px] items-center gap-3 rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-2.5 shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)] transition-colors hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/35"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text)]">
        <TeosferBrainIcon
          size={20}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
            AI Koç
          </h3>

          <div className="ml-auto shrink-0">
            {loading ||
            authLoading ? (
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-7 rounded bg-slate-200/70 dark:bg-white/[0.06]"
              />
            ) : hasPlan ? (
              <span className="text-[11px] font-semibold tabular-nums text-[var(--ts-brand-strong)]">
                {completed
                  ? "Tamamlandı"
                  : `${completedCount}/${totalCount}`}
              </span>
            ) : null}
          </div>
        </div>

        <p className="mt-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
          {summary}
        </p>

        {lockedCount > 0 ? (
          <span className="sr-only">
            {lockedCount} ek soru kilitli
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
