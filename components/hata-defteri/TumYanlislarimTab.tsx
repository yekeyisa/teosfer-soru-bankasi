"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronRight, Search } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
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

type TumYanlislarimTabProps = {
  onSwitchToTekrar?: () => void;
};

export default function TumYanlislarimTab({
  onSwitchToTekrar,
}: TumYanlislarimTabProps) {
  const { user, loading: authLoading } = useAuth();
  const { selectedExam, examReady } = useExam();

  const [loading, setLoading] = useState(true);
  const [errorQuestions, setErrorQuestions] = useState<ErrorQuestion[]>([]);
  const [selectedBranch, setSelectedBranch] = useState("Tümü");
  const [searchTerm, setSearchTerm] = useState("");
  const [visibleCount, setVisibleCount] = useState(15);
  const [istanbulDayKey, setIstanbulDayKey] = useState(() =>
    getIstanbulDateKey()
  );

  const notebookExamType = selectedExam;
  const validNotebookExam =
    examReady && ["DKAB", "DHBT", "MBSTS"].includes(notebookExamType);
  const notebookScope = `${authLoading}:${examReady}:${user?.id ?? ""}:${notebookExamType}`;
  const [loadedNotebookScope, setLoadedNotebookScope] = useState(notebookScope);
  if (loadedNotebookScope !== notebookScope) {
    setLoadedNotebookScope(notebookScope);
    setErrorQuestions([]);
    setLoading(Boolean(user?.id && validNotebookExam));
  }

  const loadData = useCallback(async () => {
    if (!user?.id || !validNotebookExam) return;
    try {
      const { data: results, error } = await supabase.rpc(
        "get_error_notebook_items"
      );

      if (error) throw error;

      const errors: ErrorQuestion[] = (results || [])
        .map((row: Record<string, unknown>) => {
          const subject =
            String(row?.subject || "Genel").trim() || "Genel";
          const text = String(
            row?.question_text || "Soru metni yüklenemedi."
          ).trim();
          const stage = typeof row?.stage === "number" ? row.stage : 1;
          const isResolved = Boolean(row?.is_resolved);
          const nextReviewAt = String(
            row?.next_review_at || new Date().toISOString()
          );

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
        .filter((item: ErrorQuestion) => item.id.length > 0);

      setErrorQuestions(errors);
    } catch (error) {
      console.error("Hata defteri yüklenemedi:", error);
      setErrorQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id, validNotebookExam]);

  useEffect(() => {
    if (user?.id) {
      void (async () => {
        await loadData();
      })();
    }
  }, [user?.id, loadData]);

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
          isDueByIstanbulCalendarDay(question.nextReviewAt, istanbulDayKey)
      ).length,
    [errorQuestions, istanbulDayKey]
  );

  if (loading || authLoading) {
    return (
      <div className="animate-pulse space-y-3 pt-2" aria-busy="true">
        <div className="h-10 rounded-xl bg-[var(--surface)]" />
        <div className="flex gap-2">
          <div className="h-8 w-20 rounded-full bg-[var(--surface-soft)]" />
          <div className="h-8 w-28 rounded-full bg-[var(--surface-soft)]" />
          <div className="h-8 w-24 rounded-full bg-[var(--surface-soft)]" />
        </div>
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-28 rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
          />
        ))}
      </div>
    );
  }

  const hasFilters =
    selectedBranch !== "Tümü" || searchTerm.trim().length > 0;

  return (
    <div className="pb-8 pt-1">
      {dueErrorCount > 0 && onSwitchToTekrar ? (
        <button
          type="button"
          onClick={onSwitchToTekrar}
          className="group mb-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-soft)]"
        >
          <div>
            <p className="text-sm font-bold text-[var(--foreground)]">
              Bugün {dueErrorCount} soru tekrar için hazır
            </p>
            <p className="mt-0.5 text-xs text-[var(--ts-text-secondary)]">
              Tekrar Bekleyenler sekmesine geçerek hemen çözmeye başlayabilirsin.
            </p>
          </div>
          <ChevronRight
            size={16}
            strokeWidth={1.5}
            className="shrink-0 text-[var(--ts-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </button>
      ) : null}

      <div className="relative">
        <Search
          size={16}
          strokeWidth={1.5}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ts-muted)]"
        />
        <input
          type="search"
          value={searchTerm}
          onChange={(event) => {
            setSearchTerm(event.target.value);
            setVisibleCount(15);
          }}
          placeholder="Tüm yanlışlarımda ara..."
          className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4 text-[13px] font-medium text-[var(--ts-text)] outline-none transition placeholder:text-[var(--ts-muted)] focus:border-[var(--border-strong)]"
        />
      </div>

      <div
        className="mt-3 overflow-x-auto"
        role="group"
        aria-label="Branş filtresi"
      >
        <div className="flex min-w-max gap-1.5 py-1">
          {branches.map((branch) => {
            const selected = selectedBranch === branch;
            const count =
              branch === "Tümü"
                ? errorQuestions.length
                : branchCounts[branch] ?? 0;
            const label =
              branch === "Tümü" ? "Tümü" : getSubjectDisplayName(branch);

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
                  "inline-flex h-8 items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors",
                  selected
                    ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                    : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]",
                ].join(" ")}
              >
                <span>{label}</span>
                <span className="ml-1.5 text-[11px] opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <section className="mt-4">
        {filteredQuestions.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-10 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--foreground)]">
              <CheckCircle2 size={20} strokeWidth={1.5} />
            </div>
            <h2 className="mt-4 text-[16px] font-bold text-[var(--ts-text)]">
              {errorQuestions.length === 0
                ? "Hata defterin boş"
                : "Bu filtrede kayıtlı soru yok"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {errorQuestions.length === 0
                ? "Henüz kayıtlı yanlış sorun yok. Testlerde yanlış yaptığın sorular burada listelenir."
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
                        "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--ts-text-secondary)]",
                    };

              return (
                <article
                  key={question.id}
                  className={[
                    "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 transition-colors",
                    question.isResolved ? "opacity-75" : "",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="truncate text-[12px] font-bold text-[var(--foreground)]">
                      {getSubjectDisplayName(question.subject)}
                    </span>
                    <span
                      className={[
                        "shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold leading-none",
                        status.className,
                      ].join(" ")}
                    >
                      {status.label}
                    </span>
                  </div>

                  <div className="exam-protected-content mt-2.5 select-none rounded-xl bg-[var(--surface-soft)] px-3.5 py-2.5">
                    <QuestionPreviewText text={question.text} compact />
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
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-[12.5px] font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-soft)]"
          >
            {Math.min(15, hiddenQuestionCount)} soru daha göster
            <ChevronRight
              size={15}
              strokeWidth={1.5}
              className="rotate-90"
              aria-hidden="true"
            />
          </button>
        ) : null}
      </section>
    </div>
  );
}
