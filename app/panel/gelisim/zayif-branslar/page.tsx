"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Target,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { withQuestionSubjects } from "@/lib/question-subjects";
import { canonicalSubjectDisplayName } from "@/lib/exams";

type ExamType = "DKAB" | "DHBT" | "MBSTS";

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

type WeakBranch = {
  branch: string;
  accuracy: number;
  correctCount: number;
  wrongCount: number;
  total: number;
};

const MIN_SAMPLE_SIZE = 10;



function normalizeExamType(
  value: string | null | undefined
): ExamType {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();

  if (
    normalized === "DKAB" ||
    normalized === "DHBT" ||
    normalized === "MBSTS"
  ) {
    return normalized;
  }

  return "DHBT";
}

function getPerformanceTone(accuracy: number) {
  if (accuracy >= 70) {
    return {
      value: "text-emerald-700 dark:text-emerald-400",
      badge:
        "border-emerald-200/60 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300",
      bar: "bg-emerald-500",
    };
  }

  if (accuracy >= 40) {
    return {
      value: "text-[var(--ts-brand)]",
      badge:
        "border-sky-200/60 bg-sky-50 text-[var(--ts-brand)] dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-300",
      bar: "bg-sky-500",
    };
  }

  return {
    value: "text-amber-800 dark:text-amber-400",
    badge:
      "border-amber-200/60 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300",
    bar: "bg-amber-500/80",
  };
}

function PageSkeleton() {
  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 pb-24 pt-4 sm:px-6">
      <div className="mx-auto w-full max-w-4xl">
        <header className="flex items-start gap-3">
          <div className="h-9 w-9 shrink-0 rounded-full border border-slate-200/70 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]" />

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="h-6 w-32 rounded-md bg-slate-200/65 dark:bg-white/[0.06]" />
            <div className="mt-2 h-3 w-52 max-w-full rounded bg-slate-200/45 dark:bg-white/[0.04]" />
          </div>
        </header>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {[0, 1].map((item) => (
            <div
              key={item}
              className="min-h-[62px] rounded-2xl border border-slate-100/90 bg-white p-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
            >
              <div className="h-4 w-16 rounded bg-slate-200/65 dark:bg-white/[0.06]" />
              <div className="mt-2 h-3 w-24 rounded bg-slate-200/45 dark:bg-white/[0.04]" />
            </div>
          ))}
        </div>

        <div className="mt-6">
          <div className="h-4 w-40 rounded bg-slate-200/60 dark:bg-white/[0.05]" />
          <div className="mt-2 h-3 w-64 max-w-full rounded bg-slate-200/45 dark:bg-white/[0.04]" />

          <div className="mt-3 space-y-2.5">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="min-h-[94px] rounded-2xl border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="h-4 w-28 rounded bg-slate-200/65 dark:bg-white/[0.06]" />
                  <div className="h-5 w-20 rounded-md bg-slate-200/50 dark:bg-white/[0.04]" />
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

export default function ZayifBranslarPage() {
  const router = useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const activeExamType = normalizeExamType(
    profile?.exam_type
  );

  const userId = user?.id ?? null;

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<PerformanceRow[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function fetchWeakBranches() {
      if (!userId) {
        if (!cancelled) {
          setRows([]);
          setLoading(false);
        }
        return;
      }

      try {
        setLoading(true);

        const { data: rawSubjectRows, error } = await supabase
          .from("user_performance")
          .select(`
            is_correct,
            question_id
          `)
          .eq("user_id", userId)
          .eq("exam_type", activeExamType);

        if (error) {
          throw error;
        }

        const data = await withQuestionSubjects(rawSubjectRows ?? []);

        if (!cancelled) {
          setRows((data ?? []) as PerformanceRow[]);
        }
      } catch (error) {
        console.error("Zayıf branş verileri alınamadı:", error);

        if (!cancelled) {
          setRows([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!authLoading) {
      void fetchWeakBranches();
    }

    return () => {
      cancelled = true;
    };
  }, [
    userId,
    activeExamType,
    authLoading,
  ]);

  useEffect(() => {
    if (!authLoading && !userId) {
      router.replace("/sign-in");
    }
  }, [
    authLoading,
    userId,
    router,
  ]);

  const weakBranches = useMemo<WeakBranch[]>(() => {
    const grouped: Record<
      string,
      {
        correct: number;
        wrong: number;
        total: number;
      }
    > = {};

    for (const row of rows) {
      const question = Array.isArray(row.questions)
        ? row.questions[0]
        : row.questions;

      const branch = question?.subject?.trim();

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

      if (row.is_correct) {
        grouped[branch].correct += 1;
      } else {
        grouped[branch].wrong += 1;
      }
    }

    return Object.entries(grouped)
      .map(([branch, stat]) => ({
        branch,
        accuracy:
          stat.total > 0
            ? Math.round(
                (stat.correct / stat.total) * 100
              )
            : 0,
        correctCount: stat.correct,
        wrongCount: stat.wrong,
        total: stat.total,
      }))
      .sort(
        (a, b) =>
          a.accuracy - b.accuracy ||
          b.wrongCount - a.wrongCount ||
          b.total - a.total ||
          a.branch.localeCompare(b.branch, "tr")
      )
      .filter((item) => item.total > 0);
  }, [rows]);

  const priorityBranches = useMemo(
    () =>
      weakBranches.filter(
        (item) => item.total >= MIN_SAMPLE_SIZE
      ),
    [weakBranches]
  );

  const buildingBranches = useMemo(
    () =>
      weakBranches.filter(
        (item) => item.total < MIN_SAMPLE_SIZE
      ),
    [weakBranches]
  );

  const totalQuestionCount = useMemo(
    () =>
      weakBranches.reduce(
        (sum, item) => sum + item.total,
        0
      ),
    [weakBranches]
  );

  const handleBack = () => {
    if (
      typeof window !== "undefined" &&
      window.history.length > 1
    ) {
      router.back();
      return;
    }

    router.push("/panel/gelisim");
  };

  if (loading || authLoading) {
    return <PageSkeleton />;
  }

  if (!user) {
    return null;
  }

  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 pb-24 pt-4 sm:px-6">
      <div className="mx-auto w-full max-w-4xl">
        <header className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Geri"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft size={18} strokeWidth={1.9} />
          </button>

          <div className="min-w-0 pt-0.5">
            <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              Odak Alanları
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              Performansına göre çalışma önceliklerini gör.
            </p>
          </div>
        </header>

        {weakBranches.length === 0 ? (
          <section className="mt-5 rounded-2xl border border-slate-100/90 bg-white px-5 py-9 text-center shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#EBF3FA] text-[var(--ts-brand)] dark:bg-[var(--ts-brand)]/12">
              <Target size={21} strokeWidth={1.8} />
            </div>

            <h2 className="mt-4 text-[16px] font-bold text-[var(--ts-text)]">
              Henüz odak alanı oluşmadı
            </h2>

            <p className="mx-auto mt-2 max-w-md text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              Test ve denemeler çözdükçe performansın analiz edilecek ve
              öncelikli çalışma alanların burada listelenecektir.
            </p>
          </section>
        ) : (
          <>
            <section
              className="mt-5 grid grid-cols-2 gap-2.5"
              aria-label="Odak alanları özeti"
            >
              <div className="min-h-[62px] rounded-2xl border border-slate-100/90 bg-white p-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
                <div className="text-[17px] font-extrabold leading-none text-[var(--ts-brand)]">
                  {weakBranches.length} Branş
                </div>

                <div className="mt-2 text-[11px] font-medium leading-4 text-slate-500 dark:text-slate-400">
                  Veri bulunan
                </div>
              </div>

              <div className="min-h-[62px] rounded-2xl border border-slate-100/90 bg-white p-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
                <div className="text-[17px] font-extrabold leading-none text-[var(--ts-brand)]">
                  {totalQuestionCount} Soru
                </div>

                <div className="mt-2 text-[11px] font-medium leading-4 text-slate-500 dark:text-slate-400">
                  Çözülen soru
                </div>
              </div>
            </section>

            {priorityBranches.length > 0 ? (
              <section className="mt-6">
                <div className="px-0.5">
                  <h2 className="text-[14px] font-bold leading-tight text-[var(--ts-text)]">
                    Çalışma Önceliklerin
                  </h2>

                  <p className="mt-1 text-[12px] leading-4 text-[var(--ts-text-secondary)]">
                    Yeterli veri oluşan ve gelişim bekleyen branşlar.
                  </p>
                </div>

                <div className="mt-2.5 space-y-2.5">
                  {priorityBranches.map((item) => {
                    const tone = getPerformanceTone(
                      item.accuracy
                    );

                    return (
                      <article
                        key={item.branch}
                        className="rounded-2xl border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="min-w-0 flex-1 text-[15px] font-bold leading-tight text-[var(--ts-brand)]">
                            {canonicalSubjectDisplayName(
                              item.branch
                            )}
                          </h3>

                          <span
                            className={[
                              "shrink-0 rounded-md border px-2 py-1 text-[11px] font-bold leading-none",
                              tone.badge,
                            ].join(" ")}
                          >
                            %{item.accuracy} Başarı
                          </span>
                        </div>

                        <p className="mt-1.5 text-[11px] font-medium leading-4 text-slate-500 dark:text-slate-400">
                          {item.total} soru
                          <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          {item.correctCount} doğru
                          <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          {item.wrongCount} yanlış
                        </p>

                        <div
                          className="mt-2.5 h-[3.5px] overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]"
                          role="progressbar"
                          aria-label={`${canonicalSubjectDisplayName(
                            item.branch
                          )} başarı oranı`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={item.accuracy}
                        >
                          <div
                            className={[
                              "h-full rounded-full",
                              tone.bar,
                            ].join(" ")}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(0, item.accuracy)
                              )}%`,
                            }}
                          />
                        </div>

                        <div className="mt-2.5 flex justify-end">
                          <Link
                            href="/panel/brans-testleri"
                            className="inline-flex min-h-8 items-center gap-1 text-[12px] font-bold text-[var(--ts-brand)] transition-colors hover:text-[var(--ts-brand-pressed)]"
                          >
                            Branş Testlerine Git
                            <ArrowRight
                              size={14}
                              strokeWidth={2}
                            />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {buildingBranches.length > 0 ? (
              <section className="mt-6">
                <div className="px-0.5">
                  <h2 className="text-[14px] font-bold leading-tight text-[var(--ts-text)]">
                    Veri Biriken Branşlar
                  </h2>

                  <p className="mt-1 text-[12px] leading-4 text-[var(--ts-text-secondary)]">
                    Güvenilir analiz için branş başına en az {MIN_SAMPLE_SIZE} soru gerekir.
                  </p>
                </div>

                <div className="mt-2.5 space-y-2.5">
                  {buildingBranches.map((item) => {
                    const remaining = Math.max(
                      0,
                      MIN_SAMPLE_SIZE - item.total
                    );

                    const progress = Math.min(
                      100,
                      Math.round(
                        (item.total / MIN_SAMPLE_SIZE) * 100
                      )
                    );

                    return (
                      <article
                        key={item.branch}
                        className="rounded-2xl border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="min-w-0 flex-1 truncate text-[14px] font-bold leading-tight text-[var(--ts-text)]">
                            {canonicalSubjectDisplayName(
                              item.branch
                            )}
                          </h3>

                          <span className="shrink-0 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {item.total} / {MIN_SAMPLE_SIZE} Soru
                          </span>
                        </div>

                        <div
                          className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]"
                          role="progressbar"
                          aria-label={`${canonicalSubjectDisplayName(
                            item.branch
                          )} analiz veri ilerlemesi`}
                          aria-valuemin={0}
                          aria-valuemax={MIN_SAMPLE_SIZE}
                          aria-valuenow={Math.min(
                            item.total,
                            MIN_SAMPLE_SIZE
                          )}
                        >
                          <div
                            className="h-full rounded-full bg-sky-500"
                            style={{
                              width: `${progress}%`,
                            }}
                          />
                        </div>

                        <p className="mt-2 text-[11px] font-medium leading-4 text-slate-400 dark:text-slate-500">
                          {item.wrongCount} yanlış
                          <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          Analiz için {remaining} soru daha çöz
                        </p>
                      </article>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
