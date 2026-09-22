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
};

type PerformanceRow = {
  question_id: string | null;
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
  ] = useState(false);

  const [
    todayKey,
    setTodayKey,
  ] = useState(() =>
    getIstanbulDateKey()
  );

  const loadData =
    useCallback(async () => {
      try {
        setLoading(true);

        if (!userId) {
          setMonthlyPlan(null);
          setExamUnavailable(false);
          return;
        }

        const profileWithExam =
          authProfile as
            | AuthProfileWithExam
            | null
            | undefined;

        const activeExam =
          normalizeExamType(
            profileWithExam?.exam_type
          );

        if (!activeExam) {
          setMonthlyPlan(null);
          setExamUnavailable(true);
          return;
        }

        setExamUnavailable(false);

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
              "question_id, is_correct, created_at, questions(subject)"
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

        for (
          const row of
          performanceRows
        ) {
          const subject =
            readRelatedSubject(
              row.questions
            );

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
          const subject =
            readRelatedSubject(
              row.questions
            );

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
              ?.dailyStudyHours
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
              branchBreakdown:
                {},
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
      void loadData();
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
          <div className="h-9 w-9 shrink-0 rounded-full border border-slate-200 bg-white" />

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="h-6 w-56 max-w-[72%] rounded-lg bg-slate-200" />
            <div className="mt-2 h-4 w-72 max-w-[88%] rounded-md bg-slate-100" />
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
                className="min-h-[74px] rounded-2xl border border-slate-100/90 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]"
              >
                <div className="h-3 w-24 max-w-[70%] rounded bg-slate-100" />

                <div className="mt-3 h-5 w-16 rounded-md bg-slate-200" />
              </div>
            )
          )}
        </div>

        <div className="pt-1">
          <div className="h-6 w-20 rounded-full bg-slate-200" />

          <div className="mt-3 h-4 w-64 max-w-[85%] rounded-md bg-slate-100" />

          <div className="mt-3 h-1 w-full rounded-full bg-slate-100" />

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
                  className="h-[164px] w-[160px] min-w-[160px] rounded-2xl border border-slate-100 bg-white"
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
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Target
            className="mx-auto mb-4 h-6 w-6 text-slate-400"
            strokeWidth={
              1.5
            }
          />

          <h2 className="text-xl font-bold text-slate-900">
            Sınav Tercihi
            Bulunamadı
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            Aylık programın
            oluşturulabilmesi
            için geçerli bir
            DKAB, DHBT veya
            MBSTS sınav tercihi
            gerekiyor.
          </p>

          <Link
            href="/panel/calisma"
            className="mt-6 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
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
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Calendar
            className="mx-auto mb-4 h-6 w-6 text-slate-400"
            strokeWidth={
              1.5
            }
          />

          <h2 className="text-xl font-bold text-slate-900">
            Henüz Program
            Oluşturulmadı
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-500">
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
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              Geri Dön
            </Link>

            <Link
              href="/panel/denemeler"
              className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800"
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
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            aria-label="Çalışma sayfasına geri dön"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-bold tracking-tight text-[var(--ts-brand,#063A70)] sm:text-2xl">
                Aylık Çalışma
                Programı
              </h1>
            </div>

            <p className="mt-1.5 max-w-2xl text-[13px] leading-5 text-slate-500">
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
        <div className="min-h-[74px] rounded-2xl border border-slate-100/90 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="flex h-full items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-400">
                Toplam Çalışma
              </p>

              <p className="mt-1 text-[17px] font-bold leading-none text-slate-900">
                {totalHours.toFixed(
                  0
                )}

                <span className="ml-1 text-xs font-semibold text-slate-500">
                  Saat
                </span>
              </p>
            </div>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
              <Clock3
                className="h-[18px] w-[18px]"
                strokeWidth={
                  1.8
                }
              />
            </div>
          </div>
        </div>

        <div className="min-h-[74px] rounded-2xl border border-slate-100/90 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="flex h-full items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-400">
                Branş Görevleri
              </p>

              <p className="mt-1 text-[17px] font-bold leading-none text-slate-900">
                {
                  monthlyPlan
                    .monthlyGoals
                    .branchStudies
                }

                <span className="ml-1 text-xs font-semibold text-slate-500">
                  Görev
                </span>
              </p>
            </div>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
              <BookOpen
                className="h-[18px] w-[18px]"
                strokeWidth={
                  1.8
                }
              />
            </div>
          </div>
        </div>

        <div className="min-h-[74px] rounded-2xl border border-slate-100/90 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="flex h-full items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-400">
                Hedef Deneme
              </p>

              <p className="mt-1 text-[17px] font-bold leading-none text-slate-900">
                {
                  totalDeneme
                }

                <span className="ml-1 text-xs font-semibold text-slate-500">
                  Adet
                </span>
              </p>
            </div>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
              <Target
                className="h-[18px] w-[18px]"
                strokeWidth={
                  1.8
                }
              />
            </div>
          </div>
        </div>

        <div className="min-h-[74px] rounded-2xl border border-emerald-100 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="flex h-full items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-emerald-600">
                Hedef Net Artışı
              </p>

              <p className="mt-1 text-[17px] font-bold leading-none text-emerald-700">
                +
                {
                  monthlyPlan
                    .monthlyGoals
                    .targetNetIncrease
                }

                <span className="ml-1 text-xs font-semibold text-emerald-600">
                  Net
                </span>
              </p>
            </div>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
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
                totalDays: 7,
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
                className="border-t border-slate-200 pt-5 first:border-t-0 first:pt-0"
              >
                <div className="px-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-slate-900 px-2.5 py-1 text-[12px] font-bold text-white">
                      {weekIdx +
                        1}
                      . Hafta
                    </span>

                    <span className="text-[12px] font-semibold text-slate-500">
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
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]"
                      strokeWidth={
                        1.8
                      }
                    />

                    <p className="text-[13px] leading-5 text-slate-600">
                      <span className="font-semibold text-slate-800">
                        Odak:
                      </span>{" "}
                      {
                        displayFocus
                      }
                    </p>
                  </div>

                  <div
                    className="mt-3 h-[4px] overflow-hidden rounded-full bg-slate-100"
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
                      className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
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
                              "relative flex min-h-[164px] w-[160px] min-w-[160px] flex-col rounded-2xl border bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]",
                              isToday &&
                              !isRestDay
                                ? "border-blue-200 ring-1 ring-blue-100"
                                : isRestDay
                                  ? "border-slate-200 bg-slate-50/80"
                                  : "border-slate-100/90",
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
                                      ? "text-[var(--ts-brand,#063A70)]"
                                      : "text-slate-800",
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
                                  <span className="mt-1 inline-flex items-center rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                                    Bugün
                                  </span>
                                ) : null}
                              </div>

                              {isRestDay ? (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-slate-500">
                                  <Coffee className="h-3 w-3" />
                                  Mola
                                </span>
                              ) : (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-slate-500">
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
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-400 ring-1 ring-slate-200">
                                  <Coffee className="h-4 w-4" />
                                </div>

                                <p className="mt-3 text-[13px] font-bold text-slate-700">
                                  Dinlenme
                                  günü
                                </p>

                                <p className="mt-1 text-[11px] leading-4 text-slate-400">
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
                                          <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />

                                          <p className="text-[12px] font-semibold leading-4 text-slate-700">
                                            {displaySubject(
                                              subject
                                            )}
                                          </p>
                                        </div>
                                      )
                                    )
                                  ) : (
                                    <p className="text-[12px] font-semibold leading-4 text-slate-600">
                                      Genel
                                      tekrar
                                    </p>
                                  )}

                                  {remainingSubjectCount >
                                  0 ? (
                                    <p className="pl-3.5 text-[10px] font-medium text-slate-400">
                                      +
                                      {
                                        remainingSubjectCount
                                      }{" "}
                                      branş
                                      daha
                                    </p>
                                  ) : null}
                                </div>

                                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    {allTasksCompleted ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                    ) : null}

                                    <span
                                      className={[
                                        "text-[11px] font-semibold",
                                        allTasksCompleted
                                          ? "text-emerald-600"
                                          : "text-slate-400",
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