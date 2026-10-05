"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BarChart3 } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { withQuestionSubjects } from "@/lib/question-subjects";
import { canonicalSubjectDisplayName } from "@/lib/exams";

type ExamType = "DKAB" | "DHBT" | "MBSTS";

interface TopicStat {
  name: string;
  correct: number;
  wrong: number;
  total: number;
  successRate: number;
}



function normalizeExamType(
  value: string | null | undefined
): ExamType | null {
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

  return null;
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

function AnalysisSkeleton() {
  return (
    <div className="space-y-2.5" aria-hidden="true">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="min-h-[78px] rounded-2xl border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="h-4 w-32 rounded bg-slate-200/70 dark:bg-white/[0.06]" />
            <div className="h-4 w-10 rounded bg-slate-200/70 dark:bg-white/[0.06]" />
          </div>

          <div className="mt-2 h-3 w-44 rounded bg-slate-200/50 dark:bg-white/[0.04]" />

          <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]">
            <div className="h-full w-1/3 rounded-full bg-slate-200/70 dark:bg-white/[0.08]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BranslarAnalizPage() {
  const router = useRouter();
  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [loading, setLoading] = useState(true);
  const [topics, setTopics] = useState<TopicStat[]>([]);

  const activeExamType = useMemo(
    () => normalizeExamType(profile?.exam_type),
    [profile?.exam_type]
  );

  const analysisScope = `${authLoading}:${user?.id ?? ""}:${activeExamType ?? ""}`;
  const [loadedAnalysisScope, setLoadedAnalysisScope] = useState(analysisScope);
  if (loadedAnalysisScope !== analysisScope) {
    setLoadedAnalysisScope(analysisScope);
    setTopics([]);
    setLoading(Boolean(user && activeExamType));
  }

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      return () => {
        cancelled = true;
      };
    }

    if (!user) {
      router.push("/sign-in");

      return () => {
        cancelled = true;
      };
    }

    if (!activeExamType) {
      return () => {
        cancelled = true;
      };
    }

    const userId = user.id;
    const examType = activeExamType;

    async function fetchData() {
      try {

        const { data: rawSubjectRows, error } = await supabase
          .from("user_performance")
          .select(`
            question_id,
            is_correct,
            source_type
          `)
          .eq("user_id", userId)
          .eq("exam_type", examType);

        if (error) {
          throw error;
        }

        const results = await withQuestionSubjects(rawSubjectRows ?? []);

        const topicStats: Record<
          string,
          {
            correct: number;
            wrong: number;
            total: number;
          }
        > = {};

        for (const result of results ?? []) {
          const question = Array.isArray(result.questions)
            ? result.questions[0]
            : result.questions;

          const subject =
            String(question?.subject ?? "").trim() || "Genel";

          if (!topicStats[subject]) {
            topicStats[subject] = {
              correct: 0,
              wrong: 0,
              total: 0,
            };
          }

          topicStats[subject].total += 1;

          if (result.is_correct === true) {
            topicStats[subject].correct += 1;
          } else {
            topicStats[subject].wrong += 1;
          }
        }

        const list: TopicStat[] = Object.entries(topicStats)
          .map(([name, stat]) => ({
            name,
            correct: stat.correct,
            wrong: stat.wrong,
            total: stat.total,
            successRate:
              stat.total > 0
                ? Math.round((stat.correct / stat.total) * 100)
                : 0,
          }))
          .sort(
            (a, b) =>
              a.successRate - b.successRate ||
              b.total - a.total ||
              a.name.localeCompare(b.name, "tr")
          );

        if (!cancelled) {
          setTopics(list);
        }
      } catch (error) {
        console.error("Branş analiz verisi yüklenemedi:", error);

        if (!cancelled) {
          setTopics([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchData();

    return () => {
      cancelled = true;
    };
  }, [
    user,
    authLoading,
    activeExamType,
    router,
  ]);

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
              Branş Analizi
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              Branş bazında soru hacmini ve başarı oranını gör.
            </p>
          </div>
        </header>

        <section className="mt-5">
          {loading || authLoading ? (
            <AnalysisSkeleton />
          ) : topics.length === 0 ? (
            <div className="rounded-2xl border border-slate-100/90 bg-white px-5 py-9 text-center shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#EBF3FA] text-[var(--ts-brand)] dark:bg-[var(--ts-brand)]/12">
                <BarChart3 size={21} strokeWidth={1.8} />
              </div>

              <h2 className="mt-4 text-[16px] font-bold text-[var(--ts-text)]">
                Henüz branş verisi oluşmadı
              </h2>

              <p className="mx-auto mt-2 max-w-md text-[13px] leading-5 text-[var(--ts-text-secondary)]">
                Çözdüğün deneme ve branş testlerindeki sorular analiz edilerek
                burada ders bazında listelenecektir.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {topics.map((topic) => {
                const tone = getPerformanceTone(topic.successRate);
                const progressWidth = Math.min(
                  100,
                  Math.max(0, topic.successRate)
                );

                return (
                  <article
                    key={topic.name}
                    className="min-h-[78px] rounded-2xl border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="min-w-0 flex-1 truncate text-[15px] font-bold leading-tight text-[var(--ts-brand)]">
                        {canonicalSubjectDisplayName(topic.name)}
                      </h2>

                      <span
                        className={[
                          "shrink-0 text-[16px] font-bold leading-none",
                          tone.value,
                        ].join(" ")}
                      >
                        %{topic.successRate}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[12px] font-medium leading-4 text-slate-500 dark:text-slate-400">
                      {topic.total} soru
                      <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      {topic.correct} doğru
                      <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      {topic.wrong} yanlış
                    </p>

                    <div
                      className="mt-3 h-[3px] overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]"
                      role="progressbar"
                      aria-label={`${canonicalSubjectDisplayName(
                        topic.name
                      )} başarı oranı`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={progressWidth}
                    >
                      <div
                        className={[
                          "h-full rounded-full transition-[width] duration-300",
                          tone.bar,
                        ].join(" ")}
                        style={{
                          width: `${progressWidth}%`,
                        }}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
