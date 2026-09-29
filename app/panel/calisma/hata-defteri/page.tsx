"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Search,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import QuestionPreviewText from "@/components/questions/QuestionPreviewText";
import {
  getIstanbulDateKey,
  getMsUntilIstanbulMidnight,
  isDueByIstanbulCalendarDay,
} from "@/lib/istanbulDate";
import { supabase } from "@/lib/supabaseClient";

interface ErrorQuestion {
  id: string;
  questionId: string;
  subject: string;
  text: string;
  stage: number;
  isResolved: boolean;
  nextReviewAt: string;
}

const CANONICAL_SUBJECT_MAP: Record<string, string> = {
  "Fıkıh & İlmihal": "Fıkıh / İslam Hukuku",
  "Fıkıh / İlmihal": "Fıkıh / İslam Hukuku",
  "Kelam & Akait": "Akaid / Kelam",
  "Kelam & Akaid": "Akaid / Kelam",
  "Akait & Kelam": "Akaid / Kelam",
  "Akaid & Kelam": "Akaid / Kelam",
};

function getSubjectDisplayName(subject: string) {
  return CANONICAL_SUBJECT_MAP[subject] || subject;
}

function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--ts-bg)] px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 shrink-0 rounded-full border border-slate-200/70 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]" />

          <div className="pt-1">
            <div className="h-6 w-32 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]" />
            <div className="mt-2 h-4 w-44 rounded-md bg-slate-200/50 dark:bg-white/[0.04]" />
          </div>
        </div>

        <div className="mt-5 h-[66px] rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]" />

        <div className="mt-3 h-10 rounded-xl border border-slate-200/70 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]" />

        <div className="mt-3 flex gap-2 overflow-hidden">
          <div className="h-8 w-20 shrink-0 rounded-full bg-slate-200/60 dark:bg-white/[0.05]" />
          <div className="h-8 w-28 shrink-0 rounded-full bg-slate-200/50 dark:bg-white/[0.04]" />
          <div className="h-8 w-24 shrink-0 rounded-full bg-slate-200/50 dark:bg-white/[0.04]" />
          <div className="h-8 w-32 shrink-0 rounded-full bg-slate-200/50 dark:bg-white/[0.04]" />
        </div>

        <div className="mt-4 space-y-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="rounded-2xl border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="h-3 w-32 rounded bg-slate-200/60 dark:bg-white/[0.05]" />
                <div className="h-6 w-20 rounded-lg bg-slate-200/50 dark:bg-white/[0.04]" />
              </div>

              <div className="mt-3 rounded-xl bg-[var(--ts-surface-soft)] px-3.5 py-3">
                <div className="h-3 w-full rounded bg-slate-200/50 dark:bg-white/[0.04]" />
                <div className="mt-2 h-4 w-4/5 rounded bg-slate-200/65 dark:bg-white/[0.055]" />
                <div className="mt-2 h-4 w-3/5 rounded bg-slate-200/65 dark:bg-white/[0.055]" />
              </div>

              <div className="mt-3 flex justify-end border-t border-[var(--ts-border)] pt-2.5">
                <div className="h-4 w-24 rounded bg-slate-200/50 dark:bg-white/[0.04]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HatalarPage() {
  const router = useRouter();
  const { user, profile: authProfile, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [errorQuestions, setErrorQuestions] = useState<ErrorQuestion[]>([]);
  const [selectedBranch, setSelectedBranch] = useState("Tümü");
  const [searchTerm, setSearchTerm] = useState("");
  const [visibleCount, setVisibleCount] = useState(15);
  const [istanbulDayKey, setIstanbulDayKey] = useState(() =>
    getIstanbulDateKey()
  );

  const loadData = useCallback(async () => {
    if (!user?.id) return;

    try {
      setLoading(true);

      const examType = String(
        (authProfile as { exam_type?: string } | null)?.exam_type || ""
      )
        .trim()
        .toUpperCase();

      if (!["DKAB", "DHBT", "MBSTS"].includes(examType)) {
        setErrorQuestions([]);
        return;
      }

      const { data: results, error } = await supabase
        .from("error_notebook")
        .select(
          "id, question_id, stage, is_resolved, next_review_at, questions(subject, text)"
        )
        .eq("user_id", user.id)
        .eq("exam_type", examType)
        .order("next_review_at", { ascending: true });

      if (error) throw error;

      const errors: ErrorQuestion[] = (results || [])
        .map((row: any) => {
          let question: any = null;

          if (Array.isArray(row?.questions)) {
            question = row.questions[0];
          } else if (
            row?.questions &&
            typeof row.questions === "object"
          ) {
            question = row.questions;
          }

          const subject =
            String(question?.subject || "Genel").trim() || "Genel";

          const text = String(
            question?.text || "Soru metni yüklenemedi."
          ).trim();

          const stage =
            typeof row?.stage === "number" ? row.stage : 1;

          const isResolved = Boolean(row?.is_resolved);

          const nextReviewAt =
            row?.next_review_at || new Date().toISOString();

          return {
            id: String(row?.id || ""),
            questionId: String(row?.question_id || ""),
            subject,
            text,
            stage,
            isResolved,
            nextReviewAt,
          };
        })
        .filter((item) => item.id.length > 0);

      setErrorQuestions(errors);
    } catch (error) {
      console.error("Hata defteri yüklenemedi:", error);
      setErrorQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [user, authProfile]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/sign-in");
      return;
    }

    if (user) {
      void loadData();
    }
  }, [user, authLoading, loadData, router]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setIstanbulDayKey(getIstanbulDateKey());
    }, getMsUntilIstanbulMidnight());

    return () => window.clearTimeout(timeoutId);
  }, [istanbulDayKey]);

  const branchCounts = useMemo(() => {
    const counts: Record<string, number> = {};

    for (const question of errorQuestions) {
      const subject = question.subject || "Genel";
      counts[subject] = (counts[subject] || 0) + 1;
    }

    return counts;
  }, [errorQuestions]);

  const branches = useMemo(
    () => [
      "Tümü",
      ...Object.keys(branchCounts).sort((a, b) =>
        getSubjectDisplayName(a).localeCompare(
          getSubjectDisplayName(b),
          "tr"
        )
      ),
    ],
    [branchCounts]
  );

  const filteredQuestions = useMemo(() => {
    let filtered = [...errorQuestions];

    if (selectedBranch !== "Tümü") {
      filtered = filtered.filter(
        (question) => question.subject === selectedBranch
      );
    }

    const term = searchTerm.trim().toLocaleLowerCase("tr-TR");

    if (term) {
      filtered = filtered.filter((question) => {
        const questionText = question.text.toLocaleLowerCase("tr-TR");
        const subject = question.subject.toLocaleLowerCase("tr-TR");
        const displaySubject = getSubjectDisplayName(
          question.subject
        ).toLocaleLowerCase("tr-TR");

        return (
          questionText.includes(term) ||
          subject.includes(term) ||
          displaySubject.includes(term)
        );
      });
    }

    return filtered;
  }, [selectedBranch, searchTerm, errorQuestions]);

  const visibleQuestions = filteredQuestions.slice(0, visibleCount);
  const hiddenQuestionCount = Math.max(
    0,
    filteredQuestions.length - visibleQuestions.length
  );

  const dueErrorCount = useMemo(
    () =>
      errorQuestions.filter(
        (question) =>
          !question.isResolved &&
          isDueByIstanbulCalendarDay(
            question.nextReviewAt,
            istanbulDayKey
          )
      ).length,
    [errorQuestions, istanbulDayKey]
  );

  const handleBack = useCallback(() => {
    router.push("/panel/calisma");
  }, [router]);

  if (loading || authLoading) {
    return <LoadingSkeleton />;
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[var(--ts-bg)]">
        <div className="text-center">
          <p className="text-slate-600 dark:text-slate-400">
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

  const hasFilters =
    selectedBranch !== "Tümü" ||
    searchTerm.trim().length > 0;

  return (
    <div className="min-h-screen bg-[var(--ts-bg)] px-4 pb-28 pt-5 sm:px-6 sm:pb-10">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Çalışma sayfasına dön"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.9}
            />
          </button>

          <div className="min-w-0 pt-0.5">
            <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              Hata Defteri
            </h1>

            <p className="mt-1 text-[13px] font-medium leading-5 text-[var(--ts-text-secondary)]">
              {errorQuestions.length} kayıtlı soru
            </p>
          </div>
        </header>

        <Link
          href="/panel/calisma/yanlis-havuzu"
          className="group mt-4 flex min-h-[66px] items-center gap-3 rounded-2xl border border-slate-100/90 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:border-[var(--ts-brand)]/20 hover:bg-[var(--ts-brand-soft)]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/20 dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E4F6F3] text-[#087E80] dark:bg-[#123A43] dark:text-[#64D4D0]">
            <CheckCircle2
              size={18}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-extrabold tracking-[-0.01em] text-[var(--ts-text)]">
              Yanlış Havuzu
            </div>

            <p className="mt-0.5 truncate text-[12px] font-medium text-[var(--ts-text-secondary)]">
              {dueErrorCount > 0
                ? `Planlı tekrarlarını çalış · ${dueErrorCount} soru bugün hazır`
                : "Planlı tekrarlarını ve branş dağılımını incele"}
            </p>
          </div>

          <ChevronRight
            size={17}
            strokeWidth={1.9}
            aria-hidden="true"
            className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ts-brand)]"
          />
        </Link>

        <div className="relative mt-3">
          <Search
            size={17}
            strokeWidth={1.8}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />

          <input
            type="search"
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value);
              setVisibleCount(15);
            }}
            placeholder="Hata defterinde ara..."
            className="h-10 w-full rounded-xl border border-slate-200/80 bg-white pl-10 pr-4 text-[13px] font-medium text-[var(--ts-text)] outline-none transition placeholder:text-slate-400 focus:border-[var(--ts-brand)]/35 focus:ring-2 focus:ring-[var(--ts-brand)]/10 dark:border-white/[0.08] dark:bg-[var(--ts-surface)]"
          />
        </div>

        <div
          className="-mx-4 mt-3 overflow-x-auto px-4 sm:-mx-6 sm:px-6"
          role="group"
          aria-label="Branş filtresi"
        >
          <div className="flex min-w-max gap-2 py-1">
            {branches.map((branch) => {
              const selected =
                selectedBranch === branch;

              const count =
                branch === "Tümü"
                  ? errorQuestions.length
                  : branchCounts[branch] ?? 0;

              const label =
                branch === "Tümü"
                  ? "Tümü"
                  : getSubjectDisplayName(branch);

              return (
                <button
                  key={branch}
                  type="button"
                  onClick={() => {
                    setSelectedBranch(branch);
                    setVisibleCount(15);
                  }}
                  aria-pressed={selected}
                  className={[
                    "inline-flex h-8 items-center justify-center whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold transition-colors",
                    selected
                      ? "border-[#24699B] bg-[#24699B] text-white dark:border-[#397FA8] dark:bg-[#175A7E]"
                      : "border-slate-200/80 bg-white text-slate-600 hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300",
                  ].join(" ")}
                >
                  {label}

                  <span
                    className={[
                      "ml-1.5 text-[10px]",
                      selected
                        ? "text-white/75"
                        : "text-slate-400",
                    ].join(" ")}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <section className="mt-4">
          {filteredQuestions.length === 0 ? (
            <div className="rounded-2xl border border-slate-100/90 bg-white px-5 py-10 text-center shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E4F6F3] text-[#087E80] dark:bg-[#123A43] dark:text-[#64D4D0]">
                <CheckCircle2
                  size={21}
                  strokeWidth={1.8}
                />
              </div>

              <h2 className="mt-4 text-[16px] font-bold text-[var(--ts-text)]">
                {errorQuestions.length === 0
                  ? "Hata defterin boş"
                  : "Bu branşta bekleyen hata yok"}
              </h2>

              <p className="mx-auto mt-2 max-w-md text-[13px] leading-5 text-[var(--ts-text-secondary)]">
                {errorQuestions.length === 0
                  ? "Henüz kayıtlı yanlış sorun yok. Testlerde yanlış yaptığın sorular burada görünür."
                  : hasFilters
                  ? "Seçtiğin kriterlere uygun soru bulunamadı."
                  : "Şu an bu listede gösterilecek soru bulunmuyor."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleQuestions.map((question) => {
                const isDue =
                  !question.isResolved &&
                  isDueByIstanbulCalendarDay(
                    question.nextReviewAt,
                    istanbulDayKey
                  );

                const status = question.isResolved
                  ? {
                      label: "Tamamlandı",
                      className:
                        "border-emerald-200/70 bg-emerald-50 text-emerald-700 dark:border-[#246354] dark:bg-[#153A36] dark:text-[#7AD8B8]",
                    }
                  : isDue
                  ? {
                      label: "Bugün tekrar",
                      className:
                        "border-amber-200/70 bg-amber-50 text-amber-800 dark:border-[#654B29] dark:bg-[#362B1F] dark:text-[#F3C179]",
                    }
                  : {
                      label: "Yaklaşan",
                      className:
                        "border-slate-200/70 bg-slate-50 text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300",
                    };

                return (
                  <article
                    key={question.id}
                    className={[
                      "rounded-2xl border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors dark:border-white/[0.07] dark:bg-[var(--ts-surface)]",
                      question.isResolved
                        ? "opacity-75"
                        : "",
                    ].join(" ")}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center">
                          <span className="truncate text-[12px] font-bold text-[#2565B5] dark:text-[#79BAF1]">
                            {getSubjectDisplayName(
                              question.subject
                            )}
                          </span>
                        </div>
                      </div>

                      <span
                        className={[
                          "shrink-0 rounded-lg border px-2 py-1 text-[10px] font-semibold leading-none",
                          status.className,
                        ].join(" ")}
                      >
                        {status.label}
                      </span>
                    </div>

                    <div className="exam-protected-content select-none mt-2.5 rounded-xl bg-[var(--ts-surface-soft)] px-3.5 py-2.5">
                      <QuestionPreviewText
                        text={question.text}
                        compact
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {hiddenQuestionCount > 0 ? (
            <button
              type="button"
              onClick={() =>
                setVisibleCount((count) =>
                  Math.min(count + 15, filteredQuestions.length)
                )
              }
              aria-label={`${Math.min(
                15,
                hiddenQuestionCount
              )} soru daha göster`}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[12.5px] font-black text-[#2565B5] transition-colors hover:border-[#7FB0E8] hover:bg-[#F2F7FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FB0E8]/40 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-[#79BAF1] dark:hover:border-[#397FA8] dark:hover:bg-[var(--ts-surface-soft)]"
            >
              {Math.min(15, hiddenQuestionCount)} soru daha göster

              <ChevronRight
                size={15}
                className="rotate-90"
                aria-hidden="true"
              />
            </button>
          ) : null}
        </section>
      </div>
    </div>
  );
}
