"use client";

import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  ListFilter,
} from "lucide-react";

import CompletedResultInsights from "@/components/tests/CompletedResultInsights";
import QuestionTextContent from "@/components/tests/QuestionTextContent";
import SolutionTextContent from "@/components/tests/SolutionTextContent";
import {
  type Question,
  type ReviewCounts,
  type ReviewFilter,
  type TestSession,
  formatTime,
  getReviewAnswerState,
  matchesReviewFilter,
  normalizeExamType,
  normalizeOptions,
} from "@/lib/exam-session/examSessionTypes";

type Props = {
  testSession: TestSession;
  testTitle: string;
  questions: Question[];
  backHref: string;
  backLabel: string;
  isBranchMock: boolean;
  markedQuestions: Record<string, boolean>;
  reviewFilter: ReviewFilter;
  setReviewFilter: React.Dispatch<React.SetStateAction<ReviewFilter>>;
  reviewCounts: ReviewCounts;
  activeReviewCount: number;
  filteredReviewQuestions: Question[];
  selectedReviewQuestionId: string | null;
  setSelectedReviewQuestionId: React.Dispatch<
    React.SetStateAction<string | null>
  >;
  selectedReviewQuestion: Question | null;
  selectedFilteredIndex: number;
  reviewExplanationOpen: Record<string, boolean>;
  setReviewExplanationOpen: React.Dispatch<
    React.SetStateAction<Record<string, boolean>>
  >;
};

export default function ExamSessionCompletedView({
  testSession,
  testTitle,
  questions,
  backHref,
  backLabel,
  isBranchMock,
  markedQuestions,
  reviewFilter,
  setReviewFilter,
  reviewCounts,
  activeReviewCount,
  filteredReviewQuestions,
  selectedReviewQuestionId,
  setSelectedReviewQuestionId,
  selectedReviewQuestion,
  selectedFilteredIndex,
  reviewExplanationOpen,
  setReviewExplanationOpen,
}: Props) {
  const completedRawNet = Number(testSession.net_score ?? 0);
  const completedDisplayNet = Math.max(
    0,
    Number.isFinite(completedRawNet) ? completedRawNet : 0
  ).toFixed(2);
  const completedNeedsReview =
    Number.isFinite(completedRawNet) && completedRawNet < 0;

  const completedDurationSeconds =
    typeof testSession.time_spent_seconds === "number" &&
    testSession.time_spent_seconds > 0
      ? Math.floor(testSession.time_spent_seconds)
      : null;

  return (
    <div className="exam-protected-content min-h-screen select-none bg-[var(--ts-bg)] px-4 py-10 [&_input]:select-text [&_select]:select-text [&_textarea]:select-text [&_[contenteditable]]:select-text">
      <div className="mx-auto max-w-5xl space-y-6">
        <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-white/10 dark:bg-slate-900">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
            <CheckCircle2 size={24} strokeWidth={1.75} />
          </div>

          <div className="mt-5 text-xs font-black uppercase tracking-[0.18em] text-slate-400">
            {normalizeExamType(testSession.exam_type) === "DKAB"
              ? "DKAB ÖABT"
              : normalizeExamType(testSession.exam_type)}
          </div>

          <h1 className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {testTitle} tamamlandı
          </h1>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {testSession.correct_count ?? 0}
              </div>
              <div className="mt-1 text-xs font-bold text-slate-400">Doğru</div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
              <div className="text-2xl font-black text-red-600 dark:text-red-400">
                {testSession.wrong_count ?? 0}
              </div>
              <div className="mt-1 text-xs font-bold text-slate-400">Yanlış</div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
              <div className="text-2xl font-black text-slate-600 dark:text-slate-300">
                {testSession.empty_count ?? 0}
              </div>
              <div className="mt-1 text-xs font-bold text-slate-400">Boş</div>
            </div>
          </div>

          <div
            className={[
              "mt-5 grid gap-3",
              completedDurationSeconds !== null
                ? "sm:grid-cols-2"
                : "mx-auto max-w-sm grid-cols-1",
            ].join(" ")}
          >
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
              <div className="text-xl font-black tabular-nums text-slate-900 dark:text-white">
                {completedDisplayNet}
              </div>
              <div className="mt-1 text-xs font-bold text-slate-400">Net</div>
            </div>

            {completedDurationSeconds !== null ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
                <div className="text-xl font-black tabular-nums text-slate-900 dark:text-white">
                  {formatTime(completedDurationSeconds)}
                </div>
                <div className="mt-1 text-xs font-bold text-slate-400">Süre</div>
              </div>
            ) : null}
          </div>

          {completedNeedsReview ? (
            <div className="mt-3 flex justify-center">
              <span className="inline-flex items-center rounded-full border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] px-3 py-1.5 text-xs font-bold text-[var(--ts-brand)]">
                İncele &amp; Analiz Et
              </span>
            </div>
          ) : null}
        </section>

        <CompletedResultInsights
          questions={questions}
          examType={testSession.exam_type}
          returnHref={backHref}
          returnLabel={backLabel}
        />

        <section className="overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-[var(--ts-shadow)]">
          <div className="border-b border-slate-200 px-4 py-4 dark:border-white/10 sm:px-6">
            <div className="flex items-center gap-2">
              <ListFilter size={18} className="text-[var(--ts-brand)]" />
              <h2 className="text-[18px] font-black tracking-[-0.02em] text-slate-900 dark:text-white">
                Soru İncelemesi
              </h2>
            </div>

            <p className="mt-1 text-[13px] font-medium leading-5 text-slate-500 dark:text-slate-400">
              Cevaplarını, doğru seçenekleri ve açıklamaları soru soru incele.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  ["all", `Tümü ${questions.length}`, questions.length],
                  ["wrong", `Yanlış ${reviewCounts.wrong}`, reviewCounts.wrong],
                  ["empty", `Boş ${reviewCounts.empty}`, reviewCounts.empty],
                  [
                    "correct",
                    `Doğru ${reviewCounts.correct}`,
                    reviewCounts.correct,
                  ],
                  [
                    "marked",
                    `İşaretli ${reviewCounts.marked}`,
                    reviewCounts.marked,
                  ],
                ] as Array<[ReviewFilter, string, number]>
              ).map(([value, label, count]) => {
                const disabled = count === 0;
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const nextSelected =
                        questions.find((item) =>
                          matchesReviewFilter(item, value, markedQuestions)
                        ) ?? null;

                      setReviewFilter(value);
                      setSelectedReviewQuestionId(
                        nextSelected?.session_question_id ?? null
                      );
                      setReviewExplanationOpen({});
                    }}
                    className={[
                      "rounded-full border px-3 py-1.5 text-[11px] font-black transition",
                      disabled
                        ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                        : reviewFilter === value
                          ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-[var(--ts-brand)]/30 hover:text-[var(--ts-brand)] dark:border-white/10 dark:bg-white/5 dark:text-slate-300",
                    ].join(" ")}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {questions.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400 sm:px-6">
              Bu oturum için incelenecek soru bulunamadı.
            </div>
          ) : activeReviewCount === 0 ? (
            <div className="px-4 py-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400 sm:px-6">
              Bu filtrede gösterilecek soru yok.
            </div>
          ) : (
            <>
              <div className="px-4 py-3.5 sm:px-6">
                <div
                  className="grid grid-cols-[repeat(5,48px)] justify-center gap-2 sm:justify-start"
                  role="group"
                  aria-label="Soru navigasyonu"
                >
                  {questions.map((item, index) => {
                    const answerState = getReviewAnswerState(item);
                    const matchesActiveFilter = matchesReviewFilter(
                      item,
                      reviewFilter,
                      markedQuestions
                    );
                    const isSelected =
                      selectedReviewQuestionId === item.session_question_id;
                    const isMarked = Boolean(markedQuestions[item.question_id]);

                    const statusLabel =
                      answerState === "correct"
                        ? "doğru cevaplandı"
                        : answerState === "wrong"
                          ? "yanlış cevaplandı"
                          : "boş bırakıldı";

                    return (
                      <button
                        key={item.session_question_id}
                        type="button"
                        disabled={!matchesActiveFilter}
                        aria-label={`Soru ${index + 1}, ${statusLabel}`}
                        aria-pressed={isSelected}
                        aria-controls="review-question-detail-panel"
                        onClick={() => {
                          setSelectedReviewQuestionId(item.session_question_id);
                          setReviewExplanationOpen({});
                        }}
                        className={[
                          "relative flex h-12 w-12 flex-col items-center justify-center rounded-xl border text-[13px] font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 focus-visible:ring-offset-2",
                          isSelected
                            ? "border-2 border-[var(--ts-brand)] bg-white text-[var(--ts-brand)] shadow-sm"
                            : answerState === "correct"
                              ? "border-emerald-200/90 bg-emerald-50 text-emerald-700"
                              : answerState === "wrong"
                                ? "border-rose-200/90 bg-rose-50 text-rose-700"
                                : "border-slate-200/80 bg-slate-100 text-slate-600",
                          matchesActiveFilter
                            ? "opacity-100"
                            : "cursor-default opacity-25 grayscale",
                        ].join(" ")}
                      >
                        <span className="leading-none">
                          {String(index + 1).padStart(2, "0")}
                        </span>

                        {answerState !== "empty" ? (
                          <span
                            aria-hidden="true"
                            className={[
                              "mt-1 text-[11px] font-black leading-none",
                              answerState === "correct"
                                ? "text-emerald-600"
                                : "text-rose-600",
                            ].join(" ")}
                          >
                            {answerState === "correct" ? "✓" : "×"}
                          </span>
                        ) : null}

                        {isMarked ? (
                          <span
                            aria-hidden="true"
                            className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-500"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedReviewQuestion
                ? (() => {
                    const item = selectedReviewQuestion;
                    const questionIndex = questions.findIndex(
                      (question) =>
                        question.session_question_id ===
                        item.session_question_id
                    );
                    const options = normalizeOptions(item.question?.options);
                    const correctAnswer =
                      item.question?.correct_answer?.trim().toUpperCase() ??
                      null;
                    const selectedAnswer =
                      item.selected_option?.trim().toUpperCase() ?? null;
                    const answerState = getReviewAnswerState(item);

                    const previousQuestion =
                      selectedFilteredIndex > 0
                        ? filteredReviewQuestions[selectedFilteredIndex - 1]
                        : null;
                    const nextQuestion =
                      selectedFilteredIndex >= 0 &&
                      selectedFilteredIndex < filteredReviewQuestions.length - 1
                        ? filteredReviewQuestions[selectedFilteredIndex + 1]
                        : null;

                    return (
                      <div
                        id="review-question-detail-panel"
                        className="border-t border-slate-200 bg-slate-50/45 px-4 py-5 dark:border-white/10 dark:bg-white/[0.015] sm:px-6"
                      >
                        <div className="mb-4 flex items-center justify-between gap-3">
                          <div className="text-[13px] font-black text-slate-900 dark:text-white">
                            Soru {questionIndex + 1} / {questions.length}
                          </div>

                          <span
                            className={[
                              "rounded-full px-2.5 py-1 text-[11px] font-black",
                              answerState === "correct"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : answerState === "wrong"
                                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                  : "bg-slate-500/10 text-slate-500 dark:text-slate-400",
                            ].join(" ")}
                          >
                            {answerState === "correct"
                              ? "Doğru"
                              : answerState === "wrong"
                                ? "Yanlış"
                                : "Boş"}
                          </span>
                        </div>

                        <QuestionTextContent
                          text={
                            item.question?.text || "Soru metni bulunamadı."
                          }
                          options={item.question?.options}
                        />

                        <div className="mt-5 space-y-2.5">
                          {options.map((option) => {
                            const isCorrectOption =
                              correctAnswer !== null &&
                              option.key === correctAnswer;
                            const isSelectedOption =
                              selectedAnswer !== null &&
                              option.key === selectedAnswer;

                            return (
                              <div
                                key={option.key}
                                className={[
                                  "flex items-start gap-3 rounded-xl border p-3.5",
                                  isCorrectOption
                                    ? "border-emerald-500/40 bg-emerald-500/5"
                                    : isSelectedOption
                                      ? "border-rose-500/40 bg-rose-500/5"
                                      : "border-slate-200 bg-white dark:border-white/10 dark:bg-white/[0.03]",
                                ].join(" ")}
                              >
                                <span
                                  className={[
                                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-bold",
                                    isCorrectOption
                                      ? "border-emerald-500 bg-emerald-500 text-white"
                                      : isSelectedOption
                                        ? "border-rose-500 bg-rose-500 text-white"
                                        : "border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-slate-950 dark:text-slate-300",
                                  ].join(" ")}
                                >
                                  {option.key}
                                </span>

                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-medium leading-6 text-slate-700 dark:text-slate-200">
                                    {option.text}
                                  </div>

                                  {isCorrectOption || isSelectedOption ? (
                                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-black uppercase tracking-wide">
                                      {isCorrectOption ? (
                                        <span className="text-emerald-600 dark:text-emerald-400">
                                          Doğru cevap
                                        </span>
                                      ) : null}

                                      {isSelectedOption ? (
                                        <span
                                          className={
                                            isCorrectOption
                                              ? "text-emerald-600 dark:text-emerald-400"
                                              : "text-rose-600 dark:text-rose-400"
                                          }
                                        >
                                          Senin cevabın
                                        </span>
                                      ) : null}
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                          <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
                            <div className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                              Senin cevabın
                            </div>
                            <div className="mt-1 text-sm font-black text-slate-900 dark:text-white">
                              {selectedAnswer ?? "Boş"}
                            </div>
                          </div>

                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                            <div className="text-[11px] font-black uppercase tracking-[0.14em] text-emerald-600/70 dark:text-emerald-300/70">
                              Doğru cevap
                            </div>
                            <div className="mt-1 text-sm font-black text-emerald-700 dark:text-emerald-300">
                              {correctAnswer ?? "Belirtilmemiş"}
                            </div>
                          </div>
                        </div>

                        {item.question?.explanation?.trim() ? (
                          <div className="mt-4 overflow-hidden rounded-xl border border-[var(--ts-brand)]/20 bg-white dark:border-[var(--ts-brand)]/20 dark:bg-[var(--ts-surface)]">
                            <button
                              type="button"
                              onClick={() =>
                                setReviewExplanationOpen((current) => ({
                                  ...current,
                                  [item.question_id]:
                                    !current[item.question_id],
                                }))
                              }
                              className="flex min-h-11 w-full items-center justify-between gap-3 px-4 text-left text-sm font-black text-[var(--ts-brand-strong)] transition hover:bg-[var(--ts-brand-soft)]"
                              aria-expanded={Boolean(
                                reviewExplanationOpen[item.question_id]
                              )}
                              aria-controls={`question-explanation-${item.session_question_id}`}
                            >
                              <span className="inline-flex items-center gap-2">
                                <Lightbulb size={16} />
                                {reviewExplanationOpen[item.question_id]
                                  ? isBranchMock
                                    ? "Çözümü Gizle"
                                    : "Açıklamayı Gizle"
                                  : isBranchMock
                                    ? "Çözümü Gör"
                                    : "Açıklamayı Gör"}
                              </span>

                              {reviewExplanationOpen[item.question_id] ? (
                                <ChevronUp size={18} />
                              ) : (
                                <ChevronDown size={18} />
                              )}
                            </button>

                            {reviewExplanationOpen[item.question_id] ? (
                              <div
                                id={`question-explanation-${item.session_question_id}`}
                                className="border-t border-[var(--ts-border)] bg-[var(--ts-brand-soft)]/45 px-5 py-4"
                              >
                                <SolutionTextContent
                                  text={item.question.explanation}
                                />
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {answerState === "wrong" ? (
                          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                            Yanlış cevap test tamamlandığında Hata Defteri&apos;ne
                            otomatik olarak işlenir.
                          </div>
                        ) : null}

                        <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-slate-200 pt-4 dark:border-white/10">
                          <button
                            type="button"
                            disabled={!previousQuestion}
                            onClick={() => {
                              if (!previousQuestion) return;
                              setSelectedReviewQuestionId(
                                previousQuestion.session_question_id
                              );
                              setReviewExplanationOpen({});
                            }}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300"
                          >
                            <ArrowLeft size={15} />
                            Önceki Soru
                          </button>

                          <button
                            type="button"
                            disabled={!nextQuestion}
                            onClick={() => {
                              if (!nextQuestion) return;
                              setSelectedReviewQuestionId(
                                nextQuestion.session_question_id
                              );
                              setReviewExplanationOpen({});
                            }}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] px-3 text-xs font-bold text-[var(--ts-brand-strong)] transition hover:border-[var(--ts-brand)]/35 disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            Sonraki Soru
                            <ArrowRight size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })()
                : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
