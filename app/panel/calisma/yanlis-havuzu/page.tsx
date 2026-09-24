"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  XCircle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Lightbulb,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";
import {
  getIstanbulDateKey,
  getMsUntilIstanbulMidnight,
  isDueByIstanbulCalendarDay,
} from "@/lib/istanbulDate";
import QuestionTextContent from "@/components/tests/QuestionTextContent";
import QuestionMetaBar from "@/components/questions/QuestionMetaBar";
import QuestionOptions from "@/components/questions/QuestionOptions";
import QuestionPreviewText from "@/components/questions/QuestionPreviewText";
import { canonicalSubjectDisplayName } from "@/lib/exams";

interface QuestionOption {
  key: string;
  text: string;
}

interface ErrorItem {
  id: string;
  question_id: string;
  exam_type: string;
  stage: number;
  next_review_at: string;
  is_resolved: boolean;
  subject: string;
  text: string;
  options: QuestionOption[];
}

interface AnswerFeedback {
  is_correct: boolean;
  correct_answer: string;
  explanation: string;
}

function normalizeOptions(raw: unknown): QuestionOption[] {
  if (!raw) return [];

  let parsed = raw;

  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }

  if (Array.isArray(parsed)) {
    if (
      parsed.every(
        (it: unknown) => typeof it === "string"
      )
    ) {
      return parsed.map(
        (text: string, idx: number) => ({
          key: String.fromCharCode(65 + idx),
          text: text || "",
        })
      );
    }

    return parsed.map(
      (
        it: Record<string, unknown> | unknown,
        idx: number
      ) => {
        if (
          it &&
          typeof it === "object"
        ) {
          const itemObj =
            it as Record<string, unknown>;

          return {
            key: String(
              itemObj.key ??
                itemObj.label ??
                String.fromCharCode(65 + idx)
            ),
            text: String(
              itemObj.text ??
                itemObj.value ??
                ""
            ),
          };
        }

        return {
          key: String.fromCharCode(65 + idx),
          text: String(it ?? ""),
        };
      }
    );
  }

  if (
    typeof parsed === "object" &&
    parsed !== null
  ) {
    return Object.keys(parsed).map(
      (key) => ({
        key,
        text: String(
          (
            parsed as Record<
              string,
              unknown
            >
          )[key] ?? ""
        ),
      })
    );
  }

  return [];
}

type Tab =
  | "due"
  | "upcoming"
  | "resolved";

function stageDisplayLabel(
  stage: number,
  isResolved: boolean
) {
  if (isResolved) {
    return "Tamamlandı";
  }

  const normalized = Math.min(
    Math.max(stage, 1),
    3
  );

  return `${normalized}. tekrar`;
}

export default function YanlisHavuzuPage() {
  const router = useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const userId = user?.id;
  const profileReady = Boolean(profile);
  const examType = String(profile?.exam_type ?? "")
    .trim()
    .toUpperCase();

  const [
    activeTab,
    setActiveTab,
  ] = useState<Tab>("due");

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    items,
    setItems,
  ] = useState<ErrorItem[]>([]);

  const [
    sessionQueue,
    setSessionQueue,
  ] = useState<ErrorItem[] | null>(
    null
  );

  const [
    sessionIndex,
    setSessionIndex,
  ] = useState(0);

  const [
    selectedOption,
    setSelectedOption,
  ] = useState<string | null>(
    null
  );

  const [
    feedback,
    setFeedback,
  ] =
    useState<AnswerFeedback | null>(
      null
    );

  const [
    explanationOpen,
    setExplanationOpen,
  ] = useState(false);

  const [
    submitting,
    setSubmitting,
  ] = useState(false);

  const [
    actionError,
    setActionError,
  ] = useState<string | null>(
    null
  );

  const [
    istanbulDayKey,
    setIstanbulDayKey,
  ] = useState(() =>
    getIstanbulDateKey()
  );

  const [
    visibleCount,
    setVisibleCount,
  ] = useState(10);

  const [
    showQuestionList,
    setShowQuestionList,
  ] = useState(false);

  const [
    selectedBranch,
    setSelectedBranch,
  ] = useState<string | null>(
    null
  );

  const loadData =
    useCallback(async () => {
      if (!userId || !profileReady) {
        return;
      }

      try {
        setActionError(null);

        if (
          ![
            "DKAB",
            "DHBT",
            "MBSTS",
          ].includes(examType)
        ) {
          setItems([]);

          setActionError(
            "Geçerli sınav tercihi bulunamadı. Profilinizden sınav tercihinizi seçin."
          );

          return;
        }

        const {
          data,
          error,
        } = await supabase
          .from("error_notebook")
          .select(
            "id, question_id, exam_type, stage, next_review_at, is_resolved, questions(subject, text, options)"
          )
          .eq(
            "user_id",
            userId
          )
          .eq(
            "exam_type",
            examType
          )
          .order(
            "next_review_at",
            {
              ascending: true,
            }
          );

        if (error) {
          throw error;
        }

        const mapped: ErrorItem[] =
          (data || [])
            .map((row: any) => {
              if (!row) {
                return null;
              }

              const q =
                Array.isArray(
                  row.questions
                )
                  ? row.questions[0]
                  : row.questions;

              return {
                id: String(
                  row.id || ""
                ),
                question_id:
                  String(
                    row.question_id ||
                      ""
                  ),
                exam_type: String(
                  row.exam_type ||
                    examType
                ),
                stage:
                  typeof row.stage ===
                  "number"
                    ? row.stage
                    : 1,
                next_review_at:
                  row.next_review_at ||
                  new Date().toISOString(),
                is_resolved:
                  Boolean(
                    row.is_resolved
                  ),
                subject:
                  q?.subject ||
                  "Genel",
                text:
                  q?.text ||
                  "Soru metni bulunamadı.",
                options:
                  normalizeOptions(
                    q?.options
                  ),
              };
            })
            .filter(
              (
                item
              ): item is ErrorItem =>
                item !== null &&
                item.id !== ""
            );

        setItems(mapped);
      } catch (err: any) {
        console.error(
          "Yanlış havuzu yüklenemedi:",
          err
        );

        setActionError(
          "Veriler yüklenirken bir sorun oluştu. Lütfen sayfayı yenileyin."
        );
      } finally {
        setLoading(false);
      }
    }, [userId, profileReady, examType]);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!userId) {
      router.replace("/sign-in");
      return;
    }

    if (profileReady) {
      void loadData();
    }
  }, [
    userId,
    authLoading,
    profileReady,
    loadData,
    router,
  ]);

  useEffect(() => {
    if (authLoading || !userId || profileReady) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setActionError(
        "Profil yüklenemedi. Lütfen sayfayı yeniden açın."
      );
      setLoading(false);
    }, 8000);

    return () => window.clearTimeout(timeoutId);
  }, [authLoading, userId, profileReady]);

  useEffect(() => {
    const timeoutId =
      window.setTimeout(() => {
        setIstanbulDayKey(
          getIstanbulDateKey()
        );
      }, getMsUntilIstanbulMidnight());

    return () =>
      window.clearTimeout(
        timeoutId
      );
  }, [istanbulDayKey]);

  const due = items.filter(
    (i) =>
      !i.is_resolved &&
      isDueByIstanbulCalendarDay(
        i.next_review_at,
        istanbulDayKey
      )
  );

  const upcoming =
    items.filter(
      (i) =>
        !i.is_resolved &&
        !isDueByIstanbulCalendarDay(
          i.next_review_at,
          istanbulDayKey
        )
    );

  const resolved =
    items.filter(
      (i) => i.is_resolved
    );

  const currentList =
    activeTab === "due"
      ? due
      : activeTab ===
          "upcoming"
        ? upcoming
        : resolved;

  const isInBranch = (
    item: ErrorItem,
    branch: string
  ) =>
    canonicalSubjectDisplayName(
      item.subject
    ) === branch;

  const branchDue =
    selectedBranch
      ? due.filter((item) =>
          isInBranch(
            item,
            selectedBranch
          )
        )
      : [];

  const branchUpcoming =
    selectedBranch
      ? upcoming.filter((item) =>
          isInBranch(
            item,
            selectedBranch
          )
        )
      : [];

  const branchResolved =
    selectedBranch
      ? resolved.filter((item) =>
          isInBranch(
            item,
            selectedBranch
          )
        )
      : [];

  const branchAllItems =
    selectedBranch
      ? items.filter((item) =>
          isInBranch(
            item,
            selectedBranch
          )
        )
      : [];

  const branchActiveCount =
    branchDue.length +
    branchUpcoming.length;

  const branchStageCounts =
    branchAllItems.reduce(
      (counts, item) => {
        const stage = Math.min(
          Math.max(
            item.stage,
            1
          ),
          3
        );

        counts[
          stage - 1
        ] += 1;

        return counts;
      },
      [0, 0, 0]
    );

  const branchCurrentList =
    selectedBranch
      ? activeTab === "due"
        ? branchDue
        : activeTab ===
            "upcoming"
          ? branchUpcoming
          : branchResolved
      : [];

  const displayList =
    selectedBranch
      ? branchCurrentList
      : currentList;

  const visibleItems =
    displayList.slice(
      0,
      visibleCount
    );

  const hiddenCount =
    Math.max(
      0,
      displayList.length -
        visibleItems.length
    );

  const branchCounts =
    currentList.reduce<
      Map<string, number>
    >((acc, item) => {
      const label =
        canonicalSubjectDisplayName(
          item.subject
        );

      acc.set(
        label,
        (acc.get(label) ??
          0) + 1
      );

      return acc;
    }, new Map());

  const branchSummary =
    Array.from(
      branchCounts.entries()
    ).sort(
      (a, b) =>
        b[1] - a[1]
    );

  const selectTab = (
    tab: Tab
  ) => {
    setActiveTab(tab);
    setVisibleCount(10);
    setShowQuestionList(
      false
    );
  };

  const selectBranch = (
    branch: string
  ) => {
    setSelectedBranch(branch);
    setVisibleCount(10);
    setShowQuestionList(
      false
    );
  };

  const closeBranch = () => {
    setSelectedBranch(null);
    setVisibleCount(10);
    setShowQuestionList(
      false
    );
  };

  const beginSession = (
    queue: ErrorItem[]
  ) => {
    if (
      queue.length === 0
    ) {
      return;
    }

    setSessionQueue(queue);
    setSessionIndex(0);
    setSelectedOption(null);
    setFeedback(null);
    setExplanationOpen(false);
    setActionError(null);
  };

  const startSession = () => {
    beginSession(due);
  };

  const startBranchSession =
    () => {
      beginSession(
        branchDue
      );
    };

  const currentQuestion =
    sessionQueue &&
    sessionQueue[
      sessionIndex
    ]
      ? sessionQueue[
          sessionIndex
        ]
      : null;

  const feedbackCorrectKey =
    currentQuestion &&
    feedback
      ? currentQuestion.options.find(
          (option) =>
            option.key.toUpperCase() ===
              feedback.correct_answer
                .trim()
                .toUpperCase() ||
            option.text.trim() ===
              feedback.correct_answer.trim()
        )?.key ?? null
      : null;

  const currentExamLabel =
    currentQuestion?.exam_type ===
    "DKAB"
      ? "DKAB ÖABT"
      : currentQuestion?.exam_type ||
        "";

  const handleSubmit =
    async () => {
      if (
        !currentQuestion ||
        !selectedOption ||
        submitting
      ) {
        return;
      }

      try {
        setSubmitting(true);
        setActionError(null);

        const clientAnswerId =
          typeof crypto !==
            "undefined" &&
          typeof crypto.randomUUID ===
            "function"
            ? crypto.randomUUID()
            : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
                /[xy]/g,
                (char) => {
                  const random =
                    Math.floor(
                      Math.random() *
                        16
                    );

                  const value =
                    char === "x"
                      ? random
                      : (random &
                          0x3) |
                        0x8;

                  return value.toString(
                    16
                  );
                }
              );

        const {
          data,
          error,
        } = await supabase.rpc(
          "submit_practice_answer",
          {
            p_question_id:
              currentQuestion.question_id,
            p_selected_option:
              selectedOption,
            p_source_type:
              "leitner_review",
            p_client_answer_id:
              clientAnswerId,
          }
        );

        if (error) {
          throw error;
        }

        const responseObj =
          data as any;

        setFeedback({
          is_correct:
            Boolean(
              responseObj?.is_correct
            ),
          correct_answer:
            String(
              responseObj?.correct_answer ??
                ""
            ),
          explanation:
            String(
              responseObj?.explanation ??
                ""
            ),
        });
      } catch (err: any) {
        console.error(
          "Cevap gönderilemedi:",
          err
        );

        setActionError(
          "Cevabınız işlenirken bir hata oluştu. Lütfen tekrar deneyin."
        );
      } finally {
        setSubmitting(false);
      }
    };

  const handleNext =
    async () => {
      setSelectedOption(null);
      setFeedback(null);
      setExplanationOpen(false);
      setActionError(null);

      if (
        sessionQueue &&
        sessionIndex <
          sessionQueue.length -
            1
      ) {
        setSessionIndex(
          (i) => i + 1
        );
      } else {
        setSessionQueue(null);
        await loadData();
      }
    };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--ts-bg)]" aria-hidden="true" />
    );
  }

  if (
    sessionQueue &&
    currentQuestion
  ) {
    return (
      <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
        <div className="mx-auto max-w-4xl px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))] sm:px-6 sm:pb-10">
          <header className="mb-5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSessionQueue(
                    null
                  );
                  setSelectedOption(
                    null
                  );
                  setFeedback(
                    null
                  );
                  setExplanationOpen(
                    false
                  );
                  setActionError(
                    null
                  );
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-extrabold text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)]"
              >
                <ArrowLeft
                  size={19}
                />
                Yanlış Havuzu
              </button>

              <div className="text-right">
                <div className="text-sm font-black text-[var(--ts-text)]">
                  Soru{" "}
                  {sessionIndex +
                    1}{" "}
                  /{" "}
                  {
                    sessionQueue.length
                  }
                </div>

                <div className="mt-0.5 text-[11px] font-bold text-[var(--ts-muted)]">
                  Leitner tekrar ·
                  Aşama{" "}
                  {Math.min(
                    Math.max(
                      currentQuestion.stage,
                      1
                    ),
                    3
                  )}
                  /3
                </div>
              </div>
            </div>

            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--ts-border)]">
              <div
                className="h-full rounded-full bg-[var(--ts-brand)] transition-[width]"
                style={{
                  width: `${
                    ((sessionIndex +
                      1) /
                      sessionQueue.length) *
                    100
                  }%`,
                }}
              />
            </div>
          </header>

          <main>
            <QuestionMetaBar
              examLabel={
                currentExamLabel
              }
              branchLabel={
                currentQuestion.subject
              }
            />

            <section className="py-2 sm:py-4">
              <QuestionTextContent
                text={
                  currentQuestion.text
                }
                options={
                  currentQuestion.options
                }
              />

              <div className="mt-7">
                {currentQuestion
                  .options.length >
                0 ? (
                  <QuestionOptions
                    options={
                      currentQuestion.options
                    }
                    selectedKey={
                      selectedOption
                    }
                    correctKey={
                      feedback
                        ? feedbackCorrectKey
                        : null
                    }
                    locked={
                      Boolean(
                        feedback
                      ) ||
                      submitting
                    }
                    onSelect={
                      setSelectedOption
                    }
                  />
                ) : (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:border-[#654B29] dark:bg-[#362B1F] dark:text-[#F3C179] px-4 py-3 text-sm font-semibold text-amber-800">
                    Bu soru için
                    seçenekler
                    yüklenemedi.
                  </div>
                )}
              </div>

              {actionError && (
                <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300 px-4 py-3 text-sm font-semibold text-red-700">
                  {actionError}
                </div>
              )}

              {feedback && (
                <div className="mt-6 space-y-3">
                  <div
                    className={`rounded-2xl border px-4 py-4 ${
                      feedback.is_correct
                        ? "border-emerald-200 bg-emerald-50 dark:border-[#246354] dark:bg-[#153A36]"
                        : "border-red-200 bg-red-50 dark:border-red-500/25 dark:bg-red-500/10"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        className={`flex items-center gap-2 text-sm font-black ${
                          feedback.is_correct
                            ? "text-emerald-800 dark:text-[#7AD8B8]"
                            : "text-red-800 dark:text-red-300"
                        }`}
                      >
                        {feedback.is_correct ? (
                          <CheckCircle2
                            size={
                              18
                            }
                          />
                        ) : (
                          <XCircle
                            size={
                              18
                            }
                          />
                        )}

                        {feedback.is_correct
                          ? "Doğru — bir sonraki aşamaya taşındı"
                          : "Cevabın yanlış"}
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                          feedback.is_correct
                            ? "bg-emerald-600 text-white dark:bg-[#246354]"
                            : "bg-red-600 text-white dark:bg-red-800"
                        }`}
                      >
                        Doğru
                        seçenek:{" "}
                        {feedbackCorrectKey ||
                          feedback.correct_answer ||
                          "—"}
                      </span>
                    </div>
                  </div>

                  {feedback.explanation.trim() ? (
                    <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]">
                      <button
                        type="button"
                        onClick={() =>
                          setExplanationOpen(
                            (
                              value
                            ) =>
                              !value
                          )
                        }
                        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-sm font-extrabold text-[var(--ts-brand-strong)]"
                        aria-expanded={
                          explanationOpen
                        }
                      >
                        <span className="inline-flex items-center gap-2">
                          <Lightbulb
                            size={
                              17
                            }
                          />

                          {explanationOpen
                            ? "Açıklamayı Gizle"
                            : "Açıklamayı Gör"}
                        </span>

                        {explanationOpen ? (
                          <ChevronUp
                            size={
                              18
                            }
                          />
                        ) : (
                          <ChevronDown
                            size={
                              18
                            }
                          />
                        )}
                      </button>

                      {explanationOpen ? (
                        <div className="border-t border-[var(--ts-border)] px-4 py-4">
                          <p className="whitespace-pre-wrap text-sm font-medium leading-6 text-[var(--ts-text-secondary)]">
                            {
                              feedback.explanation
                            }
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[var(--ts-surface-soft)] px-4 py-3 text-xs font-semibold text-[var(--ts-muted)]">
                      Bu soru için
                      henüz açıklama
                      eklenmemiş.
                    </div>
                  )}
                </div>
              )}
            </section>
          </main>

          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--ts-border)] bg-[var(--ts-surface)]/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:static sm:mt-8 sm:border-0 sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-0 sm:backdrop-blur-none">
            <div className="mx-auto flex max-w-4xl justify-end">
              {!feedback ? (
                <button
                  type="button"
                  onClick={
                    handleSubmit
                  }
                  disabled={
                    !selectedOption ||
                    submitting ||
                    currentQuestion
                      .options
                      .length ===
                      0
                  }
                  className="inline-flex min-h-12 min-w-[160px] items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-black text-white transition hover:bg-[var(--ts-brand-pressed)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? "Kontrol Ediliyor..."
                    : "Cevapla"}

                  {!submitting ? (
                    <ArrowRight
                      size={17}
                    />
                  ) : null}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={
                    handleNext
                  }
                  className="inline-flex min-h-12 min-w-[160px] items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-black text-white transition hover:bg-[var(--ts-brand-pressed)]"
                >
                  {sessionIndex <
                  sessionQueue.length -
                    1
                    ? "Sonraki Soru"
                    : "Bitir"}

                  <ArrowRight
                    size={17}
                  />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
      <div className="mx-auto max-w-3xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
        <header className="mb-5 flex items-start gap-3">
          <button
            type="button"
            onClick={
              selectedBranch
                ? closeBranch
                : () =>
                    router.push(
                      "/panel/calisma"
                    )
            }
            aria-label={
              selectedBranch
                ? "Tüm branşlara dön"
                : "Çalışma sayfasına dön"
            }
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm transition hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft
              size={17}
              strokeWidth={
                1.9
              }
            />
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-black tracking-[-0.03em] text-[var(--ts-text)] sm:text-2xl">
              {selectedBranch ??
                "Yanlış Havuzu"}
            </h1>

            <p className="mt-1 max-w-xl text-[13px] font-medium leading-5 text-[var(--ts-text-secondary)]">
              {selectedBranch
                ? `${branchActiveCount} soru tekrar havuzunda${
                    branchResolved.length >
                    0
                      ? ` · ${branchResolved.length} tamamlanan`
                      : ""
                  }`
                : "Hatalarını aralıklı tekrarlarla pekiştir."}
            </p>
          </div>
        </header>

        {actionError ? (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
            <XCircle className="h-4 w-4 shrink-0" />
            <span>
              {actionError}
            </span>
          </div>
        ) : null}

        {selectedBranch ? (
          <>
            <section className="mb-4 rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
              <div>
                <h2 className="text-[15px] font-black text-[var(--ts-text)]">
                  Tekrar Durumu
                </h2>

                <p className="mt-0.5 text-[11.5px] font-medium text-[var(--ts-muted)]">
                  Bu branştaki
                  soruların zamanlama
                  durumu
                </p>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    selectTab(
                      "due"
                    )
                  }
                  aria-pressed={
                    activeTab ===
                    "due"
                  }
                  className={[
                    "min-h-[70px] rounded-xl border px-2 py-2.5 text-center transition",
                    activeTab ===
                    "due"
                      ? "border-[var(--ts-brand)] bg-[var(--ts-brand-soft)]"
                      : "border-slate-100 bg-slate-50 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)]",
                  ].join(" ")}
                >
                  <span className="block text-[18px] font-black text-[var(--ts-text)]">
                    {
                      branchDue.length
                    }
                  </span>

                  <span className="mt-0.5 block text-[10.5px] font-bold text-[var(--ts-muted)]">
                    Bugün
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    selectTab(
                      "upcoming"
                    )
                  }
                  disabled={
                    branchUpcoming.length ===
                    0
                  }
                  aria-pressed={
                    activeTab ===
                    "upcoming"
                  }
                  className={[
                    "min-h-[70px] rounded-xl border px-2 py-2.5 text-center transition",
                    branchUpcoming.length ===
                    0
                      ? "cursor-not-allowed border-slate-100 bg-slate-50 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)] opacity-45"
                      : activeTab ===
                          "upcoming"
                        ? "border-[var(--ts-brand)] bg-[var(--ts-brand-soft)]"
                        : "border-slate-100 bg-slate-50 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)]",
                  ].join(" ")}
                >
                  <span className="block text-[18px] font-black text-[var(--ts-text)]">
                    {
                      branchUpcoming.length
                    }
                  </span>

                  <span className="mt-0.5 block text-[10.5px] font-bold text-[var(--ts-muted)]">
                    Yaklaşan
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    selectTab(
                      "resolved"
                    )
                  }
                  disabled={
                    branchResolved.length ===
                    0
                  }
                  aria-pressed={
                    activeTab ===
                    "resolved"
                  }
                  className={[
                    "min-h-[70px] rounded-xl border px-2 py-2.5 text-center transition",
                    branchResolved.length ===
                    0
                      ? "cursor-not-allowed border-slate-100 bg-slate-50 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)] opacity-45"
                      : activeTab ===
                          "resolved"
                        ? "border-[var(--ts-brand)] bg-[var(--ts-brand-soft)]"
                        : "border-slate-100 bg-slate-50 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)]",
                  ].join(" ")}
                >
                  <span className="block text-[18px] font-black text-[var(--ts-text)]">
                    {
                      branchResolved.length
                    }
                  </span>

                  <span className="mt-0.5 block text-[10.5px] font-bold text-[var(--ts-muted)]">
                    Tamamlanan
                  </span>
                </button>
              </div>

              {branchDue.length >
              0 ? (
                <button
                  type="button"
                  onClick={
                    startBranchSession
                  }
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 text-sm font-black text-white transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.99]"
                >
                  {
                    selectedBranch
                  }{" "}
                  Tekrarını
                  Başlat

                  <span className="text-white/75">
                    (
                    {
                      branchDue.length
                    }
                    )
                  </span>

                  <ArrowRight
                    size={16}
                  />
                </button>
              ) : (
                <p className="mt-3 rounded-xl bg-slate-50 dark:bg-[var(--ts-surface-soft)] px-3.5 py-3 text-[12px] font-semibold leading-5 text-[var(--ts-text-secondary)]">
                  Bu branşta bugün
                  çözülmesi gereken
                  soru yok.
                </p>
              )}
            </section>

            <section className="mb-4 rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-black text-[var(--ts-text)]">
                    Tekrar
                    Aşamaları
                  </h2>

                  <p className="mt-0.5 text-[11.5px] font-medium text-[var(--ts-muted)]">
                    Mevcut Leitner
                    aşamalarının
                    dağılımı
                  </p>
                </div>

                <span className="text-[11px] font-black text-[var(--ts-muted)]">
                  {
                    branchAllItems.length
                  }{" "}
                  soru
                </span>
              </div>

              <ul
                className="mt-3 divide-y divide-slate-100 dark:divide-white/[0.08]"
                aria-label="Tekrar aşamaları"
              >
                {[
                  [
                    "1. tekrar",
                    branchStageCounts[
                      0
                    ],
                  ],
                  [
                    "2. tekrar",
                    branchStageCounts[
                      1
                    ],
                  ],
                  [
                    "3. tekrar",
                    branchStageCounts[
                      2
                    ],
                  ],
                ].map(
                  ([
                    label,
                    count,
                  ]) => (
                    <li
                      key={String(
                        label
                      )}
                      className="flex min-h-10 items-center justify-between gap-4 py-2"
                    >
                      <span className="text-[12.5px] font-bold text-[var(--ts-text-secondary)]">
                        {label}
                      </span>

                      <span className="text-[12px] font-black text-[var(--ts-brand-strong)]">
                        {count}
                      </span>
                    </li>
                  )
                )}
              </ul>
            </section>

            <section className="rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
              <button
                type="button"
                onClick={() => {
                  setShowQuestionList(
                    (open) =>
                      !open
                  );

                  if (
                    showQuestionList
                  ) {
                    setVisibleCount(
                      10
                    );
                  }
                }}
                aria-expanded={
                  showQuestionList
                }
                aria-controls="branch-question-preview-list"
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)] px-3.5 text-left text-[12.5px] font-black text-[var(--ts-brand)] transition hover:border-[var(--ts-brand)]/25 hover:bg-[var(--ts-brand-soft)]"
              >
                <span>
                  {activeTab ===
                  "due"
                    ? "Bugünkü"
                    : activeTab ===
                        "upcoming"
                      ? "Yaklaşan"
                      : "Tamamlanan"}{" "}
                  soruları gör (
                  {
                    displayList.length
                  }
                  )
                </span>

                {showQuestionList ? (
                  <ChevronUp
                    size={16}
                  />
                ) : (
                  <ChevronDown
                    size={16}
                  />
                )}
              </button>

              {showQuestionList ? (
                <div
                  id="branch-question-preview-list"
                  className="mt-3 overflow-hidden rounded-xl border border-slate-100 dark:border-white/[0.08]"
                >
                  {visibleItems.map(
                    (
                      item,
                      index
                    ) => (
                      <div
                        key={
                          item.id
                        }
                        className="flex min-h-[64px] items-start gap-3 border-b border-slate-100 dark:border-white/[0.08] px-3 py-2.5 last:border-b-0"
                      >
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[10px] font-black text-[var(--ts-brand-strong)]">
                          {String(
                            index +
                              1
                          ).padStart(
                            2,
                            "0"
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="mb-1 text-[10.5px] font-bold text-[var(--ts-muted)]">
                            {stageDisplayLabel(
                              item.stage,
                              item.is_resolved
                            )}
                          </div>

                          <div className="max-h-[22px] overflow-hidden">
                            <QuestionPreviewText
                              text={
                                item.text
                              }
                              options={
                                item.options
                              }
                              compact
                            />
                          </div>
                        </div>

                        {item.is_resolved ? (
                          <span
                            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-[#153A36] dark:text-[#7AD8B8]"
                            aria-label="Tamamlandı"
                          >
                            <CheckCircle2
                              size={
                                14
                              }
                            />
                          </span>
                        ) : null}
                      </div>
                    )
                  )}

                  {hiddenCount >
                  0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount(
                          (
                            count
                          ) =>
                            Math.min(
                              count +
                                10,
                              displayList.length
                            )
                        )
                      }
                      className="flex min-h-11 w-full items-center justify-center gap-2 border-t border-slate-100 bg-white px-4 text-[12px] font-black text-[var(--ts-brand)] transition hover:bg-[var(--ts-brand-soft)] dark:border-white/[0.08] dark:bg-[var(--ts-surface)]"
                    >
                      {Math.min(
                        10,
                        hiddenCount
                      )}{" "}
                      soru daha
                      göster

                      <ChevronDown
                        size={
                          15
                        }
                      />
                    </button>
                  ) : null}
                </div>
              ) : null}
            </section>
          </>
        ) : (
          <>
            {activeTab ===
            "due" ? (
              due.length > 0 ? (
                <section className="mb-4 rounded-2xl border border-slate-100/90 bg-white p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.08] dark:bg-[linear-gradient(112deg,#194978_0%,#175C80_56%,#14798A_100%)]">
                  <div>
                    <p className="text-[17px] font-black tracking-[-0.02em] text-[var(--ts-text)]">
                      Bugünkü
                      Tekrarların
                      Hazır
                    </p>

                    <p className="mt-1 text-[12.5px] font-medium leading-5 text-[var(--ts-text-secondary)] dark:text-[#E3F1F7]">
                      Aralıklı tekrar
                      planına göre
                      bugün
                      pekiştirmen
                      gereken
                      sorular.
                    </p>

                    <p className="mt-2 text-[12px] font-black text-[var(--ts-brand-strong)] dark:text-[#BEE6F4]">
                      {due.length}{" "}
                      soru · Ücretsiz
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={
                      startSession
                    }
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 text-sm font-black text-white transition hover:bg-[var(--ts-brand-pressed)] dark:bg-[#1D79B3] dark:hover:bg-[#176C9F]"
                  >
                    Bugünkü
                    Tekrarı Başlat

                    <ArrowRight
                      size={
                        16
                      }
                    />
                  </button>
                </section>
              ) : (
                <section className="mb-4 rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] p-5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                      <CheckCircle2
                        size={
                          19
                        }
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <h2 className="text-[16px] font-black text-[var(--ts-text)]">
                        Bugün İçin
                        Tekrarın Yok
                      </h2>

                      <p className="mt-1 text-[12.5px] font-medium leading-5 text-[var(--ts-text-secondary)]">
                        Bugün
                        çözülmesi
                        gereken bir
                        hata
                        bulunmuyor.
                      </p>

                      {upcoming.length >
                      0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            selectTab(
                              "upcoming"
                            )
                          }
                          className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] px-3.5 text-xs font-black text-[var(--ts-brand)] transition hover:border-[var(--ts-brand)]/25 hover:bg-[var(--ts-brand-soft)]"
                        >
                          Yaklaşan
                          Tekrarları
                          Gör (
                          {
                            upcoming.length
                          }
                          )

                          <ArrowRight
                            size={
                              15
                            }
                          />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </section>
              )
            ) : null}

            <div
              className="mb-4 flex flex-wrap gap-2"
              role="group"
              aria-label="Yanlış soru havuzu filtreleri"
            >
              <button
                type="button"
                onClick={() =>
                  selectTab(
                    "due"
                  )
                }
                aria-pressed={
                  activeTab ===
                  "due"
                }
                className={[
                  "rounded-full border px-3 py-2 text-[12px] font-black transition",
                  activeTab ===
                  "due"
                    ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white dark:border-[#397FA8] dark:bg-[#175A7E]"
                    : "border-slate-200 bg-white text-slate-600 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-200 hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)]",
                ].join(" ")}
              >
                Bugün (
                {due.length})
              </button>

              <button
                type="button"
                onClick={() =>
                  selectTab(
                    "upcoming"
                  )
                }
                disabled={
                  upcoming.length ===
                  0
                }
                aria-pressed={
                  activeTab ===
                  "upcoming"
                }
                className={[
                  "rounded-full border px-3 py-2 text-[12px] font-black transition",
                  upcoming.length ===
                  0
                    ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)] dark:text-slate-500"
                    : activeTab ===
                        "upcoming"
                      ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white dark:border-[#397FA8] dark:bg-[#175A7E]"
                      : "border-slate-200 bg-white text-slate-600 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-200 hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)]",
                ].join(" ")}
              >
                Yaklaşan (
                {
                  upcoming.length
                }
                )
              </button>

              <button
                type="button"
                onClick={() =>
                  selectTab(
                    "resolved"
                  )
                }
                disabled={
                  resolved.length ===
                  0
                }
                aria-pressed={
                  activeTab ===
                  "resolved"
                }
                className={[
                  "rounded-full border px-3 py-2 text-[12px] font-black transition",
                  resolved.length ===
                  0
                    ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)] dark:text-slate-500"
                    : activeTab ===
                        "resolved"
                      ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white dark:border-[#397FA8] dark:bg-[#175A7E]"
                      : "border-slate-200 bg-white text-slate-600 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-200 hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)]",
                ].join(" ")}
              >
                Tamamlanan (
                {
                  resolved.length
                }
                )
              </button>
            </div>

            {currentList.length >
            0 ? (
              <section className="rounded-2xl border border-slate-100/90 bg-white dark:border-white/[0.08] dark:bg-[var(--ts-surface)] p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-black text-[var(--ts-text)]">
                      {activeTab ===
                      "due"
                        ? "Bugünkü Dağılım"
                        : activeTab ===
                            "upcoming"
                          ? "Yaklaşan Dağılım"
                          : "Tamamlanan Dağılım"}
                    </h2>

                    <p className="mt-0.5 text-[11.5px] font-medium text-[var(--ts-muted)]">
                      Bir branşa
                      dokunarak
                      ayrıntıları
                      incele.
                    </p>
                  </div>

                  <span className="text-[11px] font-black text-[var(--ts-muted)]">
                    {
                      currentList.length
                    }{" "}
                    soru
                  </span>
                </div>

                <div className="mt-3 divide-y divide-slate-100 dark:divide-white/[0.08]">
                  {branchSummary.map(
                    ([
                      subject,
                      count,
                    ]) => (
                      <button
                        key={
                          subject
                        }
                        type="button"
                        onClick={() =>
                          selectBranch(
                            subject
                          )
                        }
                        aria-label={`${subject}, ${count} tekrar sorusu`}
                        className="flex min-h-11 w-full items-center justify-between gap-4 py-2 text-left transition hover:text-[var(--ts-brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ts-brand)]/20"
                      >
                        <span className="min-w-0 truncate text-[12.5px] font-bold text-[var(--ts-text-secondary)]">
                          {
                            subject
                          }
                        </span>

                        <span className="flex shrink-0 items-center gap-2">
                          <span className="text-[12px] font-black text-[var(--ts-brand-strong)]">
                            {
                              count
                            }
                          </span>

                          <ChevronRight
                            size={
                              16
                            }
                            className="text-slate-400"
                            aria-hidden="true"
                          />
                        </span>
                      </button>
                    )
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowQuestionList(
                      (open) =>
                        !open
                    );

                    if (
                      showQuestionList
                    ) {
                      setVisibleCount(
                        10
                      );
                    }
                  }}
                  aria-expanded={
                    showQuestionList
                  }
                  aria-controls="question-preview-list"
                  className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/[0.08] dark:bg-[var(--ts-surface-soft)] px-3.5 text-left text-[12.5px] font-black text-[var(--ts-brand)] transition hover:border-[var(--ts-brand)]/25 hover:bg-[var(--ts-brand-soft)]"
                >
                  <span>
                    {activeTab ===
                    "due"
                      ? "Bugünkü soruları gör"
                      : activeTab ===
                          "upcoming"
                        ? "Yaklaşan soruları gör"
                        : "Tamamlanan soruları gör"}{" "}
                    (
                    {
                      currentList.length
                    }
                    )
                  </span>

                  {showQuestionList ? (
                    <ChevronUp
                      size={16}
                    />
                  ) : (
                    <ChevronDown
                      size={16}
                    />
                  )}
                </button>

                {showQuestionList ? (
                  <div
                    id="question-preview-list"
                    className="mt-3 overflow-hidden rounded-xl border border-slate-100 dark:border-white/[0.08]"
                  >
                    {visibleItems.map(
                      (
                        item,
                        index
                      ) => (
                        <div
                          key={
                            item.id
                          }
                          className="flex min-h-[64px] items-start gap-3 border-b border-slate-100 dark:border-white/[0.08] px-3 py-2.5 last:border-b-0"
                        >
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[10px] font-black text-[var(--ts-brand-strong)]">
                            {String(
                              index +
                                1
                            ).padStart(
                              2,
                              "0"
                            )}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex min-w-0 items-center gap-1.5 text-[10.5px] font-bold text-[var(--ts-muted)]">
                              <span className="truncate text-[var(--ts-brand-strong)]">
                                {canonicalSubjectDisplayName(
                                  item.subject
                                )}
                              </span>

                              <span aria-hidden="true">
                                ·
                              </span>

                              <span className="shrink-0">
                                {stageDisplayLabel(
                                  item.stage,
                                  item.is_resolved
                                )}
                              </span>
                            </div>

                            <div className="max-h-[22px] overflow-hidden">
                              <QuestionPreviewText
                                text={
                                  item.text
                                }
                                options={
                                  item.options
                                }
                                compact
                              />
                            </div>
                          </div>

                          {item.is_resolved ? (
                            <span
                              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-[#153A36] dark:text-[#7AD8B8]"
                              aria-label="Tamamlandı"
                            >
                              <CheckCircle2
                                size={
                                  14
                                }
                              />
                            </span>
                          ) : null}
                        </div>
                      )
                    )}

                    {hiddenCount >
                    0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleCount(
                            (
                              count
                            ) =>
                              Math.min(
                                count +
                                  10,
                                displayList.length
                              )
                          )
                        }
                        className="flex min-h-11 w-full items-center justify-center gap-2 border-t border-slate-100 bg-white px-4 text-[12px] font-black text-[var(--ts-brand)] transition hover:bg-[var(--ts-brand-soft)] dark:border-white/[0.08] dark:bg-[var(--ts-surface)]"
                      >
                        {Math.min(
                          10,
                          hiddenCount
                        )}{" "}
                        soru daha
                        göster

                        <ChevronDown
                          size={
                            15
                          }
                        />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </section>
            ) : activeTab !==
              "due" ? (
              <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-7 text-center text-sm text-[var(--ts-muted)]">
                {activeTab ===
                "upcoming"
                  ? "Yaklaşan tekrar bulunmuyor."
                  : "Henüz tamamlanan tekrar bulunmuyor."}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
