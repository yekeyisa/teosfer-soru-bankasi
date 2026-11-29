"use client";

import React from "react";

import ExamSessionActiveSolverView from "@/components/exam-session/ExamSessionActiveSolverView";
import ExamSessionCompletedView from "@/components/exam-session/ExamSessionCompletedView";
import {
  ExamSessionEmptyQuestionsView,
  ExamSessionErrorView,
  ExamSessionLoadingView,
  ExamSessionNotFoundView,
  ExamSessionUnauthenticatedView,
} from "@/components/exam-session/ExamSessionStatusScreens";
import { useExamSessionController } from "@/lib/exam-session/useExamSessionController";

export default function DenemeDetailPage() {
  const ctrl = useExamSessionController();

  if (ctrl.authLoading || ctrl.loading) {
    return <ExamSessionLoadingView />;
  }

  if (!ctrl.authSession) {
    return (
      <ExamSessionUnauthenticatedView
        onSignIn={() => ctrl.router.push("/sign-in")}
      />
    );
  }

  if (ctrl.error && !ctrl.testSession) {
    return (
      <ExamSessionErrorView
        error={ctrl.error}
        backLabel={ctrl.backLabel}
        onBack={() => void ctrl.handleBack()}
      />
    );
  }

  if (!ctrl.testSession) {
    return (
      <ExamSessionNotFoundView
        backLabel={ctrl.backLabel}
        onBack={() => void ctrl.handleBack()}
      />
    );
  }

  if (ctrl.testSession.status === "completed") {
    return (
      <ExamSessionCompletedView
        testSession={ctrl.testSession}
        testTitle={ctrl.testTitle}
        questions={ctrl.questions}
        backHref={ctrl.backHref}
        backLabel={ctrl.backLabel}
        isBranchMock={ctrl.isBranchMock}
        markedQuestions={ctrl.markedQuestions}
        reviewFilter={ctrl.reviewFilter}
        setReviewFilter={ctrl.setReviewFilter}
        reviewCounts={ctrl.reviewCounts}
        activeReviewCount={ctrl.activeReviewCount}
        filteredReviewQuestions={ctrl.filteredReviewQuestions}
        selectedReviewQuestionId={ctrl.selectedReviewQuestionId}
        setSelectedReviewQuestionId={ctrl.setSelectedReviewQuestionId}
        selectedReviewQuestion={ctrl.selectedReviewQuestion}
        selectedFilteredIndex={ctrl.selectedFilteredIndex}
        reviewExplanationOpen={ctrl.reviewExplanationOpen}
        setReviewExplanationOpen={ctrl.setReviewExplanationOpen}
      />
    );
  }

  if (ctrl.questions.length === 0) {
    return (
      <ExamSessionEmptyQuestionsView
        backLabel={ctrl.backLabel}
        onBack={() => void ctrl.handleBack()}
      />
    );
  }

  return (
    <ExamSessionActiveSolverView
      sessionId={ctrl.sessionId}
      userEmail={ctrl.authSession.user.email}
      testSession={ctrl.testSession}
      questions={ctrl.questions}
      currentIndex={ctrl.currentIndex}
      currentQuestion={ctrl.currentQuestion}
      currentAnswer={ctrl.currentAnswer}
      currentProgress={ctrl.currentProgress}
      answeredCount={ctrl.answeredCount}
      markedCount={ctrl.markedCount}
      markedQuestions={ctrl.markedQuestions}
      answers={ctrl.answers}
      saving={ctrl.saving}
      completing={ctrl.completing}
      error={ctrl.error}
      elapsedSeconds={ctrl.elapsedSeconds}
      remainingSeconds={ctrl.remainingSeconds}
      isBranchTest={ctrl.isBranchTest}
      solutions={ctrl.solutions}
      solutionLoading={ctrl.solutionLoading}
      solutionError={ctrl.solutionError}
      annotationOpen={ctrl.annotationOpen}
      setAnnotationOpen={ctrl.setAnnotationOpen}
      noteOpen={ctrl.noteOpen}
      setNoteOpen={ctrl.setNoteOpen}
      reportOpen={ctrl.reportOpen}
      setReportOpen={ctrl.setReportOpen}
      reportReason={ctrl.reportReason}
      setReportReason={ctrl.setReportReason}
      reportSubmitting={ctrl.reportSubmitting}
      reportMessage={ctrl.reportMessage}
      setReportMessage={ctrl.setReportMessage}
      navigatorOpen={ctrl.navigatorOpen}
      setNavigatorOpen={ctrl.setNavigatorOpen}
      toolsOpen={ctrl.toolsOpen}
      setToolsOpen={ctrl.setToolsOpen}
      finishConfirmOpen={ctrl.finishConfirmOpen}
      setFinishConfirmOpen={ctrl.setFinishConfirmOpen}
      toggleMarked={ctrl.toggleMarked}
      jumpToQuestion={ctrl.jumpToQuestion}
      saveAnswer={ctrl.saveAnswer}
      revealSolution={ctrl.revealSolution}
      reportCurrentQuestion={ctrl.reportCurrentQuestion}
      completeTest={ctrl.completeTest}
      handleBack={ctrl.handleBack}
      nextQuestion={ctrl.nextQuestion}
      previousQuestion={ctrl.previousQuestion}
    />
  );
}
