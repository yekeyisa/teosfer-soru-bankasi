"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";
import {
  Calendar,
  CheckCircle2,
  Layers,
  ArrowLeft,
  Clock3,
  Target,
  TrendingUp,
  BookOpen,
  Coffee,
} from "lucide-react";
import {
  createAICoachPlan,
  getExamBranchForSubject,
  getWeekProgress,
  MonthlyPlan,
  BranchPerformance,
  ExamType,
} from "@/lib/aiStudyCoach";
import { canonicalSubjectDisplayName } from "@/lib/exams";
import {
  getIstanbulDateKey,
  getMsUntilIstanbulMidnight,
} from "@/lib/istanbulDate";

type AuthProfileWithExam = {
  exam_type?: unknown;
  daily_study_hours?: unknown;
  dailyStudyHours?: unknown;
  weekly_study_days?: unknown;
  weeklyStudyDays?: unknown;
  daily_minutes_target?: unknown;
};

type PerformanceRow = {
  question_id: string | null;
  test_session_id: string | null;
  is_correct: boolean;
  created_at: string | null;
  questions:
    | { subject?: string | null }
    | { subject?: string | null }[]
    | null;
};

type ErrorNotebookRow = {
  question_id: string;
  questions:
    | { subject?: string | null }
    | { subject?: string | null }[]
    | null;
};

type SessionRow = {
  id: string;
  net_score: number | string | null;
  correct_count: number | null;
  wrong_count: number | null;
  empty_count: number | null;
  completed_at: string | null;
};

function readPositiveNumber(
  ...values: unknown[]
): number | null {
  for (const value of values) {
    const number = Number(value);

    if (
      Number.isFinite(number) &&
      number > 0
    ) {
      return number;
    }
  }

  return null;
}

function normalizeExamType(
  value: unknown
): ExamType | null {
  const exam =
    typeof value === "string"
      ? value.trim().toUpperCase()
      : "";

  if (
    exam === "DKAB" ||
    exam === "DHBT" ||
    exam === "MBSTS"
  ) {
    return exam;
  }

  return null;
}

function readRelatedSubject(
  relation:
    | PerformanceRow["questions"]
    | ErrorNotebookRow["questions"]
): string {
  const row =
    Array.isArray(relation)
      ? relation[0]
      : relation;

  return (
    row?.subject?.trim() ||
    "Genel"
  );
}

export default function AylikProgramPage() {
  const router = useRouter();

  const {
    user,
    profile: authProfile,
    loading: authLoading,
  } = useAuth();

  const userId =
    user?.id ?? null;

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    monthlyPlan,
    setMonthlyPlan,
  ] =
    useState<MonthlyPlan | null>(
      null
    );

  const [
    examUnavailable,
    setExamUnavailable,
  ] = useState(Boolean(userId && !normalizeExamType(authProfile?.exam_type)));

  const [
    todayKey,
    setTodayKey,
  ] = useState(() =>
    getIstanbulDateKey()
  );

  const activeExam = normalizeExamType(authProfile?.exam_type);
  const dataScope = `${authLoading}:${userId ?? ""}:${activeExam ?? ""}`;
  const [planScope, setPlanScope] = useState(dataScope);
  if (planScope !== dataScope) {
    setPlanScope(dataScope);
    setMonthlyPlan(null);
    setLoading(Boolean(userId && activeExam));
    setExamUnavailable(Boolean(userId && !activeExam));
  }

  const loadData = useCallback(async () => {
    if (!userId || !activeExam) return;
    const profileWithExam = authProfile as AuthProfileWithExam | null | undefined;
    try {
        const [
          performanceResponse,
          errorNotebookResponse,
          sessionResponse,
        ] = await Promise.all([
          supabase
            .from(
              "user_performance"
            )
            .select(
              "question_id, test_session_id, is_correct, created_at, questions(subject)"
            )
            .eq(
              "user_id",
              userId
            )
            .eq(
              "exam_type",
              activeExam
            )
            .order(
              "created_at",
              {
                ascending: false,
              }
            ),

          supabase
            .from(
              "error_notebook"
            )
            .select(
              "question_id, questions(subject)"
            )
            .eq(
              "user_id",
              userId
            )
            .eq(
              "exam_type",
              activeExam
            )
            .eq(
              "is_resolved",
              false
            ),

          supabase
            .from(
              "test_sessions"
            )
            .select(
              "id, net_score, correct_count, wrong_count, empty_count, completed_at"
            )
            .eq(
              "user_id",
              userId
            )
            .eq(
              "exam_type",
              activeExam
            )
            .eq(
              "status",
              "completed"
            )
            .in(
              "session_type",
              [
                "exam",
                "branch_exam",
              ]
            )
            .order(
              "completed_at",
              {
                ascending: true,
              }
            ),
        ]);

        if (
          performanceResponse.error
        ) {
          throw performanceResponse.error;
        }

        if (
          errorNotebookResponse.error
        ) {
          throw errorNotebookResponse.error;
        }

        if (
          sessionResponse.error
        ) {
          throw sessionResponse.error;
        }

        const performanceRows =
          (performanceResponse.data ??
            []) as PerformanceRow[];

        const errorRows =
          (errorNotebookResponse.data ??
            []) as ErrorNotebookRow[];

        const sessions =
          (sessionResponse.data ??
            []) as SessionRow[];

        const branchStats: Record<
          string,
          {
            total: number;
            correct: number;
            wrong: number;
            lastStudyDate:
              | string
              | null;
            errorCount: number;
          }
        > = {};

        const seenQuestions = new Set<string>();
        const sessionStats = new Map<
          string,
          Map<string, { total: number; correct: number }>
        >();
        const seenSessionQuestions = new Set<string>();

        for (
          const row of
          performanceRows
        ) {
          const subject = getExamBranchForSubject(
            activeExam,
            readRelatedSubject(row.questions)
          );

          if (!subject || !row.question_id) continue;

          if (row.test_session_id) {
            const sessionKey = `${row.test_session_id}:${row.question_id}`;
            if (!seenSessionQuestions.has(sessionKey)) {
              seenSessionQuestions.add(sessionKey);
              const byBranch = sessionStats.get(row.test_session_id) ?? new Map();
              const stats = byBranch.get(subject) ?? { total: 0, correct: 0 };
              stats.total += 1;
              if (row.is_correct) stats.correct += 1;
              byBranch.set(subject, stats);
              sessionStats.set(row.test_session_id, byBranch);
            }
          }

          // Sıralama en yeniden eskiye: aynı soru birden fazla çözülmüşse
          // güncel performans için yalnızca son çözümü say.
          if (seenQuestions.has(row.question_id)) continue;
          seenQuestions.add(row.question_id);

          if (
            !branchStats[
              subject
            ]
          ) {
            branchStats[
              subject
            ] = {
              total: 0,
              correct: 0,
              wrong: 0,
              lastStudyDate:
                null,
              errorCount: 0,
            };
          }

          branchStats[
            subject
          ].total += 1;

          if (
            row.is_correct
          ) {
            branchStats[
              subject
            ].correct += 1;
          } else {
            branchStats[
              subject
            ].wrong += 1;
          }

          if (
            row.created_at &&
            (
              !branchStats[
                subject
              ].lastStudyDate ||
              new Date(
                row.created_at
              ).getTime() >
                new Date(
                  branchStats[
                    subject
                  ]
                    .lastStudyDate as string
                ).getTime()
            )
          ) {
            branchStats[
              subject
            ].lastStudyDate =
              row.created_at;
          }
        }

        for (
          const row of
          errorRows
        ) {
          const subject = getExamBranchForSubject(
            activeExam,
            readRelatedSubject(row.questions)
          );

          if (!subject) continue;

          if (
            !branchStats[
              subject
            ]
          ) {
            branchStats[
              subject
            ] = {
              total: 0,
              correct: 0,
              wrong: 0,
              lastStudyDate:
                null,
              errorCount: 0,
            };
          }

          branchStats[
            subject
          ].errorCount += 1;
        }

        const branchPerformances:
          BranchPerformance[] =
          Object.entries(
            branchStats
          ).map(
            ([
              name,
              stat,
            ]) => ({
              name,
              totalQuestions:
                stat.total,
              correctCount:
                stat.correct,
              wrongCount:
                stat.wrong,
              emptyCount: 0,
              successRate:
                stat.total >
                0
                  ? Math.round(
                      (stat.correct /
                        stat.total) *
                        100
                    )
                  : 0,
              lastStudyDate:
                stat.lastStudyDate,
              errorCount:
                stat.errorCount,
            })
          );

        const dailyStudyHours =
          readPositiveNumber(
            profileWithExam
              ?.daily_study_hours,
            profileWithExam
              ?.dailyStudyHours,
            readPositiveNumber(profileWithExam?.daily_minutes_target) !== null
              ? Number(profileWithExam?.daily_minutes_target) / 60
              : null
          ) ?? 2;

        const weeklyStudyDays =
          Math.max(
            1,
            Math.min(
              7,
              Math.round(
                readPositiveNumber(
                  profileWithExam
                    ?.weekly_study_days,
                  profileWithExam
                    ?.weeklyStudyDays
                ) ?? 6
              )
            )
          );

        const studentProfile = {
          targetExam:
            activeExam,
          dailyStudyHours,
          weeklyStudyDays,
        };

        const denemeResults =
          sessions.map(
            (session) => ({
              id: session.id,
              completedAt:
                session.completed_at ??
                undefined,
              net: Number(
                session.net_score ??
                  0
              ),
              correctCount:
                Number(
                  session.correct_count ??
                    0
                ),
              wrongCount:
                Number(
                  session.wrong_count ??
                    0
                ),
              emptyCount:
                Number(
                  session.empty_count ??
                    0
                ),
              branchBreakdown: Object.fromEntries(
                Array.from(sessionStats.get(session.id) ?? []).map(
                  ([branch, stat]) => [branch, Math.round(100 * stat.correct / stat.total)]
                )
              ),
            })
          );

        const plan =
          createAICoachPlan(
            studentProfile,
            branchPerformances,
            denemeResults,
            []
          );

        setMonthlyPlan(plan);
      } catch (error) {
        console.error(
          "Aylık program yüklenemedi:",
          error
        );

        setMonthlyPlan(null);
      } finally {
        setLoading(false);
      }
    }, [
      activeExam,
      authProfile,
      userId,
    ]);

  useEffect(() => {
    if (
      !authLoading &&
      !userId
    ) {
      router.push(
        "/sign-in"
      );
      return;
    }

    if (userId) {
      void (async () => { await loadData(); })();
    }
  }, [
    authLoading,
    userId,
    router,
    loadData,
  ]);

  useEffect(() => {
    const timeoutId =
      window.setTimeout(
        () => {
          setTodayKey(
            getIstanbulDateKey()
          );
        },
        getMsUntilIstanbulMidnight()
      );

    return () =>
      window.clearTimeout(
        timeoutId
      );
  }, [todayKey]);

  // =========================================================
  // HAFTALIK İLERLEME
  // =========================================================

  const weekProgresses =
    useMemo(() => {
      if (!monthlyPlan) {
        return [];
      }

      return monthlyPlan.weeks.map(
        (week) =>
          getWeekProgress(
            week
          )
      );
    }, [monthlyPlan]);

  // =========================================================
  // LOADING
  // =========================================================

  if (
    loading ||
    authLoading
  ) {
    return (
      <div
        className="space-y-5 px-1 pt-1"
        aria-busy="true"
        aria-label="Aylık çalışma programı yükleniyor"
      >
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 shrink-0 rounded-full border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)]" />

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="h-6 w-56 max-w-[72%] rounded-lg bg-slate-200 dark:bg-white/[0.09]" />
            <div className="mt-2 h-4 w-72 max-w-[88%] rounded-md bg-slate-100 dark:bg-white/[0.05]" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {Array.from({
            length: 4,
          }).map(
            (
              _,
              index
            ) => (
              <div
                key={
                  index
                }
                className="min-h-[74px] rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]"
              >
                <div className="h-3 w-24 max-w-[70%] rounded bg-slate-100 dark:bg-white/[0.05]" />

                <div className="mt-3 h-5 w-16 rounded-md bg-slate-200 dark:bg-white/[0.09]" />
              </div>
            )
          )}
        </div>

        <div className="pt-1">
          <div className="h-6 w-20 rounded-full bg-slate-200 dark:bg-white/[0.09]" />

          <div className="mt-3 h-4 w-64 max-w-[85%] rounded-md bg-slate-100 dark:bg-white/[0.05]" />

          <div className="mt-3 h-1 w-full rounded-full bg-slate-100 dark:bg-white/[0.05]" />

          <div className="mt-4 flex gap-3 overflow-hidden">
            {Array.from({
              length: 3,
            }).map(
              (
                _,
                index
              ) => (
                <div
                  key={
                    index
                  }
                  className="h-[164px] w-[160px] min-w-[160px] rounded-2xl border border-slate-100 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)]"
                />
              )
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // SINAV TERCİHİ YOK
  // =========================================================

  if (examUnavailable) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] p-8 text-center shadow-sm">
          <Target
            className="mx-auto mb-4 h-6 w-6 text-slate-400 dark:text-slate-400"
            strokeWidth={
              1.5
            }
          />

          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Sınav Tercihi
            Bulunamadı
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Aylık programın
            oluşturulabilmesi
            için geçerli bir
            DKAB, DHBT veya
            MBSTS sınav tercihi
            gerekiyor.
          </p>

          <Link
            href="/panel/calisma"
            className="mt-6 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-[var(--ts-surface-soft)]"
          >
            Çalışmaya Dön
          </Link>
        </div>
      </div>
    );
  }

  // =========================================================
  // PROGRAM YOK
  // =========================================================

  if (
    !monthlyPlan ||
    monthlyPlan.weeks.length ===
      0
  ) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] p-8 text-center shadow-sm">
          <Calendar
            className="mx-auto mb-4 h-6 w-6 text-slate-400 dark:text-slate-400"
            strokeWidth={
              1.5
            }
          />

          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Henüz Program
            Oluşturulmadı
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            AI Koç&apos;un
            senin eksiklerine
            özel bir aylık
            program
            hazırlayabilmesi
            için birkaç deneme
            veya test
            tamamlaman
            gerekiyor.
          </p>

          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/panel/calisma"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-[var(--ts-surface-soft)]"
            >
              Geri Dön
            </Link>

            <Link
              href="/panel/kesfet"
              className="inline-flex items-center justify-center rounded-xl bg-slate-900 dark:bg-[#195B86] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800 dark:hover:bg-[#176C9F]"
            >
              Denemelere Git
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleBack = () => {
    router.push(
      "/panel/calisma"
    );
  };

  const displaySubject = (
    value: unknown
  ) =>
    canonicalSubjectDisplayName(
      value
    );

  // =========================================================
  // KPI
  // =========================================================

  const totalHours =
    monthlyPlan.weeks.reduce(
      (
        accumulator,
        week
      ) =>
        accumulator +
        week.totalStudyHours,
      0
    );

  const totalDeneme =
    monthlyPlan.monthlyGoals
      .denemeCount;

  return (
    <div className="space-y-6 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:pb-16">
      {/* ===================================================== */}
      {/* KOMPAKT BAŞLIK */}
      {/* ===================================================== */}

      <section className="pt-1">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={
              handleBack
            }
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] text-slate-500 dark:text-slate-400 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-[var(--ts-surface-soft)] hover:text-slate-900 dark:hover:text-white"
            aria-label="Çalışma sayfasına geri dön"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-bold tracking-tight text-[var(--ts-text)] sm:text-2xl">
                Aylık Çalışma
                Programı
              </h1>
            </div>

            <p className="mt-1.5 max-w-2xl text-[13px] leading-5 text-slate-500 dark:text-slate-400">
              Hedefine ve
              çalışma tempona
              göre hazırlanan
              aylık plan.
            </p>
          </div>
        </div>
      </section>

      {/* ===================================================== */}
      {/* KOMPAKT KPI */}
      {/* ===================================================== */}

      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="min-h-[74px] rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="flex h-full items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-400 dark:text-slate-400">
                Toplam Çalışma
              </p>

              <p className="mt-1 text-[17px] font-bold leading-none text-slate-900 dark:text-white">
                {totalHours.toFixed(
                  0
                )}

                <span className="ml-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Saat
                </span>
              </p>
            </div>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F1FF] text-[#1765C1] dark:bg-[#19395B] dark:text-[#8CC5FF]">
              <Clock3
                className="h-[18px] w-[18px]"
                strokeWidth={
                  1.8
                }
              />
            </div>
          </div>
        </div>

        <div className="min-h-[74px] rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="flex h-full items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-400 dark:text-slate-400">
                Branş Görevleri
              </p>

              <p className="mt-1 text-[17px] font-bold leading-none text-slate-900 dark:text-white">
                {
                  monthlyPlan
                    .monthlyGoals
                    .branchStudies
                }

                <span className="ml-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Görev
                </span>
              </p>
            </div>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E4F6F3] text-[#087E80] dark:bg-[#123A43] dark:text-[#64D4D0]">
              <BookOpen
                className="h-[18px] w-[18px]"
                strokeWidth={
                  1.8
                }
              />
            </div>
          </div>
        </div>

        <div className="min-h-[74px] rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="flex h-full items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-400 dark:text-slate-400">
                Hedef Deneme
              </p>

              <p className="mt-1 text-[17px] font-bold leading-none text-slate-900 dark:text-white">
                {
                  totalDeneme
                }

                <span className="ml-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Adet
                </span>
              </p>
            </div>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F1FF] text-[#1765C1] dark:bg-[#19395B] dark:text-[#8CC5FF]">
              <Target
                className="h-[18px] w-[18px]"
                strokeWidth={
                  1.8
                }
              />
            </div>
          </div>
        </div>

        <div className="min-h-[74px] rounded-2xl border border-emerald-100 bg-white dark:border-[#246354] dark:bg-[var(--ts-surface)] px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="flex h-full items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-emerald-600 dark:text-[#7AD8B8]">
                Hedef Net Artışı
              </p>

              <p className="mt-1 text-[17px] font-bold leading-none text-emerald-700 dark:text-[#7AD8B8]">
                {monthlyPlan.monthlyGoals.targetNetIncrease > 0 ? (
                  <>
                    +{monthlyPlan.monthlyGoals.targetNetIncrease}
                    <span className="ml-1 text-xs font-semibold text-emerald-600 dark:text-[#7AD8B8]">
                      Net
                    </span>
                  </>
                ) : (
                  <span className="text-sm">Deneme sonrası</span>
                )}
              </p>
            </div>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-[#153A36] text-emerald-600 dark:text-[#7AD8B8]">
              <TrendingUp
                className="h-[18px] w-[18px]"
                strokeWidth={
                  1.8
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================== */}
      {/* HAFTALAR */}
      {/* ===================================================== */}

      <section className="space-y-7">
        {monthlyPlan.weeks.map(
          (
            week,
            weekIdx
          ) => {
            const progress =
              weekProgresses[
                weekIdx
              ] || {
                progress: 0,
                completedDays:
                  0,
                totalDays: 6,
              };

            const weekDays =
              Object.entries(
                week.days
              );

            const displayFocus =
              week.focusBranches
                .length > 0
                ? week.focusBranches
                    .map(
                      displaySubject
                    )
                    .join(", ")
                : "Genel tekrar";

            return (
              <article
                key={`${week.startDate}-${weekIdx}`}
                className="border-t border-slate-200 dark:border-white/[0.08] pt-5 first:border-t-0 first:pt-0"
              >
                <div className="px-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-slate-900 dark:bg-[#19395B] px-2.5 py-1 text-[12px] font-bold text-white">
                      {weekIdx +
                        1}
                      . Hafta
                    </span>

                    <span className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">
                      {
                        progress.completedDays
                      }
                      /
                      {
                        progress.totalDays
                      }{" "}
                      gün tamamlandı
                    </span>
                  </div>

                  <div className="mt-3 flex items-start gap-2">
                    <Layers
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#64D4D0]"
                      strokeWidth={
                        1.8
                      }
                    />

                    <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        Odak:
                      </span>{" "}
                      {
                        displayFocus
                      }
                    </p>
                  </div>

                  <div
                    className="mt-3 h-[4px] overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.05]"
                    role="progressbar"
                    aria-label={`${weekIdx + 1}. hafta ilerlemesi`}
                    aria-valuemin={
                      0
                    }
                    aria-valuemax={
                      100
                    }
                    aria-valuenow={Math.max(
                      0,
                      Math.min(
                        100,
                        progress.progress
                      )
                    )}
                  >
                    <div
                      className="h-full rounded-full bg-emerald-50 dark:bg-[#153A36]0 transition-[width] duration-300"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(
                            100,
                            progress.progress
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div
                  className="-mx-1 mt-4 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                  style={{
                    WebkitOverflowScrolling:
                      "touch",
                  }}
                  aria-label={`${weekIdx + 1}. hafta günleri`}
                >
                  <div className="flex w-max gap-3 pr-4">
                    {weekDays.map(
                      ([
                        dayName,
                        day,
                      ]) => {
                        const isRestDay =
                          day.isRestDay;

                        const tasks =
                          Array.isArray(
                            day.tasks
                          )
                            ? day.tasks
                            : [];

                        const allTasksCompleted =
                          !isRestDay &&
                          tasks.length >
                            0 &&
                          tasks.every(
                            (
                              task
                            ) =>
                              task.isCompleted
                          );

                        const isToday =
                          day.date ===
                          todayKey;

                        const uniqueSubjects =
                          tasks
                            .map(
                              (
                                task
                              ) =>
                                task.subject
                            )
                            .filter(
                              (
                                subject,
                                index,
                                array
                              ): subject is string =>
                                typeof subject ===
                                  "string" &&
                                subject
                                  .trim()
                                  .length >
                                  0 &&
                                array.indexOf(
                                  subject
                                ) ===
                                  index
                            );

                        const visibleSubjects =
                          uniqueSubjects.slice(
                            0,
                            2
                          );

                        const remainingSubjectCount =
                          Math.max(
                            0,
                            uniqueSubjects.length -
                              visibleSubjects.length
                          );

                        return (
                          <div
                            key={
                              dayName
                            }
                            className={[
                              "relative flex min-h-[164px] w-[160px] min-w-[160px] flex-col rounded-2xl border p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]",
                              isToday &&
                              !isRestDay
                                ? "border-blue-200 bg-white ring-1 ring-blue-100 dark:border-[#397FA8] dark:bg-[#19395B] dark:ring-[#397FA8]/50"
                                : isRestDay
                                  ? "border-slate-200 bg-slate-50/80 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)]"
                                  : "border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)]",
                            ].join(
                              " "
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p
                                  className={[
                                    "text-[13px] font-bold leading-5",
                                    isToday &&
                                    !isRestDay
                                      ? "text-[var(--ts-brand,#063A70)] dark:text-[#8CC5FF]"
                                      : "text-slate-800 dark:text-slate-100",
                                  ].join(
                                    " "
                                  )}
                                >
                                  {
                                    dayName
                                  }
                                </p>

                                {isToday &&
                                !isRestDay ? (
                                  <span className="mt-1 inline-flex items-center rounded-full bg-blue-50 dark:bg-[#25577F] px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-[#8CC5FF]">
                                    Bugün
                                  </span>
                                ) : null}
                              </div>

                              {isRestDay ? (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                  <Coffee className="h-3 w-3" />
                                  Mola
                                </span>
                              ) : (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                  <Clock3 className="h-3 w-3" />
                                  {Math.round(
                                    day.totalMinutes
                                  )}{" "}
                                  dk
                                </span>
                              )}
                            </div>

                            {isRestDay ? (
                              <div className="flex flex-1 flex-col justify-center">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white dark:bg-[var(--ts-surface-soft)] text-slate-400 dark:text-slate-400 ring-1 ring-slate-200 dark:ring-white/[0.08]">
                                  <Coffee className="h-4 w-4" />
                                </div>

                                <p className="mt-3 text-[13px] font-bold text-slate-700 dark:text-slate-200">
                                  Dinlenme
                                  günü
                                </p>

                                <p className="mt-1 text-[11px] leading-4 text-slate-400 dark:text-slate-400">
                                  Zihnini
                                  dinlendir ve
                                  yeni güne
                                  hazırlan.
                                </p>
                              </div>
                            ) : (
                              <>
                                <div className="mt-4 flex-1 space-y-2.5">
                                  {visibleSubjects.length >
                                  0 ? (
                                    visibleSubjects.map(
                                      (
                                        subject
                                      ) => (
                                        <div
                                          key={
                                            subject
                                          }
                                          className="flex items-start gap-2"
                                        >
                                          <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-blue-50 dark:bg-[#19395B]0" />

                                          <p className="text-[12px] font-semibold leading-4 text-slate-700 dark:text-slate-200">
                                            {displaySubject(
                                              subject
                                            )}
                                          </p>
                                        </div>
                                      )
                                    )
                                  ) : (
                                    <p className="text-[12px] font-semibold leading-4 text-slate-600 dark:text-slate-300">
                                      Genel
                                      tekrar
                                    </p>
                                  )}

                                  {remainingSubjectCount >
                                  0 ? (
                                    <p className="pl-3.5 text-[10px] font-medium text-slate-400 dark:text-slate-400">
                                      +
                                      {
                                        remainingSubjectCount
                                      }{" "}
                                      branş
                                      daha
                                    </p>
                                  ) : null}
                                </div>

                                <div className="mt-3 flex items-center justify-between border-t border-slate-100 dark:border-white/[0.08] pt-3">
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    {allTasksCompleted ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                    ) : null}

                                    <span
                                      className={[
                                        "text-[11px] font-semibold",
                                        allTasksCompleted
                                          ? "text-emerald-600 dark:text-[#7AD8B8]"
                                          : "text-slate-400 dark:text-slate-400",
                                      ].join(
                                        " "
                                      )}
                                    >
                                      {
                                        tasks.length
                                      }{" "}
                                      görev
                                    </span>
                                  </div>

                                </div>
                              </>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>
              </article>
            );
          }
        )}
      </section>
    </div>
  );
}
