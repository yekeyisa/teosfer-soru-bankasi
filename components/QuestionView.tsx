"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";

import QuestionTextContent from "@/components/tests/QuestionTextContent";

export type QuestionViewOption = {
  key: string;
  text: string;
};

export type QuestionViewFeedback = {
  correctAnswer?: string | null;
  isCorrect?: boolean | null;
  explanation?: string | null;
};

type QuestionViewProps = {
  text: string;
  options: readonly QuestionViewOption[];
  questionLabel?: string;
  subject?: string | null;
  selectedAnswer?: string | null;
  feedback?: QuestionViewFeedback | null;
  busy?: boolean;
  onSelect?: (key: string) => void | Promise<void>;
  onPrevious?: () => void;
  onNext?: () => void;
  onConfirm?: () => void;
  confirmLabel?: string;
  nextLabel?: string;
  previousDisabled?: boolean;
};

export default function QuestionView({
  text,
  options,
  questionLabel,
  subject,
  selectedAnswer = null,
  feedback = null,
  busy = false,
  onSelect,
  onPrevious,
  onNext,
  onConfirm,
  confirmLabel = "Cevabı Onayla",
  nextLabel = "Sonraki Soru",
  previousDisabled = false,
}: QuestionViewProps) {
  const [optimisticAnswer, setOptimisticAnswer] = useState<string | null>(selectedAnswer);

  const [answerSource, setAnswerSource] = useState({ selectedAnswer, text });
  if (answerSource.selectedAnswer !== selectedAnswer || answerSource.text !== text) {
    setAnswerSource({ selectedAnswer, text });
    setOptimisticAnswer(selectedAnswer);
  }

  const selectOption = (key: string) => {
    if (feedback) return;
    setOptimisticAnswer(key);
    void onSelect?.(key);
  };

  return (
    <section className="relative rounded-[26px] border border-slate-200 bg-white p-4 pb-28 shadow-[0_18px_46px_-34px_rgba(15,23,42,0.42)] dark:border-white/[0.08] dark:bg-[#0d141f] sm:p-6 sm:pb-6">
      {(questionLabel || subject) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            {questionLabel && <p className="text-[10px] font-black uppercase tracking-[0.15em] text-[#9F8145] dark:text-[#D8BD7C]">{questionLabel}</p>}
            {subject && <p className="mt-1 text-xs font-bold text-slate-500 dark:text-slate-400">{subject}</p>}
          </div>
        </div>
      )}

      <QuestionTextContent text={text} options={options} />

      <div className="mt-5 space-y-2.5">
        {options.map((option) => {
          const selected = optimisticAnswer === option.key;
          const correct = Boolean(feedback?.correctAnswer && feedback.correctAnswer.toUpperCase() === option.key.toUpperCase());
          const wrongSelected = Boolean(feedback && selected && !correct);

          const stateClass = correct
            ? "border-emerald-500/45 bg-emerald-500/[0.08]"
            : wrongSelected
              ? "border-rose-500/45 bg-rose-500/[0.07]"
              : selected
                ? "border-[#C1A15D] bg-[#C1A15D]/10 shadow-[0_8px_22px_-18px_rgba(193,161,93,0.9)]"
                : "border-slate-200 bg-white hover:border-[#C1A15D]/55 hover:bg-[#b0914d]/[0.035] dark:border-white/[0.09] dark:bg-white/[0.02]";

          return (
            <button
              key={option.key}
              type="button"
              disabled={Boolean(feedback)}
              onClick={() => selectOption(option.key)}
              className={`flex min-h-14 w-full items-start gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${stateClass}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-current/20 text-xs font-black text-slate-700 dark:text-slate-200">
                {option.key}
              </span>
              <span className="pt-1 text-[15px] font-semibold leading-6 text-slate-700 dark:text-slate-200">{option.text}</span>
            </button>
          );
        })}
      </div>

      {feedback?.explanation && (
        <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium leading-6 text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.025] dark:text-slate-300">
          {feedback.explanation}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-slate-200 bg-white/96 p-3 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#0F1117]/96 md:static md:mt-6 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <div className="mx-auto flex max-w-5xl items-center gap-2">
          {onPrevious && (
            <button
              type="button"
              onClick={onPrevious}
              disabled={previousDisabled || busy}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.10] dark:text-slate-300 dark:hover:bg-white/[0.04]"
            >
              <ArrowLeft size={16} /> <span className="hidden sm:inline">Önceki</span>
            </button>
          )}

          {!feedback && onConfirm && (
            <button
              type="button"
              onClick={onConfirm}
              disabled={!optimisticAnswer || busy}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#C1A15D] px-4 text-sm font-black text-[#0F1117] transition hover:bg-[#b0914d] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busy ? <Loader2 size={17} className="animate-spin" /> : <CheckCircle2 size={17} />}
              {confirmLabel}
            </button>
          )}

          {feedback && onNext && (
            <button
              type="button"
              onClick={onNext}
              disabled={busy}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F1117] px-4 text-sm font-black text-white transition hover:bg-slate-800 disabled:opacity-45 dark:bg-[#C1A15D] dark:text-[#0F1117] dark:hover:bg-[#b0914d]"
            >
              {nextLabel} <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
