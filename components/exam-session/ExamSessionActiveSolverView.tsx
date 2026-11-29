"use client";

import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  CircleAlert,
  Lightbulb,
  ListFilter,
  Loader2,
  PenLine,
  Send,
  StickyNote,
  XCircle,
} from "lucide-react";

import QuestionMetaBar from "@/components/questions/QuestionMetaBar";
import QuestionOptions from "@/components/questions/QuestionOptions";
import QuestionSolverFooter from "@/components/questions/QuestionSolverFooter";
import QuestionSolverHeader from "@/components/questions/QuestionSolverHeader";
import QuestionAnnotationPad from "@/components/tests/QuestionAnnotationPad";
import QuestionNotePad from "@/components/tests/QuestionNotePad";
import QuestionTextContent from "@/components/tests/QuestionTextContent";
import SolutionTextContent from "@/components/tests/SolutionTextContent";
import BottomSheet from "@/components/ui/BottomSheet";
import {
  type Question,
  type Solution,
  type TestSession,
  formatTime,
  normalizeOptions,
} from "@/lib/exam-session/examSessionTypes";
import { examBranchDisplayName } from "@/lib/exams";

type Props = {
  sessionId: string;
  userEmail: string | null | undefined;
  testSession: TestSession;
  questions: Question[];
  currentIndex: number;
  currentQuestion: Question | null;
  currentAnswer: string | null;
  currentProgress: number;
  answeredCount: number;
  markedCount: number;
  markedQuestions: Record<string, boolean>;
  answers: Record<string, string>;
  saving: boolean;
  completing: boolean;
  error: string;
  elapsedSeconds: number;
  remainingSeconds: number | null;
  isBranchTest: boolean;
  solutions: Record<string, Solution>;
  solutionLoading: boolean;
  solutionError: string;
  annotationOpen: boolean;
  setAnnotationOpen: React.Dispatch<React.SetStateAction<boolean>>;
  noteOpen: boolean;
  setNoteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  reportOpen: boolean;
  setReportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  reportReason: string;
  setReportReason: React.Dispatch<React.SetStateAction<string>>;
  reportSubmitting: boolean;
  reportMessage: string;
  setReportMessage: React.Dispatch<React.SetStateAction<string>>;
  navigatorOpen: boolean;
  setNavigatorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toolsOpen: boolean;
  setToolsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  finishConfirmOpen: boolean;
  setFinishConfirmOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toggleMarked: (questionId: string) => void;
  jumpToQuestion: (index: number) => void;
  saveAnswer: (optionKey: string) => void;
  revealSolution: () => Promise<void>;
  reportCurrentQuestion: () => Promise<void>;
  completeTest: (reason: "manual" | "timeout") => Promise<void>;
  handleBack: () => Promise<void>;
  nextQuestion: () => void;
  previousQuestion: () => void;
};

export default function ExamSessionActiveSolverView({
  sessionId,
  userEmail,
  testSession,
  questions,
  currentIndex,
  currentQuestion,
  currentAnswer,
  currentProgress,
  answeredCount,
  markedCount,
  markedQuestions,
  answers,
  saving,
  completing,
  error,
  elapsedSeconds,
  remainingSeconds,
  isBranchTest,
  solutions,
  solutionLoading,
  solutionError,
  annotationOpen,
  setAnnotationOpen,
  noteOpen,
  setNoteOpen,
  reportOpen,
  setReportOpen,
  reportReason,
  setReportReason,
  reportSubmitting,
  reportMessage,
  setReportMessage,
  navigatorOpen,
  setNavigatorOpen,
  toolsOpen,
  setToolsOpen,
  finishConfirmOpen,
  setFinishConfirmOpen,
  toggleMarked,
  jumpToQuestion,
  saveAnswer,
  revealSolution,
  reportCurrentQuestion,
  completeTest,
  handleBack,
  nextQuestion,
  previousQuestion,
}: Props) {
  const options = normalizeOptions(currentQuestion?.question?.options);
  const isLastQuestion = currentIndex === questions.length - 1;
  const timeIsCritical = remainingSeconds !== null && remainingSeconds <= 60;

  return (
    <div className="exam-protected-content min-h-screen select-none bg-[var(--ts-bg)] text-[var(--ts-text)] [&_input]:select-text [&_select]:select-text [&_textarea]:select-text [&_[contenteditable]]:select-text">
      <div className="mx-auto max-w-4xl px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 lg:px-8 xl:pb-8">
        <QuestionSolverHeader
          current={currentIndex + 1}
          total={questions.length}
          progress={currentProgress}
          onBack={() => void handleBack()}
          backDisabled={completing}
          timerText={
            remainingSeconds !== null
              ? formatTime(remainingSeconds)
              : formatTime(elapsedSeconds)
          }
          timerCritical={timeIsCritical}
          bookmarked={Boolean(
            currentQuestion && markedQuestions[currentQuestion.question_id]
          )}
          bookmarkDisabled={completing}
          onToggleBookmark={
            currentQuestion
              ? () => toggleMarked(currentQuestion.question_id)
              : null
          }
          onOpenTools={() => setToolsOpen(true)}
        />

        <main className="exam-protected-content">
          <section>
            <div className="py-4 sm:py-6">
              <QuestionMetaBar
                examLabel={
                  testSession.exam_type === "DKAB"
                    ? "DKAB ÖABT"
                    : testSession.exam_type
                }
                branchLabel={
                  currentQuestion?.question?.subject
                    ? examBranchDisplayName(
                        testSession.exam_type,
                        currentQuestion.question.subject
                      )
                    : null
                }
                compact
              />

              <div className="relative isolate">
                {sessionId && (
                  <div className="exam-question-watermark" aria-hidden="true">
                    <span>{userEmail || sessionId}</span>
                  </div>
                )}
                <div className="relative z-10">
                  <QuestionTextContent
                    text={
                      currentQuestion?.question?.text || "Soru bulunamadı."
                    }
                  />
                </div>
              </div>

              <div className="mt-8">
                <QuestionOptions
                  options={options}
                  selectedKey={currentAnswer}
                  correctKey={
                    currentQuestion
                      ? solutions[currentQuestion.question_id]?.correct_answer ??
                        null
                      : null
                  }
                  locked={
                    completing ||
                    testSession.status !== "in_progress" ||
                    currentQuestion?.solution_revealed === true ||
                    Boolean(
                      currentQuestion &&
                        solutions[currentQuestion.question_id]
                    )
                  }
                  onSelect={(key) => saveAnswer(key)}
                />
              </div>

              {currentAnswer &&
              isBranchTest &&
              !solutions[currentQuestion?.question_id ?? ""] ? (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => void revealSolution()}
                    disabled={saving || solutionLoading || completing}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[var(--ts-brand)]/25 bg-[var(--ts-brand-soft)] px-4 text-sm font-bold text-[var(--ts-brand-strong)] transition-colors hover:border-[var(--ts-brand)]/40 hover:bg-[var(--ts-brand-soft)]/80 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Lightbulb size={17} aria-hidden="true" />
                    {solutionLoading
                      ? "Çözüm yükleniyor..."
                      : currentQuestion?.solution_revealed
                        ? "Çözümü Tekrar Gör"
                        : "Çözümü Gör"}
                  </button>
                </div>
              ) : null}

              {reportOpen && (
                <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-500/20 dark:bg-rose-500/10">
                  <div className="flex items-start gap-3">
                    <CircleAlert
                      size={18}
                      className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-300"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-black text-rose-800 dark:text-rose-200">
                        Bu sorunda bir sorun mu var?
                      </p>
                      <p className="mt-1 text-xs font-medium text-rose-700/80 dark:text-rose-200/80">
                        Nedeni seç; soru admin incelemesine gönderilsin.
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <select
                          value={reportReason}
                          onChange={(event) =>
                            setReportReason(event.target.value)
                          }
                          className="min-h-10 flex-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-slate-700 outline-none focus:border-rose-400 dark:border-rose-400/20 dark:bg-slate-950 dark:text-slate-200"
                        >
                          <option>Hatalı bilgi veya cevap</option>
                          <option>Soru metni anlaşılmıyor</option>
                          <option>Şıklar veya biçim hatası</option>
                          <option>Diğer</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void reportCurrentQuestion()}
                          disabled={reportSubmitting}
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-black text-white transition hover:bg-rose-500 disabled:cursor-wait disabled:opacity-70"
                        >
                          {reportSubmitting && (
                            <Loader2 size={14} className="animate-spin" />
                          )}
                          Bildirimi gönder
                        </button>
                      </div>
                      {reportMessage && (
                        <p className="mt-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                          {reportMessage}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {!reportOpen && reportMessage && (
                <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                  {reportMessage}
                </p>
              )}

              {noteOpen && currentQuestion && (
                <QuestionNotePad
                  key={`teosfer:soru-notu:${sessionId}:${currentQuestion.question_id}`}
                  storageKey={`teosfer:soru-notu:${sessionId}:${currentQuestion.question_id}`}
                  onClose={() => setNoteOpen(false)}
                />
              )}

              {annotationOpen && currentQuestion && (
                <QuestionAnnotationPad
                  key={`teosfer:kalem:${sessionId}:${currentQuestion.question_id}`}
                  storageKey={`teosfer:kalem:${sessionId}:${currentQuestion.question_id}`}
                  onClose={() => setAnnotationOpen(false)}
                />
              )}

              {solutionError && (
                <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                  {solutionError}
                </div>
              )}

              {currentQuestion &&
                solutions[currentQuestion.question_id] &&
                (() => {
                  const solution = solutions[currentQuestion.question_id];
                  const isCorrect = solution.is_correct === true;

                  return (
                    <div
                      className={`mt-6 rounded-2xl border p-5 ${
                        isCorrect
                          ? "border-emerald-200 bg-emerald-50 dark:border-emerald-500/20 dark:bg-emerald-500/10"
                          : "border-red-200 bg-red-50 dark:border-red-500/20 dark:bg-red-500/10"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div
                          className={`flex items-center gap-2 text-sm font-black ${
                            isCorrect
                              ? "text-emerald-800 dark:text-emerald-200"
                              : "text-red-800 dark:text-red-200"
                          }`}
                        >
                          {isCorrect ? (
                            <CheckCircle2 size={18} />
                          ) : (
                            <XCircle size={18} />
                          )}
                          {isCorrect ? "Doğru cevap" : "Cevabın yanlış"}
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                            isCorrect
                              ? "bg-emerald-600 text-white"
                              : "bg-red-600 text-white"
                          }`}
                        >
                          Doğru seçenek: {solution.correct_answer || "—"}
                        </span>
                      </div>

                      {solution.explanation?.trim() ? (
                        <div className="mt-4 rounded-xl bg-white/70 p-4 dark:bg-slate-950/30">
                          <div className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                            Açıklama
                          </div>
                          <SolutionTextContent
                            text={solution.explanation}
                            className="mt-2 text-slate-700 dark:text-slate-200"
                          />
                        </div>
                      ) : (
                        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                          Bu soru için henüz açıklama eklenmemiş.
                        </p>
                      )}

                      {!isCorrect && (
                        <div className="mt-4 text-xs font-bold text-red-700/80 dark:text-red-300/80">
                          Yanlış cevap test tamamlandığında Hata Defteri&apos;ne
                          otomatik olarak işlenir.
                        </div>
                      )}
                    </div>
                  );
                })()}

              {remainingSeconds !== null &&
                remainingSeconds <= 60 &&
                remainingSeconds > 0 && (
                  <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                    Sürenizin bitmesine {formatTime(remainingSeconds)} kaldı.
                  </div>
                )}

              {error && (
                <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                  {error}
                </div>
              )}

              <QuestionSolverFooter
                keepFixedUntilDesktop
                secondary={{
                  label: "Önceki",
                  onClick: previousQuestion,
                  disabled: currentIndex === 0 || completing,
                  icon: ArrowLeft,
                }}
                primary={{
                  label: isLastQuestion
                    ? completing
                      ? "Test tamamlanıyor..."
                      : "Testi Bitir"
                    : "Sonraki",
                  onClick: isLastQuestion
                    ? () => setFinishConfirmOpen(true)
                    : nextQuestion,
                  disabled:
                    completing ||
                    (isLastQuestion && testSession.status !== "in_progress"),
                  icon: isLastQuestion ? Send : ArrowRight,
                }}
              />
            </div>
          </section>
        </main>
      </div>

      <BottomSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        title="Araçlar"
        description="Soru çözümünü bozmadan ihtiyacın olan aracı aç."
      >
        <div className="space-y-1">
          {currentQuestion && (
            <button
              type="button"
              onClick={() => {
                toggleMarked(currentQuestion.question_id);
                setToolsOpen(false);
              }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
            >
              <Bookmark
                size={18}
                fill={
                  markedQuestions[currentQuestion.question_id]
                    ? "currentColor"
                    : "none"
                }
                className="text-[var(--ts-brand)]"
              />
              {markedQuestions[currentQuestion.question_id]
                ? "İşareti kaldır"
                : "İşaretle"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setNoteOpen(true);
              setAnnotationOpen(false);
              setToolsOpen(false);
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
          >
            <StickyNote size={18} className="text-[var(--ts-brand)]" /> Not
          </button>
          <button
            type="button"
            onClick={() => {
              setAnnotationOpen(true);
              setNoteOpen(false);
              setToolsOpen(false);
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
          >
            <PenLine size={18} className="text-[var(--ts-brand)]" /> Kalem
          </button>
          <button
            type="button"
            onClick={() => {
              setNavigatorOpen(true);
              setToolsOpen(false);
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
          >
            <ListFilter size={18} className="text-[var(--ts-brand)]" /> Soru
            Listesi
          </button>
          <button
            type="button"
            onClick={() => {
              setReportOpen(true);
              setReportMessage("");
              setToolsOpen(false);
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-rose-600 hover:bg-rose-500/[0.06] dark:text-rose-400"
          >
            <CircleAlert size={18} /> Soruyu Bildir
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={navigatorOpen}
        onClose={() => setNavigatorOpen(false)}
        title="Soru Listesi"
        description={`${answeredCount} cevaplandı · ${
          questions.length - answeredCount
        } boş · ${markedCount} işaretli`}
      >
        <div className="grid grid-cols-5 gap-2.5 pb-1">
          {questions.map((question, index) => {
            const isCurrent = index === currentIndex;
            const isAnswered = Boolean(answers[question.question_id]);
            const isMarked = Boolean(markedQuestions[question.question_id]);
            return (
              <button
                key={question.session_question_id}
                type="button"
                onClick={() => {
                  jumpToQuestion(index);
                  setNavigatorOpen(false);
                }}
                className={[
                  "relative flex min-h-12 min-w-12 items-center justify-center rounded-xl border text-sm font-extrabold transition",
                  isCurrent
                    ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                    : isAnswered
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                      : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)]",
                ].join(" ")}
                aria-label={`Soru ${index + 1}${isMarked ? ", işaretli" : ""}`}
              >
                {index + 1}
                {isMarked ? (
                  <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-[var(--ts-surface)]" />
                ) : null}
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {finishConfirmOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !completing) {
              setFinishConfirmOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-test-title"
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-slate-900 sm:p-7"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] dark:text-[var(--ts-brand-strong)]">
              <Send size={22} />
            </div>
            <h2
              id="finish-test-title"
              className="mt-4 text-xl font-black text-slate-950 dark:text-white"
            >
              Testi bitirmek istiyor musun?
            </h2>
            <p className="mt-2 text-sm font-medium leading-6 text-slate-500 dark:text-slate-400">
              Test tamamlandığında cevapların kilitlenir ve sonuç ekranı açılır.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-emerald-50 p-3 text-center dark:bg-emerald-500/10">
                <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {answeredCount}
                </div>
                <div className="mt-0.5 text-[11px] font-black uppercase tracking-wide text-emerald-700/60 dark:text-emerald-300/60">
                  Cevaplandı
                </div>
              </div>
              <div
                className={`rounded-2xl p-3 text-center ${
                  questions.length - answeredCount > 0
                    ? "bg-[var(--ts-brand-soft)]"
                    : "bg-slate-50 dark:bg-white/5"
                }`}
              >
                <div
                  className={`text-lg font-black ${
                    questions.length - answeredCount > 0
                      ? "text-[var(--ts-brand)]"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {questions.length - answeredCount}
                </div>
                <div className="mt-0.5 text-[11px] font-black uppercase tracking-wide text-slate-400">
                  Boş
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--ts-brand-soft)] p-3 text-center">
                <div className="text-lg font-black text-[var(--ts-brand)]">
                  {markedCount}
                </div>
                <div className="mt-0.5 text-[11px] font-black uppercase tracking-wide text-[var(--ts-brand)]/60">
                  İşaretli
                </div>
              </div>
            </div>

            {questions.length - answeredCount > 0 && (
              <div className="mt-4 rounded-xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] px-3.5 py-3 text-xs font-bold leading-5 text-[var(--ts-brand)]">
                {questions.length - answeredCount} soru boş. İstersen teste
                dönüp bu soruları tamamlayabilirsin.
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFinishConfirmOpen(false)}
                disabled={completing}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-black text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-white/5"
              >
                Teste Dön
              </button>
              <button
                type="button"
                onClick={() => void completeTest("manual")}
                disabled={completing}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-3 text-sm font-black text-white transition hover:bg-[var(--ts-brand-pressed)] disabled:cursor-wait disabled:opacity-60"
              >
                {!completing && <CheckCircle2 size={16} />}
                {completing ? "Tamamlanıyor" : "Testi Bitir"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
