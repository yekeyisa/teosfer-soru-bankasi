"use client";

import React, { useEffect } from "react";

import DuelActiveArenaView from "@/components/duello/DuelActiveArenaView";
import DuelFinishedView from "@/components/duello/DuelFinishedView";
import DuelLobbyAndWaitingView, {
  DuelFatalErrorView,
  DuelMissingQuestionView,
} from "@/components/duello/DuelLobbyAndWaitingView";
import { useDuelGameController } from "@/lib/duello/useDuelGameController";
import { getErrorDetails } from "@/lib/error-details";

export default function DuelGamePage() {
  const ctrl = useDuelGameController();
  const {
    duelId,
    isMatched,
    matchedReadyPollRef,
    activateMatchedDuelRef,
    mountedRef,
    setError,
  } = ctrl;

  useEffect(() => {
    if (matchedReadyPollRef.current) {
      clearInterval(matchedReadyPollRef.current);
      matchedReadyPollRef.current = null;
    }

    if (!duelId || !isMatched) return;

    let cancelled = false;
    let readinessRunning = false;

    const signalReady = async () => {
      if (cancelled || readinessRunning) return;

      const activate = activateMatchedDuelRef.current;
      if (!activate) return;

      readinessRunning = true;

      try {
        const state = await activate();
        if (cancelled || !state) return;

        if (state.status === "active") {
          if (matchedReadyPollRef.current) {
            clearInterval(matchedReadyPollRef.current);
            matchedReadyPollRef.current = null;
          }
        }
      } catch (activateErrorValue: unknown) {
        const activateError = getErrorDetails(activateErrorValue);
        console.error("activate_matched_duel", activateError);
        if (mountedRef.current && !cancelled) {
          setError(
            activateError?.message ?? "Düello başlatılırken bir hata oluştu."
          );
        }
      } finally {
        readinessRunning = false;
      }
    };

    void signalReady();

    matchedReadyPollRef.current = setInterval(() => {
      void signalReady();
    }, 1000);

    return () => {
      cancelled = true;
      readinessRunning = false;
      if (matchedReadyPollRef.current) {
        clearInterval(matchedReadyPollRef.current);
        matchedReadyPollRef.current = null;
      }
    };
  }, [
    activateMatchedDuelRef,
    duelId,
    isMatched,
    matchedReadyPollRef,
    mountedRef,
    setError,
  ]);

  if (!ctrl.loading && ctrl.error && !ctrl.duelState) {
    return (
      <DuelFatalErrorView
        error={ctrl.error}
        onBack={() => ctrl.router.back()}
      />
    );
  }

  const waitingForQuestions =
    ctrl.isActive && !ctrl.currentQuestion && !ctrl.questionLoadFailed;

  if (
    !ctrl.isFinished &&
    (ctrl.loading ||
      ctrl.isWaitingMatch ||
      ctrl.isMatched ||
      waitingForQuestions)
  ) {
    return (
      <DuelLobbyAndWaitingView
        loading={ctrl.loading}
        isWaitingMatch={ctrl.isWaitingMatch}
        isMatched={ctrl.isMatched}
        waitingForQuestions={waitingForQuestions}
        currentLeaderboardEntry={ctrl.currentLeaderboardEntry}
        currentPlayerName={ctrl.currentPlayerName}
        opponentPlayerName={ctrl.opponentPlayerName}
        answerLoading={ctrl.answerLoading}
        onCancelWaiting={() => void ctrl.handleCancelWaiting()}
      />
    );
  }

  if (!ctrl.currentQuestion && !ctrl.isFinished) {
    return (
      <DuelMissingQuestionView
        error={ctrl.error}
        onReturnToHub={() => ctrl.router.replace("/duello")}
      />
    );
  }

  if (ctrl.isFinished) {
    return (
      <DuelFinishedView
        duelState={ctrl.duelState}
        userId={ctrl.user?.id}
        winnerId={ctrl.winnerId}
        isSystemOpponent={ctrl.isSystemOpponent}
        userScore={ctrl.userScore}
        opponentScore={ctrl.opponentScore}
        opponentPlayerName={ctrl.opponentPlayerName}
        rewardAmount={ctrl.rewardAmount}
        ratingChange={ctrl.ratingChange}
        newRating={ctrl.newRating}
        currentLeaderboardEntry={ctrl.currentLeaderboardEntry}
        onStartNewDuel={() => ctrl.router.replace("/duello")}
      />
    );
  }

  return (
    <DuelActiveArenaView
      questionNumber={ctrl.questionNumber}
      totalQuestions={ctrl.totalQuestions}
      progress={ctrl.progress}
      timeLeft={ctrl.timeLeft}
      currentQuestion={ctrl.currentQuestion}
      selectedOption={ctrl.selectedOption}
      isAnswered={ctrl.isAnswered}
      waitingForOpponent={ctrl.waitingForOpponent}
      answerLoading={ctrl.answerLoading}
      feedback={ctrl.feedback}
      correctStreak={ctrl.correctStreak}
      scoreBurst={ctrl.scoreBurst}
      userScore={ctrl.userScore}
      opponentScore={ctrl.opponentScore}
      scoreDifference={ctrl.scoreDifference}
      currentPlayerName={ctrl.currentPlayerName}
      opponentPlayerName={ctrl.opponentPlayerName}
      error={ctrl.error}
      onForfeit={() => void ctrl.handleForfeit()}
      onSelectOption={(key) => ctrl.handleOptionClick(key)}
    />
  );
}
