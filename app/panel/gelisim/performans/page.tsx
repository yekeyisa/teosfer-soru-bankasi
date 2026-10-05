"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { withQuestionSubjects } from "@/lib/question-subjects";
import {
  canonicalSubjectDisplayName,
  examBranchDisplayName,
  examBranches,
  normalizeExam,
  type ExamType,
} from "@/lib/exams";

type ExamHistoryRow = {
  id: string;
  net_score: number | string | null;
  correct_count: number | null;
  wrong_count: number | null;
  empty_count: number | null;
  completed_at: string | null;
  session_type: string;
};

type BranchStat = {
  correct: number;
  wrong: number;
  total: number;
  successRate: number;
};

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



function toNumber(value: number | string | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatNet(value: number) {
  return value.toFixed(2);
}

function getPerformanceTone(successRate: number) {
  if (successRate >= 70) {
    return {
      value: "text-emerald-700 dark:text-emerald-400",
      bar: "bg-emerald-500",
    };
  }

  if (successRate >= 40) {
    return {
      value: "text-[var(--ts-brand)]",
      bar: "bg-sky-500",
    };
  }

  return {
    value: "text-amber-800 dark:text-amber-400",
    bar: "bg-amber-500/80",
  };
}

function PageSkeleton() {
  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 pb-24 pt-4 sm:px-6">
      <div className="mx-auto w-full max-w-5xl">
        <header className="flex items-start gap-3">
          <div className="h-9 w-9 shrink-0 rounded-full border border-slate-200/70 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]" />

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="h-6 w-32 rounded-md bg-slate-200/65 dark:bg-white/[0.06]" />
            <div className="mt-2 h-3 w-64 max-w-full rounded bg-slate-200/45 dark:bg-white/[0.04]" />
          </div>
        </header>

        <div className="mt-5 grid grid-cols-3 gap-2">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="min-h-[66px] rounded-2xl border border-slate-100/90 bg-white p-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
            >
              <div className="h-3 w-14 rounded bg-slate-200/55 dark:bg-white/[0.05]" />
              <div className="mt-3 h-5 w-12 rounded bg-slate-200/70 dark:bg-white/[0.07]" />
            </div>
          ))}
        </div>

        <div className="mt-5">
          <div className="h-5 w-36 rounded bg-slate-200/60 dark:bg-white/[0.05]" />

          <div className="mt-2.5 space-y-2.5">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="min-h-[76px] rounded-2xl border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="h-4 w-28 rounded bg-slate-200/65 dark:bg-white/[0.06]" />
                  <div className="h-4 w-10 rounded bg-slate-200/65 dark:bg-white/[0.06]" />
                </div>

                <div className="mt-2 h-3 w-44 rounded bg-slate-200/45 dark:bg-white/[0.04]" />

                <div className="mt-3 h-[3px] rounded-full bg-slate-100 dark:bg-white/[0.06]" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

export default function PerformansPage() {
  const router = useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const activeExamType: ExamType =
    normalizeExam(profile?.exam_type) ?? "DHBT";

  const userId = user?.id ?? null;

  const activeBranches = useMemo(
    () =>
      examBranches(activeExamType).map(
        (branch) => branch.name
      ),
    [activeExamType]
  );

  const [loading, setLoading] = useState(true);
  const [examHistory, setExamHistory] = useState<ExamHistoryRow[]>([]);
  const [branchStats, setBranchStats] = useState<
    Record<string, BranchStat>
  >({});
  const [showEmptyBranches, setShowEmptyBranches] = useState(false);

  const [performanceUserId, setPerformanceUserId] = useState(userId);
  if (performanceUserId !== userId) {
    setPerformanceUserId(userId);
    setLoading(Boolean(userId));
  }

  const loadData = useCallback(async () => {
    if (!userId) {
      return;
    }

    try {

      /*
       * 1. Net performansı:
       * Yalnız Genel Deneme + Branş Denemesi.
       * Branş Testi net trendine dahil edilmez.
       */
      const {
        data: sessions,
        error: sessionsError,
      } = await supabase
        .from("test_sessions")
        .select(`
          id,
          net_score,
          correct_count,
          wrong_count,
          empty_count,
          completed_at,
          session_type
        `)
        .eq("user_id", userId)
        .eq("exam_type", activeExamType)
        .eq("status", "completed")
        .in("session_type", ["exam", "branch_exam"])
        .order("completed_at", {
          ascending: false,
        });

      if (sessionsError) {
        throw sessionsError;
      }

      /*
       * 2. Branş performansı:
       * user_performance bütün gelişim kaynaklarını birleştirir.
       */
      const {
        data: rawSubjectRows,
        error: performanceError,
      } = await supabase
        .from("user_performance")
        .select(`
          is_correct,
          question_id
        `)
        .eq("user_id", userId)
        .eq("exam_type", activeExamType);

      if (performanceError) {
        throw performanceError;
      }

      const performanceRows = await withQuestionSubjects(rawSubjectRows ?? []);

      setExamHistory(
        (sessions ?? []) as ExamHistoryRow[]
      );

      const stats: Record<
        string,
        {
          correct: number;
          wrong: number;
          total: number;
        }
      > = {};

      // Yalnız seçili sınavın branşları veri olmasa da tanımlı tutulur.
      activeBranches.forEach((branch) => {
        stats[branch] = {
          correct: 0,
          wrong: 0,
          total: 0,
        };
      });

      for (const row of (performanceRows ?? []) as PerformanceRow[]) {
        const question = Array.isArray(row.questions)
          ? row.questions[0]
          : row.questions;

        const rawSubject =
          question?.subject?.trim();

        if (!rawSubject) {
          continue;
        }

        const subject =
          examBranchDisplayName(
            activeExamType,
            rawSubject
          );

        if (!stats[subject]) {
          stats[subject] = {
            correct: 0,
            wrong: 0,
            total: 0,
          };
        }

        stats[subject].total += 1;

        if (row.is_correct === true) {
          stats[subject].correct += 1;
        } else {
          stats[subject].wrong += 1;
        }
      }

      const statsWithRate: Record<
        string,
        BranchStat
      > = {};

      Object.entries(stats).forEach(
        ([name, stat]) => {
          statsWithRate[name] = {
            ...stat,
            successRate:
              stat.total > 0
                ? Math.round(
                    (stat.correct /
                      stat.total) *
                      100
                  )
                : 0,
          };
        }
      );

      setBranchStats(statsWithRate);
      setShowEmptyBranches(false);
    } catch (error) {
      console.error(
        "Performans verileri yüklenemedi:",
        error
      );

      setExamHistory([]);
      setBranchStats({});
      setShowEmptyBranches(false);
    } finally {
      setLoading(false);
    }
  }, [
    userId,
    activeExamType,
    activeBranches,
  ]);

  useEffect(() => {
    if (!authLoading && !userId) {
      router.push("/sign-in");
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

  const metrics = useMemo(() => {
    const totalExams =
      examHistory.length;

    const lastNet =
      totalExams > 0
        ? toNumber(
            examHistory[0]?.net_score
          )
        : null;

    const previousNet =
      totalExams > 1
        ? toNumber(
            examHistory[1]?.net_score
          )
        : null;

    const averageNet =
      totalExams > 0
        ? examHistory.reduce(
            (sum, session) =>
              sum +
              toNumber(
                session.net_score
              ),
            0
          ) / totalExams
        : null;

    const netChange =
      lastNet !== null &&
      previousNet !== null
        ? lastNet - previousNet
        : null;

    return {
      totalExams,
      lastNet,
      averageNet,
      netChange,
    };
  }, [examHistory]);

  const {
    dataBranches,
    emptyBranches,
  } = useMemo(() => {
    const entries =
      Object.entries(branchStats);

    const withData = entries
      .filter(
        ([, stat]) =>
          stat.total > 0
      )
      .sort(
        (a, b) =>
          a[1].successRate -
            b[1].successRate ||
          b[1].total -
            a[1].total ||
          a[0].localeCompare(
            b[0],
            "tr"
          )
      );

    const withoutData = entries
      .filter(
        ([, stat]) =>
          stat.total === 0
      )
      .sort((a, b) => {
        const aIndex =
          activeBranches.indexOf(
            a[0]
          );
        const bIndex =
          activeBranches.indexOf(
            b[0]
          );

        const safeA =
          aIndex === -1
            ? Number.MAX_SAFE_INTEGER
            : aIndex;
        const safeB =
          bIndex === -1
            ? Number.MAX_SAFE_INTEGER
            : bIndex;

        return (
          safeA -
            safeB ||
          a[0].localeCompare(
            b[0],
            "tr"
          )
        );
      });

    return {
      dataBranches: withData,
      emptyBranches: withoutData,
    };
  }, [
    branchStats,
    activeBranches,
  ]);

  const handleBack = () => {
    if (
      typeof window !==
        "undefined" &&
      window.history.length > 1
    ) {
      router.back();
      return;
    }

    router.push("/panel/gelisim");
  };

  if (
    loading ||
    authLoading
  ) {
    return <PageSkeleton />;
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[var(--ts-bg)]">
        <div className="text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Lütfen giriş yapın.
          </p>

          <Link
            href="/sign-in"
            className="mt-4 inline-flex h-11 items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
          >
            Giriş Yap
          </Link>
        </div>
      </div>
    );
  }

  const netChangeLabel =
    metrics.netChange === null
      ? "—"
      : metrics.netChange > 0
        ? `↑ +${formatNet(
            metrics.netChange
          )}`
        : metrics.netChange < 0
          ? `↓ ${formatNet(
              metrics.netChange
            )}`
          : "— Değişmedi";

  const netChangeClass =
    metrics.netChange === null
      ? "border-slate-200/70 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-400"
      : metrics.netChange > 0
        ? "border-emerald-200/60 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
        : metrics.netChange < 0
          ? "border-amber-200/60 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300"
          : "border-slate-200/70 bg-slate-50 text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300";

  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 pb-24 pt-4 sm:px-6">
      <div className="mx-auto w-full max-w-5xl">
        <header className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Geri"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.9}
            />
          </button>

          <div className="min-w-0 pt-0.5">
            <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              Net Gelişimi
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              Deneme netlerindeki değişimi ve branş performansını takip et.
            </p>
          </div>
        </header>

        <section
          className="mt-5 grid grid-cols-3 gap-2"
          aria-label="Net özeti"
        >
          <div className="min-h-[66px] rounded-2xl border border-slate-100/90 bg-white p-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            <div className="text-[10px] font-medium leading-4 text-slate-400 dark:text-slate-500">
              Son Net
            </div>

            <div className="mt-1.5 text-[19px] font-extrabold leading-none tracking-[-0.03em] text-[var(--ts-brand)]">
              {metrics.lastNet === null
                ? "—"
                : formatNet(
                    metrics.lastNet
                  )}
            </div>
          </div>

          <div className="min-h-[66px] rounded-2xl border border-slate-100/90 bg-white p-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            <div className="text-[10px] font-medium leading-4 text-slate-400 dark:text-slate-500">
              Ortalama Net
            </div>

            <div className="mt-1.5 text-[19px] font-extrabold leading-none tracking-[-0.03em] text-[var(--ts-brand)]">
              {metrics.averageNet ===
              null
                ? "—"
                : formatNet(
                    metrics.averageNet
                  )}
            </div>
          </div>

          <div className="min-h-[66px] rounded-2xl border border-slate-100/90 bg-white p-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            <div className="text-[10px] font-medium leading-4 text-slate-400 dark:text-slate-500">
              Net Değişimi
            </div>

            <div className="mt-1.5">
              <span
                className={[
                  "inline-flex min-h-6 items-center rounded-lg border px-1.5 text-[10px] font-bold leading-none",
                  netChangeClass,
                ].join(" ")}
              >
                {netChangeLabel}
              </span>
            </div>
          </div>
        </section>

        <section className="mt-5">
          <div className="px-0.5">
            <h2 className="text-[16px] font-bold leading-tight text-[var(--ts-text)]">
              Branş Performansı
            </h2>
          </div>

          {dataBranches.length >
          0 ? (
            <div className="mt-2.5 space-y-2.5">
              {dataBranches.map(
                ([branch, stat]) => {
                  const tone =
                    getPerformanceTone(
                      stat.successRate
                    );

                  return (
                    <article
                      key={branch}
                      className="min-h-[76px] rounded-2xl border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="min-w-0 flex-1 truncate text-[14px] font-bold leading-tight text-[var(--ts-brand)]">
                          {canonicalSubjectDisplayName(
                            branch
                          )}
                        </h3>

                        <span
                          className={[
                            "shrink-0 text-[15px] font-bold leading-none",
                            tone.value,
                          ].join(
                            " "
                          )}
                        >
                          %
                          {
                            stat.successRate
                          }
                        </span>
                      </div>

                      <p className="mt-1.5 text-[11px] font-medium leading-4 text-slate-500 dark:text-slate-400">
                        {stat.total} soru
                        <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        {stat.correct} doğru
                        <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        {stat.wrong} yanlış
                      </p>

                      <div
                        className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]"
                        role="progressbar"
                        aria-label={`${canonicalSubjectDisplayName(
                          branch
                        )} başarı oranı`}
                        aria-valuemin={
                          0
                        }
                        aria-valuemax={
                          100
                        }
                        aria-valuenow={
                          stat.successRate
                        }
                      >
                        <div
                          className={[
                            "h-full rounded-full",
                            tone.bar,
                          ].join(
                            " "
                          )}
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(
                                0,
                                stat.successRate
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </article>
                  );
                }
              )}
            </div>
          ) : (
            <div className="mt-2.5 rounded-2xl border border-slate-100/90 bg-white px-4 py-4 text-[13px] font-medium leading-5 text-slate-500 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:text-slate-400">
              {metrics.totalExams ===
              0
                ? "Henüz tamamlanmış deneme verisi bulunmuyor."
                : "Henüz branş performansı verisi oluşmadı."}
            </div>
          )}

          {dataBranches.length >
            0 &&
          emptyBranches.length >
            0 ? (
            <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-100/90 bg-white shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
              <button
                type="button"
                onClick={() =>
                  setShowEmptyBranches(
                    (current) =>
                      !current
                  )
                }
                aria-expanded={
                  showEmptyBranches
                }
                className="flex min-h-[46px] w-full items-center justify-between gap-3 px-4 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.025]"
              >
                <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
                  Henüz veri oluşmayan
                  branşlar
                  <span className="ml-1.5 text-slate-400">
                    (
                    {
                      emptyBranches.length
                    }
                    )
                  </span>
                </span>

                {showEmptyBranches ? (
                  <ChevronUp
                    size={16}
                    strokeWidth={1.8}
                    className="shrink-0 text-slate-400"
                  />
                ) : (
                  <ChevronDown
                    size={16}
                    strokeWidth={1.8}
                    className="shrink-0 text-slate-400"
                  />
                )}
              </button>

              {showEmptyBranches ? (
                <div className="border-t border-slate-100/90 px-4 py-3 dark:border-white/[0.06]">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    {emptyBranches.map(
                      ([branch]) => (
                        <div
                          key={branch}
                          className="min-w-0 text-[11px] font-medium leading-4 text-slate-500 dark:text-slate-400"
                        >
                          {canonicalSubjectDisplayName(
                            branch
                          )}
                        </div>
                      )
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
