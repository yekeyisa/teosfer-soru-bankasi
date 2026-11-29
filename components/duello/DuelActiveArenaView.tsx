"use client";

import React from "react";
import { ArrowLeft, Check, Clock3, Loader2, X, Zap } from "lucide-react";

import QuestionTextContent from "@/components/tests/QuestionTextContent";
import {
  type DuelQuestion,
  type FeedbackState,
  POINT_PER_CORRECT,
} from "@/lib/duello/duelTypesAndNormalizers";

type Props = {
  questionNumber: number;
  totalQuestions: number;
  progress: number;
  timeLeft: number;
  currentQuestion: DuelQuestion | null;
  selectedOption: string | null;
  isAnswered: boolean;
  waitingForOpponent: boolean;
  answerLoading: boolean;
  feedback: FeedbackState | null;
  correctStreak: number;
  scoreBurst: boolean;
  userScore: number;
  opponentScore: number;
  scoreDifference: number;
  currentPlayerName: string;
  opponentPlayerName: string;
  error: string;
  onForfeit: () => void;
  onSelectOption: (key: string) => void;
};

export default function DuelActiveArenaView({
  questionNumber,
  totalQuestions,
  progress,
  timeLeft,
  currentQuestion,
  selectedOption,
  isAnswered,
  waitingForOpponent,
  answerLoading,
  feedback,
  correctStreak,
  scoreBurst,
  userScore,
  opponentScore,
  scoreDifference,
  currentPlayerName,
  opponentPlayerName,
  error,
  onForfeit,
  onSelectOption,
}: Props) {
  const optionEntries = Object.entries(currentQuestion?.options ?? {});

  const scoreTotal = userScore + opponentScore;
  const userScoreShare =
    scoreTotal > 0 ? Math.min(95, Math.max(5, (userScore / scoreTotal) * 100)) : 50;
  const opponentScoreShare = 100 - userScoreShare;

  const playerInitial =
    currentPlayerName.trim().charAt(0).toLocaleUpperCase("tr-TR") || "S";
  const opponentInitial =
    opponentPlayerName.trim().charAt(0).toLocaleUpperCase("tr-TR") || "R";

  return (
    <main className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
      <div className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6">
        <header className="sticky top-0 z-30 -mx-4 bg-[var(--ts-bg)]/95 px-4 pb-3 pt-1 backdrop-blur-xl sm:-mx-6 sm:px-6">
          <div className="flex h-[52px] items-center gap-3">
            <button
              type="button"
              onClick={onForfeit}
              disabled={answerLoading}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#0E467C] transition-colors hover:bg-[#EDF4FC] disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-100 dark:hover:bg-white/[0.05]"
              aria-label="Düellodan ayrıl"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={1.8} />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <h1 className="truncate text-[15px] font-bold tracking-[-0.015em] text-[var(--ts-text)]">
                Soru {questionNumber} / {totalQuestions}
              </h1>
            </div>

            <div
              className={[
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-bold tabular-nums",
                timeLeft <= 5
                  ? "bg-rose-50 text-[#C85C5C] dark:bg-rose-500/[0.08]"
                  : "bg-[#EDF4FC] text-[#0E5A86] dark:bg-white/[0.05] dark:text-[#BFEAF2]",
              ].join(" ")}
              aria-label={`Kalan süre ${timeLeft} saniye`}
            >
              <Clock3 className="h-4 w-4" strokeWidth={1.8} />
              <span>{timeLeft} sn</span>
            </div>
          </div>

          <div className="h-[3px] overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-[#168BC7] transition-[width] duration-200 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </header>

        <section className="relative mt-4 overflow-hidden rounded-[16px] bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] px-3.5 py-3 text-white shadow-[0_12px_28px_-24px_rgba(9,58,102,0.72)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-white/[0.08] blur-xl"
          />

          <div className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.12] text-[11px] font-extrabold text-white">
                {playerInitial}
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-medium leading-none text-[#C7E4EF]">
                  Sen
                </p>
                <p className="mt-1 text-[14px] font-extrabold leading-none tabular-nums text-white">
                  {userScore}
                </p>
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex items-center justify-center">
                <span className="text-[11px] font-bold tabular-nums text-white/[0.62]">
                  {scoreDifference === 0
                    ? "Eşit"
                    : `Fark ${scoreDifference > 0 ? "+" : ""}${scoreDifference}`}
                </span>
              </div>

              <div className="mt-1.5 flex h-1 overflow-hidden rounded-full bg-white/[0.12]">
                <div
                  className="h-full bg-[#2EA9E4] transition-[width] duration-150 ease-out"
                  style={{ width: `${userScoreShare}%` }}
                />
                <div
                  className="h-full bg-[#74D3D6] transition-[width] duration-150 ease-out"
                  style={{ width: `${opponentScoreShare}%` }}
                />
              </div>
            </div>

            <div className="flex min-w-0 items-center justify-end gap-2 text-right">
              <div className="min-w-0">
                <div className="flex items-center justify-end gap-1">
                  <p className="max-w-[92px] truncate text-[11px] font-medium leading-none text-[#D8EEF4] sm:max-w-[150px]">
                    {opponentPlayerName}
                  </p>
                </div>

                <p className="mt-1 text-[14px] font-extrabold leading-none tabular-nums text-[#7DD8E1]">
                  {opponentScore}
                </p>
              </div>

              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.10] text-[11px] font-extrabold text-[#BFEAF2]">
                {opponentInitial}
              </div>
            </div>
          </div>
        </section>

        <section className="pt-5">
          <div className="px-1">
            <QuestionTextContent
              text={currentQuestion?.text ?? "Soru yükleniyor..."}
              options={currentQuestion?.options}
              compact
            />
          </div>

          <div className="mt-6 grid gap-3">
            {optionEntries.map(([key, value]) => {
              const selected = selectedOption === key;

              return (
                <button
                  key={key}
                  type="button"
                  disabled={isAnswered || answerLoading || waitingForOpponent}
                  onClick={() => onSelectOption(key)}
                  className={[
                    "group relative flex min-h-[58px] w-full items-start gap-3 rounded-[16px] border px-3.5 py-3.5 text-left transition-[border-color,background-color,transform] duration-150 ease-in-out active:scale-[0.99]",
                    selected && feedback?.type === "correct"
                      ? "border-[#10B981] bg-[#ECFDF5] dark:bg-emerald-500/[0.08]"
                      : selected && feedback?.type === "wrong"
                        ? "border-[#D98282] bg-[#FFF4F3] dark:bg-rose-500/[0.08]"
                        : selected
                          ? "border-[#2EA9E4] bg-[#EEF8FD] dark:bg-[#168BC7]/10"
                          : "border-[var(--ts-border)] bg-[var(--ts-surface)] hover:border-[#7DB9D8] dark:hover:border-[#5A879C]",
                    isAnswered || waitingForOpponent
                      ? "cursor-default"
                      : "cursor-pointer",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "mt-0.5 flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[14px] font-bold leading-none transition-colors duration-150",
                      selected && feedback?.type === "correct"
                        ? "bg-[#059669] text-white"
                        : selected && feedback?.type === "wrong"
                          ? "bg-[#C85C5C] text-white"
                          : selected
                            ? "bg-[#0E467C] text-white"
                            : "bg-[var(--ts-surface-soft)] text-slate-700 dark:text-slate-300",
                    ].join(" ")}
                  >
                    {key}
                  </span>

                  <span className="min-w-0 flex-1 pt-1 text-[14px] font-medium leading-[1.38] text-slate-800 min-[390px]:text-[15px] dark:text-slate-100">
                    {value}
                  </span>

                  {selected && feedback?.type === "correct" ? (
                    <Check
                      className="mt-2 h-4 w-4 shrink-0 text-[#059669]"
                      strokeWidth={2}
                    />
                  ) : selected && feedback?.type === "wrong" ? (
                    <X
                      className="mt-2 h-4 w-4 shrink-0 text-[#C85C5C]"
                      strokeWidth={2}
                    />
                  ) : null}

                  {selected && feedback?.type === "correct" && scoreBurst ? (
                    <span className="pointer-events-none absolute -right-1 -top-3 z-20 rounded-full bg-[#059669] px-2 py-1 text-[11px] font-bold text-white shadow-sm">
                      +{POINT_PER_CORRECT}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {feedback ? (
            <div
              className={[
                "mt-4 flex min-h-10 items-center gap-2.5 rounded-xl border px-3 py-2.5",
                feedback.type === "correct"
                  ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/[0.05]"
                  : feedback.type === "timeout"
                    ? "border-[#7DB9D8] bg-[#EEF8FD] dark:border-[#168BC7]/20 dark:bg-[#168BC7]/[0.06]"
                    : "border-[#E3A2A2] bg-[#FFF4F3] dark:border-rose-500/20 dark:bg-rose-500/[0.05]",
              ].join(" ")}
            >
              {waitingForOpponent ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#168BC7]" />
              ) : feedback.type === "correct" ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
              ) : feedback.type === "timeout" ? (
                <Clock3 className="h-3.5 w-3.5 shrink-0 text-[#0E5A86]" />
              ) : (
                <X className="h-3.5 w-3.5 shrink-0 text-[#C85C5C]" />
              )}

              <p className="min-w-0 flex-1 text-[11px] font-semibold leading-4 text-[var(--ts-text-secondary)]">
                {waitingForOpponent
                  ? "Cevabın kilitlendi. Rakip bekleniyor..."
                  : `${feedback.title} · ${feedback.text}`}
              </p>

              {feedback.type === "correct" && correctStreak >= 2 ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-[#D97706] dark:bg-amber-400/[0.06] dark:text-amber-300">
                  <Zap className="h-3 w-3" />
                  {correctStreak}
                </span>
              ) : null}
            </div>
          ) : waitingForOpponent ? (
            <div className="mt-4 flex min-h-10 items-center gap-2.5 rounded-xl border border-[#B9D8E8] bg-[#EEF8FD] px-3 py-2.5 dark:border-[#168BC7]/20 dark:bg-[#168BC7]/[0.06]">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#168BC7]" />
              <p className="text-[11px] font-semibold text-[var(--ts-text-secondary)]">
                Cevabın kilitlendi. Rakip bekleniyor...
              </p>
            </div>
          ) : null}

          <div className="mt-5 border-t border-[var(--ts-border)] pt-3 text-center">
            <p className="text-[11px] font-medium text-[var(--ts-text-secondary)]">
              Her doğru cevap +{POINT_PER_CORRECT} puan
            </p>
          </div>
        </section>
      </div>

      {error ? (
        <div className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-24px)] max-w-md -translate-x-1/2 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 py-3 shadow-xl">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF4F3] dark:bg-rose-500/[0.08]">
              <X className="h-4 w-4 text-[#C85C5C]" />
            </div>

            <div className="min-w-0">
              <p className="text-sm font-bold">İşlem başarısız</p>
              <p className="mt-0.5 text-xs leading-5 text-[var(--ts-text-secondary)]">
                {error}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
