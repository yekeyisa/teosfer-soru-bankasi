"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import QuestionTextContent from "@/components/tests/QuestionTextContent";
import QuestionMetaBar from "@/components/questions/QuestionMetaBar";
import QuestionOptions from "@/components/questions/QuestionOptions";
import QuestionSolverFooter from "@/components/questions/QuestionSolverFooter";
import QuestionSolverHeader from "@/components/questions/QuestionSolverHeader";
import { examBranchDisplayName } from "@/lib/exams";
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Gift,
  XCircle,
} from "lucide-react";

interface DailyQuestion {
  id: string;
  subject: string | null;
  text: string;
  options: unknown;
}

interface DailyProgress {
  solvedCount: number;
  total: number;
  correctCount: number;
  completed: boolean;
  answeredQuestionIds: string[];
}

interface Feedback {
  questionId: string;
  correct: boolean;
  correctAnswer: string;
  explanation: string | null;
}

interface StreakResult {
  success?: boolean;
  already_processed?: boolean;
  streak_days?: number;
  reward_credits?: number;
  balance?: number;
}

function optionEntries(options: unknown): Array<[string, string]> {
  if (!options) {
    return [];
  }

  if (Array.isArray(options)) {
    return options
      .map((value, index): [string, string] => {
        const fallbackKey = String.fromCharCode(65 + index);

        if (value && typeof value === "object") {
          const option = value as {
            key?: unknown;
            label?: unknown;
            text?: unknown;
            value?: unknown;
          };

          const key = String(
            option.key ??
              option.label ??
              fallbackKey
          )
            .trim()
            .toUpperCase();

          const text = String(
            option.text ??
              option.value ??
              ""
          ).trim();

          return [key || fallbackKey, text];
        }

        return [
          fallbackKey,
          String(value ?? "").trim(),
        ];
      })
      .filter(([, text]) => text.length > 0);
  }

  if (typeof options === "object") {
    return Object.entries(
      options as Record<string, unknown>
    )
      .map(([rawKey, rawValue]): [string, string] => {
        const key = String(rawKey)
          .trim()
          .toUpperCase();

        if (rawValue && typeof rawValue === "object") {
          const option = rawValue as {
            text?: unknown;
            value?: unknown;
          };

          const text = String(
            option.text ??
              option.value ??
              ""
          ).trim();

          return [key, text];
        }

        return [
          key,
          String(rawValue ?? "").trim(),
        ];
      })
      .filter(([, text]) => text.length > 0);
  }

  return [];
}

export default function GunlukOnPage() {
  const router = useRouter();
  const { refreshProfile } = useAuth();

  const [questions, setQuestions] = useState<DailyQuestion[]>([]);
  const [progress, setProgress] = useState<DailyProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedAnswersByQuestion, setSelectedAnswersByQuestion] =
    useState<Record<string, string>>({});

  const [feedback, setFeedback] =
    useState<Feedback | null>(null);

  const [streakResult, setStreakResult] =
    useState<StreakResult | null>(null);

  const [dailyExamType, setDailyExamType] =
    useState<string | null>(null);

  const [requestedExamType, setRequestedExamType] =
    useState<string | null>(null);

  const [submissionMode, setSubmissionMode] = useState<
    "feedback" | "next" | null
  >(null);

  const [optimisticAnsweredIds, setOptimisticAnsweredIds] =
    useState<string[]>([]);

  const answeredIds = useMemo(
    () => new Set(progress?.answeredQuestionIds || []),
    [progress]
  );

  const visibleAnsweredIds = useMemo(() => {
    const ids = new Set(answeredIds);

    optimisticAnsweredIds.forEach((id) => ids.add(id));

    return ids;
  }, [answeredIds, optimisticAnsweredIds]);

  const currentQuestion = useMemo(
    () =>
      questions.find(
        (question) => !visibleAnsweredIds.has(question.id)
      ) || null,
    [questions, visibleAnsweredIds]
  );

  const selectedAnswer = currentQuestion
    ? selectedAnswersByQuestion[currentQuestion.id] ?? null
    : null;

  const currentFeedback =
    feedback &&
    currentQuestion &&
    feedback.questionId === currentQuestion.id
      ? feedback
      : null;

  function setQuestionAnswer(
    questionId: string,
    optionKey: string
  ) {
    setSelectedAnswersByQuestion((previous) => ({
      ...previous,
      [questionId]: optionKey,
    }));
  }

  function clearQuestionAnswer(questionId: string) {
    setSelectedAnswersByQuestion((previous) => {
      if (!(questionId in previous)) {
        return previous;
      }

      const next = { ...previous };
      delete next[questionId];

      return next;
    });
  }

  async function loadDailySet() {
    setLoading(true);
    setLoadError(null);

    try {
      const response = await fetch("/api/daily-question", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result?.success) {
        throw new Error(
          result?.error ||
            "Bugünün soru seti yüklenemedi."
        );
      }

      setQuestions(result.questions || []);
      setProgress(result.progress || null);
      setDailyExamType(result.examType || null);
      setRequestedExamType(
        result.requestedExamType || null
      );
    } catch (error: any) {
      setLoadError(
        error?.message ||
          "Bugünün soru seti yüklenemedi."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDailySet();
  }, []);

  function commitVerifiedAnswer(
    questionId: string,
    isCorrect: boolean
  ) {
    setProgress((previous) => {
      if (
        !previous ||
        previous.answeredQuestionIds.includes(questionId)
      ) {
        return previous;
      }

      const answeredQuestionIds = [
        ...previous.answeredQuestionIds,
        questionId,
      ];

      const solvedCount =
        answeredQuestionIds.length;

      return {
        ...previous,
        solvedCount,
        correctCount:
          previous.correctCount +
          (isCorrect ? 1 : 0),
        completed:
          solvedCount >= previous.total,
        answeredQuestionIds,
      };
    });
  }

  async function submitAnswer(
    showFeedback = true
  ) {
    if (
      !currentQuestion ||
      !selectedAnswer ||
      submissionMode
    ) {
      return;
    }

    const questionId = currentQuestion.id;
    const answer = selectedAnswer;

    const isLastUnansweredQuestion =
      (progress?.solvedCount || 0) +
        optimisticAnsweredIds.length >=
      9;

    setSubmissionMode(
      showFeedback ? "feedback" : "next"
    );

    setLoadError(null);

    /*
     * "Sonraki Soru" akışında ilk 9 soruda ekran ağ turunu beklemez.
     * Soru geçici olarak tamamlandı kabul edilip bir sonraki soru anında açılır;
     * gerçek sonuç yalnız server doğrulaması geldikten sonra progress'e işlenir.
     * Son soruda sonuç ekranını erken açmamak için server cevabı beklenir.
     */
    const optimisticAdvance =
      !showFeedback &&
      !isLastUnansweredQuestion;

    if (optimisticAdvance) {
      setOptimisticAnsweredIds((previous) =>
        previous.includes(questionId)
          ? previous
          : [...previous, questionId]
      );

      clearQuestionAnswer(questionId);
      setFeedback(null);
      setSubmissionMode(null);
    }

    try {
      const response = await fetch(
        "/api/daily-question/verify",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            questionId,
            answer,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result?.success) {
        throw new Error(
          result?.error ||
            "Cevap kontrol edilemedi."
        );
      }

      if (
        result?.streak &&
        typeof result.streak === "object"
      ) {
        setStreakResult(
          result.streak as StreakResult
        );

        void refreshProfile();
      }

      const isCorrect =
        result.correct === true;

      if (showFeedback) {
        setFeedback({
          questionId,
          correct: isCorrect,
          correctAnswer: String(
            result.correctAnswer || ""
          ),
          explanation:
            result.explanation || null,
        });

        return;
      }

      commitVerifiedAnswer(
        questionId,
        isCorrect
      );

      setOptimisticAnsweredIds(
        (previous) =>
          previous.filter(
            (id) => id !== questionId
          )
      );

      if (!optimisticAdvance) {
        clearQuestionAnswer(questionId);
        setFeedback(null);
      }
    } catch (error: any) {
      setOptimisticAnsweredIds(
        (previous) =>
          previous.filter(
            (id) => id !== questionId
          )
      );

      setLoadError(
        error?.message ||
          "Cevap kaydedilirken hata oluştu."
      );
    } finally {
      if (!optimisticAdvance) {
        setSubmissionMode(null);
      }
    }
  }

  function goNext() {
    if (
      !currentQuestion ||
      !currentFeedback
    ) {
      return;
    }

    commitVerifiedAnswer(
      currentQuestion.id,
      currentFeedback.correct
    );

    clearQuestionAnswer(
      currentQuestion.id
    );

    setFeedback(null);
  }

  if (
    loading &&
    questions.length === 0
  ) {
    return (
      <div
        className="flex min-h-[60vh] items-center justify-center bg-[var(--ts-bg)]"
        role="status"
        aria-live="polite"
        aria-label="Bugünün 10 sorusu hazırlanıyor"
      >
        <div className="flex flex-col items-center gap-3 px-6 text-center">
          <div
            className="h-1 w-10 rounded-full bg-[var(--ts-brand)]"
            aria-hidden="true"
          />

          <span className="text-sm font-bold text-slate-500 dark:text-slate-400">
            Bugünün 10 sorusu hazırlanıyor...
          </span>
        </div>
      </div>
    );
  }

  const completed =
    progress?.completed === true;

  const solvedCount =
    progress?.solvedCount || 0;

  const visibleSolvedCount = Math.min(
    10,
    solvedCount +
      optimisticAnsweredIds.length
  );

  const correctCount =
    progress?.correctCount || 0;

  const streakDays = Number(
    streakResult?.streak_days || 0
  );

  const rewardCredits = Number(
    streakResult?.reward_credits || 0
  );

  return (
    <div className="min-h-screen bg-[var(--ts-bg)] px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 sm:pb-8">
      <div className="mx-auto max-w-3xl space-y-4 sm:space-y-5">
        <QuestionSolverHeader
          current={Math.min(
            visibleSolvedCount + 1,
            10
          )}
          total={10}
          progress={Math.min(
            (visibleSolvedCount / 10) * 100,
            100
          )}
          onBack={() =>
            router.push("/panel")
          }
          title="Günlük 10"
        />

        {loadError && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-bold text-red-700 dark:text-red-400">
            {loadError}
          </div>
        )}

        {completed ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-brand)]/25 bg-[var(--ts-brand)]/10 text-[var(--ts-brand)]">
              <CheckCircle2
                size={22}
                strokeWidth={1.75}
              />
            </div>

            <h2 className="mt-4 text-xl font-black text-slate-950 dark:text-white">
              Bugünün setini tamamladın
            </h2>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                {correctCount} Doğru
              </span>

              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {10 - correctCount}{" "}
                Gelişim Sorusu
              </span>
            </div>

            <p className="mx-auto mt-3 max-w-xl text-xs leading-5 text-slate-500 dark:text-slate-400">
              Yanlış çözdüğün{" "}
              {10 - correctCount} soru
              hata defterine eklendi;
              tekrar ederek netlerini
              artırabilirsin.
            </p>

            {streakDays > 0 && (
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/40">
                  <div className="flex items-center justify-center gap-2 text-slate-700 dark:text-slate-300">
                    <Flame
                      size={18}
                      strokeWidth={1.75}
                    />

                    <span className="text-sm font-black">
                      {streakDays} günlük seri
                    </span>
                  </div>

                  <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Günlük 10 serin devam
                    ediyor.
                  </p>
                </div>

                <div
                  className={`rounded-2xl border p-4 ${
                    rewardCredits > 0
                      ? "border-[var(--ts-brand)]/25 bg-[var(--ts-brand)]/10"
                      : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/40"
                  }`}
                >
                  <div
                    className={`flex items-center justify-center gap-2 ${
                      rewardCredits > 0
                        ? "text-[var(--ts-brand-strong)]"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Gift
                      size={18}
                      strokeWidth={1.75}
                    />

                    <span className="text-sm font-black">
                      {rewardCredits > 0
                        ? `+${rewardCredits} kredi kazandın`
                        : "Seri ödülüne ilerliyorsun"}
                    </span>
                  </div>

                  <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {rewardCredits > 0
                      ? "Kredilerin hesabına eklendi."
                      : "Serini sürdürerek ödül eşiklerine ulaş."}
                  </p>
                </div>
              </div>
            )}

            <Link
              href="/panel"
              className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-[#0F1117] shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
            >
              Panele Dön
              <ArrowRight size={16} />
            </Link>
          </div>
        ) : currentQuestion ? (
          <div className="exam-protected-content select-none pb-24 pt-2 sm:pb-8 sm:pt-3">
            <QuestionMetaBar
              examLabel={
                (
                  dailyExamType ??
                  requestedExamType
                ) === "DKAB"
                  ? "DKAB ÖABT"
                  : dailyExamType ??
                    requestedExamType
              }
              branchLabel={
                currentQuestion.subject
                  ? examBranchDisplayName(
                      dailyExamType ??
                        requestedExamType,
                      currentQuestion.subject
                    )
                  : null
              }
            />

            <QuestionTextContent
              text={
                currentQuestion.text
              }
            />

            <div className="mt-7">
              <QuestionOptions
                options={optionEntries(
                  currentQuestion.options
                ).map(
                  ([key, text]) => ({
                    key: key.toUpperCase(),
                    text,
                  })
                )}
                selectedKey={
                  selectedAnswer
                }
                correctKey={
                  currentFeedback?.correctAnswer ??
                  null
                }
                locked={Boolean(
                  currentFeedback
                )}
                onSelect={(key) =>
                  setQuestionAnswer(
                    currentQuestion.id,
                    key.toUpperCase()
                  )
                }
              />
            </div>

            {currentFeedback && (
              <div
                className={`mt-6 rounded-2xl border p-4 ${
                  currentFeedback.correct
                    ? "border-emerald-500/30 bg-emerald-500/10"
                    : "border-red-500/30 bg-red-500/10"
                }`}
              >
                <div
                  className={`flex items-center gap-2 text-sm font-black ${
                    currentFeedback.correct
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-red-700 dark:text-red-400"
                  }`}
                >
                  {currentFeedback.correct ? (
                    <CheckCircle2 size={18} />
                  ) : (
                    <XCircle size={18} />
                  )}

                  {currentFeedback.correct
                    ? "Doğru cevap"
                    : `Doğru cevap: ${currentFeedback.correctAnswer}`}
                </div>

                {currentFeedback.explanation && (
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {
                      currentFeedback.explanation
                    }
                  </p>
                )}
              </div>
            )}

            {!currentFeedback ? (
              <QuestionSolverFooter
                secondary={{
                  label:
                    submissionMode ===
                    "feedback"
                      ? "Kontrol ediliyor..."
                      : "Cevabı Gör",
                  onClick: () =>
                    submitAnswer(true),
                  disabled:
                    !selectedAnswer ||
                    Boolean(
                      submissionMode
                    ),
                }}
                primary={{
                  label:
                    submissionMode ===
                    "next"
                      ? "Kaydediliyor..."
                      : visibleSolvedCount >=
                          9
                        ? "Sonucu Gör"
                        : "Sonraki Soru",
                  onClick: () =>
                    submitAnswer(false),
                  disabled:
                    !selectedAnswer ||
                    Boolean(
                      submissionMode
                    ),
                  icon: ArrowRight,
                }}
              />
            ) : (
              <QuestionSolverFooter
                primary={{
                  label:
                    visibleSolvedCount >= 9
                      ? "Sonucu Gör"
                      : "Sonraki Soru",
                  onClick: goNext,
                  icon: ArrowRight,
                }}
              />
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
              Bugünün soru seti
              görüntülenemedi.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}