"use client";

import { getErrorDetails } from "@/lib/error-details";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  acknowledgeDailyAnswer,
  enqueueDailyAnswer,
  istanbulDay,
  readDailyQueue,
  writeDailyQueue,
  type PendingDailyAnswer,
} from "@/lib/daily-10-pending";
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
  const { user, refreshProfile } = useAuth();
  const userId = user?.id;
  const refreshProfileRef = useRef(refreshProfile);
  useEffect(() => {
    refreshProfileRef.current = refreshProfile;
  }, [refreshProfile]);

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

  const [dayDate, setDayDate] = useState<string | null>(null);
  const [pendingAnswers, setPendingAnswers] = useState<PendingDailyAnswer[]>([]);
  const [feedbackQuestionId, setFeedbackQuestionId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const busyRef = useRef(false);
  const submittingRef = useRef(false);
  const runRef = useRef<(item?: PendingDailyAnswer) => Promise<void>>(async () => {});
  const dayRef = useRef<string | null>(null);

  const answeredIds = useMemo(
    () =>
      new Set([
        ...(progress?.answeredQuestionIds || []),
        ...pendingAnswers
          .filter((item) => item.dayDate === dayDate)
          .map((item) => item.questionId),
      ]),
    [progress, pendingAnswers, dayDate]
  );

  const currentQuestion = useMemo(
    () =>
      (feedback || feedbackQuestionId
        ? questions.find(
            (question) =>
              question.id === (feedback?.questionId ?? feedbackQuestionId)
          )
        : null) ||
      questions.find((question) => !answeredIds.has(question.id)) ||
      null,
    [questions, answeredIds, feedback, feedbackQuestionId]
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

  const setQuestionAnswer = useCallback((
    questionId: string,
    optionKey: string
  ) => {
    setSelectedAnswersByQuestion((previous) => ({
      ...previous,
      [questionId]: optionKey,
    }));
  }, []);

  const clearQuestionAnswer = useCallback((questionId: string) => {
    setSelectedAnswersByQuestion((previous) => {
      if (!(questionId in previous)) {
        return previous;
      }

      const next = { ...previous };
      delete next[questionId];

      return next;
    });
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let refreshNeeded = true;
    let controller: AbortController | null = null;
    let retryTimer: number | null = null;
    let retryDelay = 2000;
    dayRef.current = null;
    busyRef.current = false;
    submittingRef.current = false;

    async function request(url: string, init: RequestInit = {}) {
      const currentController = new AbortController();
      controller = currentController;
      const timer = window.setTimeout(() => currentController.abort(), 20000);
      try {
        const response = await fetch(url, {
          ...init,
          cache: "no-store",
          signal: currentController.signal,
        });
        const result = await response.json();
        if (!response.ok || !result?.success) {
          const error = new Error(
            result?.error || "İşlem tamamlanamadı. Tekrar deneyin."
          );
          Object.assign(error, { status: response.status });
          throw error;
        }
        return result;
      } finally {
        window.clearTimeout(timer);
        if (controller === currentController) controller = null;
      }
    }

    function validatedSet(result: {
      dayDate?: string;
      userId?: string;
      questions?: DailyQuestion[];
      progress?: DailyProgress;
      examType?: string;
      requestedExamType?: string;
    }) {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(result.dayDate || "") ||
        result.userId !== userId ||
        !Array.isArray(result.questions) ||
        result.questions.length !== 10 ||
        !result.progress ||
        !Array.isArray(result.progress.answeredQuestionIds)
      ) {
        throw new Error("Günlük set doğrulanamadı. Sayfayı yeniden yükleyin.");
      }
      const changedDay =
        dayRef.current !== null && dayRef.current !== result.dayDate;
      dayRef.current = result.dayDate!;
      setDayDate(result.dayDate!);
      setQuestions(result.questions);
      setProgress(result.progress);
      setDailyExamType(result.examType ?? null);
      setRequestedExamType(result.requestedExamType ?? null);
      if (changedDay) {
        setFeedback(null);
        setFeedbackQuestionId(null);
        setSubmissionMode(null);
        submittingRef.current = false;
        setSelectedAnswersByQuestion({});
        setStreakResult(null);
        setNotice("Yeni gün başladı. Bugünün Günlük 10 seti yüklendi.");
      }
      const queue = readDailyQueue(window.localStorage, userId!);
      const current = queue.filter((item) => item.dayDate === result.dayDate);
      if (current.length !== queue.length) {
        writeDailyQueue(window.localStorage, userId!, current);
        setNotice("Yeni gün başladı. Önceki günün cevapları bugünün setine gönderilmedi.");
      }
      setPendingAnswers(current);
      return result as Required<
        Pick<typeof result, "dayDate" | "questions" | "progress">
      >;
    }

    async function run() {
      if (!active || busyRef.current) return;
      busyRef.current = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      retryTimer = null;
      setLoadError(null);
      try {
        if (refreshNeeded || dayRef.current !== istanbulDay()) {
          const loaded = await request("/api/daily-question");
          if (!active) return;
          validatedSet(loaded);
          refreshNeeded = false;
        }
        while (active) {
          const queue = readDailyQueue(window.localStorage, userId!);
          setPendingAnswers(queue);
          const item = queue[0];
          if (!item) break;
          if (
            item.dayDate !== dayRef.current ||
            item.dayDate !== istanbulDay()
          ) {
            refreshNeeded = true;
            const loaded = await request("/api/daily-question");
            if (!active) return;
            validatedSet(loaded);
            refreshNeeded = false;
            continue;
          }
          const verification = await request("/api/daily-question/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              questionId: item.questionId,
              answer: item.answer,
              dayDate: item.dayDate,
              userId: item.userId,
            }),
          });
          if (!active) return;
          if (
            typeof verification.correct !== "boolean" ||
            !/^[A-E]$/.test(String(verification.correctAnswer || ""))
          ) {
            throw new Error("Cevap sonucu doğrulanamadı. Tekrar deneyin.");
          }
          const remaining = acknowledgeDailyAnswer(
            window.localStorage,
            item
          );
          setPendingAnswers(remaining);
          setProgress((previous) => {
            if (
              !previous ||
              previous.answeredQuestionIds.includes(item.questionId)
            )
              return previous;
            const ids = [...previous.answeredQuestionIds, item.questionId];
            return {
              ...previous,
              answeredQuestionIds: ids,
              solvedCount: ids.length,
              correctCount:
                previous.correctCount + (verification.correct ? 1 : 0),
              completed: false,
            };
          });
          if (
            verification.streak &&
            typeof verification.streak === "object"
          ) {
            setStreakResult(verification.streak as StreakResult);
            void refreshProfileRef.current();
          }
          if (item.showFeedback) {
            setFeedback({
              questionId: item.questionId,
              correct: verification.correct,
              correctAnswer: String(verification.correctAnswer),
              explanation: verification.explanation || null,
            });
            setFeedbackQuestionId(null);
            setSubmissionMode(null);
            submittingRef.current = false;
          } else {
            clearQuestionAnswer(item.questionId);
          }
          if (
            remaining.length === 0 &&
            verification.progress?.completed === true
          ) {
            const updated = await request("/api/daily-question");
            if (!active) return;
            validatedSet(updated);
          }
        }
        retryDelay = 2000;
      } catch (errorValue: unknown) {
        if (!active) return;
        const status =
          errorValue &&
          typeof errorValue === "object" &&
          "status" in errorValue
            ? Number(errorValue.status)
            : 0;
        setLoadError(
          getErrorDetails(errorValue).message ||
            "Bağlantı kurulamadı. Tekrar deneyin."
        );
        refreshNeeded = true;
        if (!status || status === 429 || status >= 500) {
          retryTimer = window.setTimeout(() => void run(), retryDelay);
          retryDelay = Math.min(retryDelay * 2, 30000);
        }
      } finally {
        if (active) {
          busyRef.current = false;
          setLoading(false);
        }
      }
    }

    runRef.current = run;
    const start = window.setTimeout(() => {
      setQuestions([]);
      setProgress(null);
      setFeedback(null);
      setFeedbackQuestionId(null);
      setSubmissionMode(null);
      setSelectedAnswersByQuestion({});
      setPendingAnswers([]);
      setStreakResult(null);
      setLoading(true);
      void run();
    }, 0);
    const resume = () => {
      if (document.visibilityState === "visible") {
        refreshNeeded = true;
        void run();
      }
    };
    const checkDay = () => {
      if (
        dayRef.current &&
        dayRef.current !== istanbulDay() &&
        !busyRef.current
      )
        void run();
    };
    window.addEventListener("online", resume);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    const clock = window.setInterval(checkDay, 15000);
    return () => {
      active = false;
      controller?.abort();
      window.clearTimeout(start);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      window.clearInterval(clock);
      window.removeEventListener("online", resume);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
      runRef.current = async () => {};
    };
  }, [userId, clearQuestionAnswer]);

  function submitAnswer(showFeedback = true) {
    if (
      !userId ||
      !dayDate ||
      !currentQuestion ||
      !selectedAnswer ||
      submittingRef.current ||
      feedback
    )
      return;
    const item: PendingDailyAnswer = {
      userId,
      dayDate,
      questionId: currentQuestion.id,
      answer: selectedAnswer,
      showFeedback,
    };
    try {
      const queue = enqueueDailyAnswer(window.localStorage, item);
      setPendingAnswers(queue);
      if (showFeedback) {
        submittingRef.current = true;
        setSubmissionMode("feedback");
        setFeedbackQuestionId(item.questionId);
      }
      void runRef.current();
    } catch (errorValue: unknown) {
      setLoadError(
        getErrorDetails(errorValue).message ||
          "Cevap kaydedilemedi. Tekrar deneyin."
      );
    }
  }

  function goNext() {
    if (!currentFeedback) return;
    clearQuestionAnswer(currentFeedback.questionId);
    setFeedback(null);
  }

  if (loading && questions.length === 0) {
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

  const isAllAnswered = answeredIds.size >= 10 && questions.length > 0;

  const completed =
    (progress?.completed === true || isAllAnswered) &&
    pendingAnswers.length === 0 &&
    !feedback &&
    !feedbackQuestionId;

  const solvedCount = answeredIds.size;

  const visibleSolvedCount = Math.max(
    0,
    solvedCount - (currentFeedback || feedbackQuestionId ? 1 : 0)
  );

  const correctCount = progress?.correctCount || 0;

  const streakDays = Number(streakResult?.streak_days || 0);

  const rewardCredits = Number(streakResult?.reward_credits || 0);

  return (
    <div className="min-h-screen bg-[var(--ts-bg)] px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 sm:pb-8">
      <div className="mx-auto max-w-3xl space-y-4 sm:space-y-5">
        <QuestionSolverHeader
          current={Math.min(visibleSolvedCount + 1, 10)}
          total={10}
          progress={Math.min((visibleSolvedCount / 10) * 100, 100)}
          onBack={() => router.push("/panel")}
          title="Günlük 10"
        />

        {loadError && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-bold text-red-700 dark:text-red-400">
            {loadError}
            <button
              type="button"
              className="ml-3 rounded-lg border border-current px-3 py-2 disabled:opacity-50"
              onClick={() => void runRef.current()}
            >
              Tekrar Dene
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="flex items-center justify-between rounded-xl bg-blue-50 p-3 text-sm text-blue-900"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="ml-2 font-bold text-blue-700 hover:text-blue-900"
              aria-label="Bildirimi kapat"
            >
              ✕
            </button>
          </div>
        )}

        {completed ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-brand)]/25 bg-[var(--ts-brand)]/10 text-[var(--ts-brand)]">
              <CheckCircle2 size={22} strokeWidth={1.75} />
            </div>

            <h2 className="mt-4 text-xl font-black text-slate-950 dark:text-white">
              Bugünün setini tamamladın
            </h2>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                {correctCount} Doğru
              </span>

              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {Math.max(0, 10 - correctCount)} Gelişim Sorusu
              </span>
            </div>

            <p className="mx-auto mt-3 max-w-xl text-xs leading-5 text-slate-500 dark:text-slate-400">
              Yanlış çözdüğün {Math.max(0, 10 - correctCount)} soru hata
              defterine eklendi; tekrar ederek netlerini artırabilirsin.
            </p>

            {streakDays > 0 && (
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/40">
                  <div className="flex items-center justify-center gap-2 text-slate-700 dark:text-slate-300">
                    <Flame size={18} strokeWidth={1.75} />

                    <span className="text-sm font-black">
                      {streakDays} günlük seri
                    </span>
                  </div>

                  <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Günlük 10 serin devam ediyor.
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
                    <Gift size={18} strokeWidth={1.75} />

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
                (dailyExamType ?? requestedExamType) === "DKAB"
                  ? "DKAB ÖABT"
                  : dailyExamType ?? requestedExamType
              }
              branchLabel={
                currentQuestion.subject
                  ? examBranchDisplayName(
                      dailyExamType ?? requestedExamType,
                      currentQuestion.subject
                    )
                  : null
              }
            />

            <QuestionTextContent text={currentQuestion.text} />

            <div className="mt-7">
              <QuestionOptions
                options={optionEntries(currentQuestion.options).map(
                  ([key, text]) => ({
                    key: key.toUpperCase(),
                    text,
                  })
                )}
                selectedKey={selectedAnswer}
                correctKey={currentFeedback?.correctAnswer ?? null}
                locked={Boolean(currentFeedback || submissionMode)}
                onSelect={(key) =>
                  setQuestionAnswer(currentQuestion.id, key.toUpperCase())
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
                    {currentFeedback.explanation}
                  </p>
                )}
              </div>
            )}

            {!currentFeedback ? (
              <QuestionSolverFooter
                secondary={{
                  label: "Cevabı Gör",
                  onClick: () => submitAnswer(true),
                  disabled:
                    !selectedAnswer || Boolean(submissionMode),
                }}
                primary={{
                  label:
                    visibleSolvedCount >= 9 ? "Sonucu Gör" : "Sonraki Soru",
                  onClick: () => submitAnswer(false),
                  disabled:
                    !selectedAnswer || Boolean(submissionMode),
                  icon: ArrowRight,
                }}
              />
            ) : (
              <QuestionSolverFooter
                primary={{
                  label:
                    visibleSolvedCount >= 9 ? "Sonucu Gör" : "Sonraki Soru",
                  onClick: goNext,
                  icon: ArrowRight,
                }}
              />
            )}
          </div>
        ) : questions.length > 0 ? (
          <div
            role="status"
            className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900/60"
          >
            <div className="mx-auto mb-3 h-1 w-10 animate-pulse rounded-full bg-[var(--ts-brand)]" />
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
              Sonuçlar hazırlanıyor...
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
              Bugünün soru seti görüntülenemedi.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}