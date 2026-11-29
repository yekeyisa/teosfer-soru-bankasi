"use client";

import { getErrorDetails } from "@/lib/error-details";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { DUEL_RULES } from "@/lib/exams";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import {
  type DuelQuestion,
  type DuelRpcRow,
  type DuelState,
  type DuelStatus,
  type FeedbackState,
  type LeaderboardRow,
  type TimingState,
  MAX_QUESTIONS,
  POINT_PER_CORRECT,
  QUESTION_TIME,
  QUESTION_TIME_MS,
  asArray,
  firstRow,
  looksLikeSystemOpponent,
  normalizeDuelState,
  normalizeQuestion,
} from "@/lib/duello/duelTypesAndNormalizers";

export function useDuelGameController() {
  const params = useParams();
  const router = useRouter();
  const { confirm } = useAppFeedback();

  const duelId =
    typeof params?.id === "string"
      ? params.id
      : Array.isArray(params?.id)
        ? params.id[0]
        : "";

  const {
    user: authUser,
    loading: authLoading,
  } = useAuth();

  const authUserId =
    authUser?.id ?? null;

  const user = useMemo(
    () =>
      authUserId
        ? { id: authUserId }
        : null,
    [authUserId]
  );
  const [loading, setLoading] = useState(true);
  const [duelState, setDuelState] = useState<DuelState | null>(null);
  const [questions, setQuestions] = useState<DuelQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [waitingForOpponent, setWaitingForOpponent] = useState(false);
  const [answerLoading, setAnswerLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(QUESTION_TIME);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [correctStreak, setCorrectStreak] = useState(0);
  const [scoreBurst, setScoreBurst] = useState(false);
  const [userScore, setUserScore] = useState(0);
  const [opponentScore, setOpponentScore] = useState(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [timing, setTiming] = useState<TimingState | null>(null);
  const [finished, setFinished] = useState(false);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const [rewardAmount, setRewardAmount] = useState(0);
  const [ratingChange, setRatingChange] = useState(0);
  const [newRating, setNewRating] = useState<number | null>(null);
  const [rewardProcessed, setRewardProcessed] = useState(false);
  const [error, setError] = useState("");
  const [questionLoadFailed, setQuestionLoadFailed] = useState(false);

  const mountedRef = useRef(true);
  const questionsRef = useRef<DuelQuestion[]>([]);
  const duelStateRef = useRef<DuelState | null>(null);
  const timingRef = useRef<TimingState | null>(null);
  const currentIndexRef = useRef(0);
  const questionStartedAtRef = useRef<number | null>(null);
  const serverOffsetMsRef = useRef(0);
  const isAnsweredRef = useRef(false);
  const submittingRef = useRef(false);
  const timeoutProcessingRef = useRef(false);
  const rewardProcessingRef = useRef(false);
  const rewardProcessedRef = useRef(false);
  const realtimeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timingPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const matchPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const matchedReadyPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activePollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastCountdownPulseRef = useRef<string | null>(null);
  const questionAdvanceNotBeforeRef = useRef(0);
  const streakQuestionRef = useRef<string | null>(null);
  const scoreBurstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchPollRunningRef = useRef(false);
  const activateMatchedDuelRef = useRef<(() => Promise<DuelState | null>) | null>(null);

  useEffect(() => {
    duelStateRef.current = duelState;
  }, [duelState]);

  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    timingRef.current = timing;
  }, [timing]);

  useEffect(() => {
    isAnsweredRef.current = isAnswered;
  }, [isAnswered]);

  useEffect(() => {
    rewardProcessedRef.current = rewardProcessed;
  }, [rewardProcessed]);

  useEffect(() => {
    return () => {
      if (scoreBurstTimerRef.current) {
        clearTimeout(scoreBurstTimerRef.current);
        scoreBurstTimerRef.current = null;
      }
    };
  }, []);

  const [stateDuelId, setStateDuelId] = useState(duelId);
  if (stateDuelId !== duelId) {
    setStateDuelId(duelId);
    setQuestionLoadFailed(false);
    setCurrentIndex(0);
    setTiming(null);
    setTimeLeft(QUESTION_TIME);
    setCorrectStreak(0);
    setScoreBurst(false);
  }

  useEffect(() => {
    currentIndexRef.current = 0;
    timingRef.current = null;
    lastCountdownPulseRef.current = null;
    questionAdvanceNotBeforeRef.current = 0;
    streakQuestionRef.current = null;
    if (scoreBurstTimerRef.current) {
      clearTimeout(scoreBurstTimerRef.current);
      scoreBurstTimerRef.current = null;
    }

  }, [duelId]);

  /*
   * Görsel soru numarası local currentIndex'e bağlı tutulur.
   * Server state/timing bir sonraki soruya local UI'dan birkaç ms önce
   * geçtiğinde ekranın soru yükleme boş durumuna düşmesini önler.
   * Soru değişimi moveToServerQuestion içinde tek seferde/atomik yapılır.
   */
  const questionNumber = Math.max(
    1,
    currentIndex + 1
  );

  const totalQuestions = Math.max(
    1,
    Math.floor(
      Number(
        duelState?.total_questions ??
          timing?.total_questions ??
          MAX_QUESTIONS
      )
    )
  );

  const currentQuestion =
    currentIndex >= 0 && currentIndex < questions.length
      ? questions[currentIndex] ?? null
      : null;

  const progress =
    totalQuestions > 0
      ? Math.min(100, Math.max(0, (questionNumber / totalQuestions) * 100))
      : 0;

  const isActive = duelState?.status === "active";
  const isWaitingMatch = duelState?.status === "waiting";
  const isMatched = duelState?.status === "matched";
  const isFinished =
    finished ||
    duelState?.status === "finished" ||
    duelState?.status === "cancelled";

  const scoreDifference = userScore - opponentScore;

  const currentLeaderboardEntry = useMemo(
    () =>
      leaderboard.find((row) => row.is_current_user) ?? null,
    [leaderboard]
  );

  const opponentUserId =
    duelState && user?.id
      ? duelState.player_one_id === user.id
        ? duelState.player_two_id
        : duelState.player_two_id === user.id
          ? duelState.player_one_id
          : null
      : null;

  const opponentLeaderboardEntry = useMemo(() => {
    if (!opponentUserId) {
      return null;
    }

    return (
      leaderboard.find((row) => row.user_id === opponentUserId) ?? null
    );
  }, [leaderboard, opponentUserId]);

  const currentPlayerName =
    duelState?.player_one_id === user?.id
      ? duelState?.player_one_name ??
        currentLeaderboardEntry?.full_name ??
        "Sen"
      : duelState?.player_two_name ??
        currentLeaderboardEntry?.full_name ??
        "Sen";

  const opponentPlayerName =
    duelState?.player_one_id === user?.id
      ? duelState?.player_two_name ??
        opponentLeaderboardEntry?.full_name ??
        "Rakip"
      : duelState?.player_one_name ??
        opponentLeaderboardEntry?.full_name ??
        "Rakip";

  const isSystemOpponent = Boolean(
    duelState &&
      !isWaitingMatch &&
      (
        duelState.opponent_type === "system" ||
        !opponentUserId ||
        looksLikeSystemOpponent(opponentPlayerName)
      )
  );

  const loadUser = useCallback(async () => {
    if (!user) {
      router.replace("/sign-in");
      return null;
    }

    return user;
  }, [router, user]);

  const loadLeaderboard = useCallback(async () => {
    const { data, error: rpcError } = await supabase.rpc(
      "get_duel_leaderboard",
      { p_limit: 50 }
    );

    if (rpcError) {
      console.error("get_duel_leaderboard:", rpcError);
      return;
    }

    if (!mountedRef.current) {
      return;
    }

    setLeaderboard(
      asArray<DuelRpcRow>(data).map((row) => ({
        rank: Number(row?.rank ?? 0),
        user_id: String(row?.user_id ?? ""),
        full_name: String(row?.full_name ?? "Öğrenci"),
        avatar_url: row?.avatar_url ?? null,
        duel_rating: Number(row?.duel_rating ?? DUEL_RULES.initialRating),
        duel_wins: Number(row?.duel_wins ?? 0),
        duel_draws: Number(row?.duel_draws ?? 0),
        duel_losses: Number(row?.duel_losses ?? 0),
        is_current_user: Boolean(row?.is_current_user),
      }))
    );
  }, []);

  const playResultSound = useCallback(
    async (result: "correct" | "wrong") => {
      const context = audioContextRef.current;
      if (!context) return;

      if (context.state === "suspended") {
        try {
          await context.resume();
        } catch {
          return;
        }
      }

      if (context.state !== "running") return;

      try {
        const now = context.currentTime;
        if (result === "correct") {
          const gain = context.createGain();
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(0.055, now + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
          gain.connect(context.destination);

          const first = context.createOscillator();
          const second = context.createOscillator();
          first.type = "sine";
          second.type = "sine";

          first.frequency.setValueAtTime(660, now);
          second.frequency.setValueAtTime(880, now + 0.07);

          first.connect(gain);
          second.connect(gain);

          first.start(now);
          first.stop(now + 0.11);
          second.start(now + 0.065);
          second.stop(now + 0.22);
        } else {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = "sine";
          oscillator.frequency.setValueAtTime(190, now);
          oscillator.frequency.exponentialRampToValueAtTime(145, now + 0.13);

          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(0.035, now + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

          oscillator.connect(gain);
          gain.connect(context.destination);

          oscillator.start(now);
          oscillator.stop(now + 0.145);
        }
      } catch {}
    },
    []
  );

  const recoverCanonicalDuel = useCallback(async () => {
    try {
      if (!user?.id) return null;

      const { data: matchData, error: matchError } = await supabase.rpc(
        "find_duel_match",
        { p_user_id: user.id }
      );

      if (matchError) {
        if (matchError.code !== "P0001") {
          console.warn("canonical duel recovery:", matchError);
        }
        return null;
      }

      const row = firstRow<DuelRpcRow>(matchData);
      const canonicalDuelId = row?.duel_id ? String(row.duel_id) : null;

      if (canonicalDuelId && canonicalDuelId !== duelId) {
        router.replace(`/duello/${canonicalDuelId}`);
        return canonicalDuelId;
      }

      return null;
    } catch (recoveryError) {
      console.warn("canonical duel recovery handled:", recoveryError);
      return null;
    }
  }, [duelId, router, user]);

  const loadState = useCallback(async () => {
    if (!duelId) return null;

    const { data, error: rpcError } = await supabase.rpc(
      "get_duel_state_authoritative",
      { p_duel_id: duelId }
    );

    if (rpcError) throw rpcError;

    const raw = firstRow<DuelRpcRow>(data);
    if (!raw) {
      const recoveredDuelId = await recoverCanonicalDuel();
      if (recoveredDuelId) return null;
      throw new Error("Düello durumu alınamadı.");
    }

    const normalized = normalizeDuelState(raw, duelId);
    const knownQuestion = Math.max(
      1,
      duelStateRef.current?.id === duelId
        ? Number(duelStateRef.current.current_question ?? 1)
        : 1,
      Number(timingRef.current?.current_question ?? 1),
      currentIndexRef.current + 1
    );

    const safeNormalized: DuelState =
      normalized.status === "active" &&
      normalized.current_question < knownQuestion
        ? { ...normalized, current_question: knownQuestion }
        : normalized;

    duelStateRef.current = safeNormalized;

    if (mountedRef.current) {
      /*
       * get_duel_state_authoritative sonucu; winner_side ile birlikte
       * user_score / opponent_score değerlerini de aynı DB snapshot'ında
       * döndürür. Önce skorları güncelle, sonra sonuç ekranını aç.
       *
       * Böylece sonuç "Mağlubiyet" iken ekranda geçici olarak 0 - 0
       * görünmesi gibi stale-score tutarsızlığı oluşmaz.
       */
      setUserScore(
        Number.isFinite(safeNormalized.user_score)
          ? safeNormalized.user_score
          : 0
      );
      setOpponentScore(
        Number.isFinite(safeNormalized.opponent_score)
          ? safeNormalized.opponent_score
          : 0
      );

      setDuelState(safeNormalized);

      if (
        safeNormalized.status === "finished" ||
        safeNormalized.status === "cancelled"
      ) {
        setWinnerId(safeNormalized.winner_id);
        setWaitingForOpponent(false);
        setFinished(true);
      }
    }

    return safeNormalized;
  }, [duelId, recoverCanonicalDuel]);

  const loadQuestions = useCallback(async () => {
    if (!duelId) return [];

    const { data, error: rpcError } = await supabase.rpc(
      "get_duel_questions",
      { p_duel_id: duelId }
    );

    if (rpcError) throw rpcError;

    const loaded = asArray<DuelRpcRow>(data)
      .map(normalizeQuestion)
      .filter((question) => Boolean(question.question_id) && Boolean(question.text))
      .sort((a, b) => Number(a.order_no ?? 0) - Number(b.order_no ?? 0));

    questionsRef.current = loaded;

    if (mountedRef.current) {
      setQuestions(loaded);
    }

    return loaded;
  }, [duelId]);

  const loadScores = useCallback(async () => {
    if (!duelId) return;

    const { data, error: rpcError } = await supabase.rpc(
      "get_duel_scores",
      { p_duel_id: duelId }
    );

    if (rpcError) {
      console.error("get_duel_scores:", rpcError);
      return;
    }

    const row = firstRow<DuelRpcRow>(data);
    if (!row) return;

    const nextUserScore = Number(row?.user_score ?? 0);
    const nextOpponentScore = Number(row?.opponent_score ?? 0);

    if (!mountedRef.current) return;

    setUserScore(Number.isFinite(nextUserScore) ? nextUserScore : 0);
    setOpponentScore(Number.isFinite(nextOpponentScore) ? nextOpponentScore : 0);
  }, [duelId]);

  const loadTiming = useCallback(async () => {
    if (!duelId) return null;

    const { data, error: rpcError } = await supabase.rpc(
      "get_duel_timing",
      { p_duel_id: duelId }
    );

    if (rpcError) {
      console.error("get_duel_timing:", rpcError);
      return null;
    }

    const raw = firstRow<DuelRpcRow>(data);
    if (!raw) return null;

    const normalized: TimingState = {
      server_now: String(raw?.server_now),
      status: String(raw?.status ?? "waiting") as DuelStatus,
      current_question: Number(raw?.current_question ?? 1),
      total_questions: Number(raw?.total_questions ?? MAX_QUESTIONS),
      question_started_at: raw?.question_started_at ?? null,
      question_deadline_at: raw?.question_deadline_at ?? null,
      match_deadline_at: raw?.match_deadline_at ?? null,
    };

    const knownQuestion = Math.max(
      1,
      duelStateRef.current?.id === duelId
        ? Number(duelStateRef.current.current_question ?? 1)
        : 1,
      Number(timingRef.current?.current_question ?? 1),
      currentIndexRef.current + 1
    );

    if (
      normalized.status === "active" &&
      normalized.current_question < knownQuestion
    ) {
      return timingRef.current;
    }

    timingRef.current = normalized;

    if (!mountedRef.current) return normalized;

    setTiming(normalized);

    const serverNow = new Date(normalized.server_now).getTime();
    if (Number.isFinite(serverNow)) {
      serverOffsetMsRef.current = serverNow - Date.now();
    }

    if (normalized.question_started_at) {
      const startedAt = new Date(normalized.question_started_at).getTime();
      if (Number.isFinite(startedAt)) {
        questionStartedAtRef.current = startedAt;
      }
    }

    if (
      normalized.question_deadline_at &&
      !isAnsweredRef.current &&
      !timeoutProcessingRef.current
    ) {
      const deadlineMs = new Date(normalized.question_deadline_at).getTime();
      if (Number.isFinite(deadlineMs)) {
        const adjustedNow = Date.now() + serverOffsetMsRef.current;
        const remainingMs = Math.max(0, deadlineMs - adjustedNow);
        const remaining = Math.ceil(remainingMs / 1000);

        setTimeLeft((previous) => (previous === remaining ? previous : remaining));
      }
    }

    return normalized;
  }, [duelId]);

  const touchPresence = useCallback(async () => {
    if (!duelId) return;

    const { error: rpcError } = await supabase.rpc(
      "touch_duel_presence",
      { p_duel_id: duelId }
    );

    if (rpcError) {
      console.error("touch_duel_presence:", rpcError);
    }
  }, [duelId]);

  const moveToServerQuestion = useCallback(
    (
      serverQuestionNumber: number,
      nextTiming?: TimingState | null
    ) => {
      const normalizedQuestionNumber = Math.floor(Number(serverQuestionNumber));
      const questionCount = questionsRef.current.length;

      if (
        questionCount === 0 ||
        !Number.isFinite(normalizedQuestionNumber) ||
        normalizedQuestionNumber < 1 ||
        normalizedQuestionNumber > questionCount
      ) {
        return false;
      }

      const knownQuestion = Math.max(
        1,
        duelStateRef.current?.id === duelId
          ? Number(duelStateRef.current.current_question ?? 1)
          : 1,
        Number(timingRef.current?.current_question ?? 1),
        currentIndexRef.current + 1
      );

      if (normalizedQuestionNumber < knownQuestion) {
        return false;
      }

      const localQuestionBeforeSync = currentIndexRef.current + 1;
      const isActualQuestionChange =
        normalizedQuestionNumber !== localQuestionBeforeSync;
      const nextIndex = normalizedQuestionNumber - 1;

      if (isActualQuestionChange) {
        submittingRef.current = false;
        isAnsweredRef.current = false;
        currentIndexRef.current = nextIndex;
      }

      const currentState = duelStateRef.current;
      const safeNextTiming =
        nextTiming &&
        Number(nextTiming.current_question) >= normalizedQuestionNumber
          ? nextTiming
          : timingRef.current;

      if (currentState) {
        const syncedState: DuelState = {
          ...currentState,
          current_question: normalizedQuestionNumber,
          total_questions:
            safeNextTiming?.total_questions ?? currentState.total_questions,
          question_started_at:
            safeNextTiming?.question_started_at ?? currentState.question_started_at,
          updated_at: new Date().toISOString(),
        };

        duelStateRef.current = syncedState;
        if (mountedRef.current) {
          setDuelState(syncedState);
        }
      }

      if (safeNextTiming) {
        timingRef.current = safeNextTiming;
        if (mountedRef.current) {
          setTiming(safeNextTiming);
        }
      }

      if (mountedRef.current && isActualQuestionChange) {
        setCurrentIndex(nextIndex);
        setSelectedOption(null);
        setIsAnswered(false);
        setWaitingForOpponent(false);
        setFeedback(null);
        setScoreBurst(false);
        setTimeLeft(QUESTION_TIME);
        setAnswerLoading(false);
      }

      const startTimestamp =
        safeNextTiming?.question_started_at ??
        currentState?.question_started_at ??
        null;

      if (startTimestamp) {
        const startedAt = new Date(startTimestamp).getTime();
        questionStartedAtRef.current = Number.isFinite(startedAt) ? startedAt : null;
      } else {
        questionStartedAtRef.current = null;
      }

      if (isActualQuestionChange) {
        questionAdvanceNotBeforeRef.current = 0;
      }

      return isActualQuestionChange;
    },
    [duelId]
  );

  const syncToServerQuestion = useCallback(
    async (
      serverQuestionNumber: number,
      providedTiming?: TimingState | null
    ) => {
      const normalizedQuestionNumber = Math.floor(Number(serverQuestionNumber));
      if (!Number.isFinite(normalizedQuestionNumber)) return false;

      const localQuestionNumber = currentIndexRef.current + 1;

      if (
        normalizedQuestionNumber > localQuestionNumber &&
        isAnsweredRef.current &&
        questionAdvanceNotBeforeRef.current > Date.now()
      ) {
        await new Promise<void>((resolve) => {
          setTimeout(
            resolve,
            Math.max(0, questionAdvanceNotBeforeRef.current - Date.now())
          );
        });
      }

      let localQuestions = questionsRef.current;
      if (localQuestions.length < normalizedQuestionNumber) {
        localQuestions = await loadQuestions();
      }

      if (localQuestions.length < normalizedQuestionNumber) {
        console.warn("Server sorusu client soru listesinde yok.", {
          serverQuestionNumber: normalizedQuestionNumber,
          loadedQuestions: localQuestions.length,
        });
        return false;
      }

      let nextTiming = providedTiming ?? null;
      if (!nextTiming) {
        nextTiming = await loadTiming();
      }

      return moveToServerQuestion(normalizedQuestionNumber, nextTiming);
    },
    [loadQuestions, loadTiming, moveToServerQuestion]
  );

  const activateMatchedDuel = useCallback(async () => {
    if (!duelId) return null;

    const { data, error: rpcError } = await supabase.rpc(
      "activate_matched_duel",
      { p_duel_id: duelId }
    );

    if (rpcError) throw rpcError;

    const raw = firstRow<DuelRpcRow>(data);
    if (!raw) throw new Error("Düello başlatılamadı.");

    const freshState = await loadState();
    if (!freshState) return null;

    if (freshState.status === "active") {
      const loaded = await loadQuestions();
      const freshTiming = await loadTiming();

      if (loaded.length >= freshState.current_question) {
        await syncToServerQuestion(freshState.current_question, freshTiming);
      }

      await loadScores();
    }

    return freshState;
  }, [
    duelId,
    loadQuestions,
    loadScores,
    loadState,
    loadTiming,
    syncToServerQuestion,
  ]);

  useEffect(() => {
    activateMatchedDuelRef.current = activateMatchedDuel;
  }, [activateMatchedDuel]);

  const processReward = useCallback(async () => {
    if (
      !duelId ||
      rewardProcessingRef.current ||
      rewardProcessedRef.current
    ) {
      return;
    }

    rewardProcessingRef.current = true;

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "finish_duel_reward_authoritative",
        { p_duel_id: duelId }
      );

      if (rpcError) {
        console.error("finish_duel_reward_authoritative:", rpcError);
        return;
      }

      const raw = firstRow<DuelRpcRow>(data);
      if (raw && mountedRef.current) {
        const reward = Number(
          raw?.reward_amount ?? raw?.reward ?? raw?.credit_reward ?? 0
        );
        const change = Number(
          raw?.rating_change ?? raw?.elo_change ?? 0
        );
        const rating =
          raw?.new_rating ?? raw?.duel_rating ?? null;

        setRewardAmount(Number.isFinite(reward) ? reward : 0);
        setRatingChange(Number.isFinite(change) ? change : 0);
        setNewRating(rating == null ? null : Number(rating));
      }

      rewardProcessedRef.current = true;
      if (mountedRef.current) {
        setRewardProcessed(true);
      }

      await loadScores();
      await loadLeaderboard();
    } finally {
      rewardProcessingRef.current = false;
    }
  }, [duelId, loadLeaderboard, loadScores]);

  const processTimeout = useCallback(async () => {
    if (
      !duelId ||
      timeoutProcessingRef.current ||
      submittingRef.current ||
      (isAnsweredRef.current && !isSystemOpponent)
    ) {
      return;
    }

    timeoutProcessingRef.current = true;

    if (mountedRef.current) {
      setAnswerLoading(true);
    }

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "advance_duel_timeouts",
        { p_duel_id: duelId }
      );

      if (rpcError) {
        console.error("advance_duel_timeouts:", rpcError);
        return;
      }

      const raw = firstRow<DuelRpcRow>(data);
      const rpcStatus = String(
        raw?.duel_status ?? raw?.status ?? ""
      ) as DuelStatus;
      const rpcQuestion = Number(raw?.current_question ?? 0);
      const rpcWinner = raw?.winner_id ? String(raw.winner_id) : null;

      if (rpcStatus === "finished" || rpcStatus === "cancelled") {
        if (mountedRef.current) {
          setFinished(true);
          setWinnerId(rpcWinner);
          setWaitingForOpponent(false);
          setFeedback(null);
        }

        void loadScores();

        await loadState();
        await processReward();
        return;
      }

      /*
       * Süre bittiğinde kritik yol:
       * state + timing + skorları art arda beklemek yerine paralel al.
       * Böylece server bir sonraki soruyu açtığı anda UI doğrudan
       * moveToServerQuestion ile yeni soruya geçer.
       */
      const [freshState, freshTiming] = await Promise.all([
        loadState(),
        loadTiming(),
        loadScores().then(() => null),
      ]).then(([state, timing]) => [state, timing] as const);

      if (!freshState) return;

      if (
        freshState.status === "finished" ||
        freshState.status === "cancelled"
      ) {
        if (mountedRef.current) {
          setFinished(true);
          setWinnerId(freshState.winner_id);
          setWaitingForOpponent(false);
          setFeedback(null);
        }
        await processReward();
        return;
      }

      if (!freshTiming) return;

      const serverQuestion =
        freshState.current_question > 0
          ? freshState.current_question
          : rpcQuestion;
      const localQuestionNumber = currentIndexRef.current + 1;

      if (serverQuestion !== localQuestionNumber) {
        const moved = await syncToServerQuestion(
          serverQuestion,
          freshTiming
        );
        if (moved && mountedRef.current) {
          setWaitingForOpponent(false);
        }
        return;
      }

      if (isSystemOpponent) {
        return;
      }

      if (mountedRef.current) {
        setFeedback({
          type: "timeout",
          title: "Süre doldu",
          text: "Bu soruda cevap veremedin.",
        });
        setWaitingForOpponent(true);
      }
    } catch (timeoutErrorValue: unknown) {
      const timeoutError = getErrorDetails(timeoutErrorValue);
      console.error("processTimeout:", timeoutError);
      if (mountedRef.current) {
        setError(
          timeoutError?.message ??
            "Süre güncellenirken bir hata oluştu."
        );
      }
    } finally {
      timeoutProcessingRef.current = false;
      submittingRef.current = false;
      if (mountedRef.current) {
        setAnswerLoading(false);
      }
    }
  }, [
    duelId,
    isSystemOpponent,
    loadScores,
    loadState,
    loadTiming,
    processReward,
    syncToServerQuestion,
  ]);

  const submitAnswer = useCallback(
    async (answer: string) => {
      const currentState = duelStateRef.current;
      const serverQuestionNumber = Math.max(
        1,
        Math.floor(
          Number(
            currentState?.current_question ??
              timingRef.current?.current_question ??
              1
          )
        )
      );

      const activeIndex = currentIndexRef.current;
      const targetIndex =
        typeof activeIndex === "number" && activeIndex >= 0
          ? activeIndex
          : serverQuestionNumber - 1;
      const question = questionsRef.current[targetIndex];

      if (
        !duelId ||
        !user ||
        !currentState ||
        currentState.status !== "active" ||
        !question ||
        submittingRef.current ||
        timeoutProcessingRef.current ||
        isAnsweredRef.current
      ) {
        return;
      }

      submittingRef.current = true;
      isAnsweredRef.current = true;
      questionAdvanceNotBeforeRef.current = Date.now() + 700;

      if (mountedRef.current) {
        setSelectedOption(answer);
        setAnswerLoading(true);
        setError("");
      }

      try {
        /*
         * Cevap gönderimini gereksiz client-side preflight RPC'leriyle
         * bekletme. submit_duel_answer zaten server-authoritative olarak
         * aktif düello / aktif soru / süre doğrulamasını yapar.
         *
         * Presence güncellemesi kritik yolun dışında çalışır.
         * Client gerçekten gerideyse mevcut "soru senkronizasyonu"
         * recovery akışı aşağıda devreye girer.
         */
        void touchPresence();

        const localTiming =
          timingRef.current;

        const startedAt =
          localTiming?.question_started_at
            ? new Date(
                localTiming.question_started_at
              ).getTime()
            : questionStartedAtRef.current ??
              Date.now();

        const elapsed = Math.max(
          0,
          Math.floor(
            Date.now() -
              (Number.isFinite(startedAt)
                ? startedAt
                : Date.now())
          )
        );

        const responseTimeMs =
          Math.min(
            QUESTION_TIME_MS,
            elapsed
          );

        const { data, error: rpcError } = await supabase.rpc(
          "submit_duel_answer",
          {
            p_duel_id: duelId,
            p_question_id: question.question_id,
            p_answer: answer,
            p_response_time_ms: responseTimeMs,
          }
        );

        if (rpcError) {
          const rpcMessage = String(rpcError?.message ?? "");
          if (
            rpcMessage
              .toLocaleLowerCase("tr-TR")
              .includes("soru senkronizasyonu")
          ) {
            const syncState = await loadState();
            const syncTiming = await loadTiming();
            await loadQuestions();

            if (syncState && syncState.status === "active") {
              await syncToServerQuestion(
                syncState.current_question,
                syncTiming
              );
            }

            submittingRef.current = false;
            isAnsweredRef.current = false;

            if (mountedRef.current) {
              setSelectedOption(null);
              setIsAnswered(false);
              setAnswerLoading(false);
              setWaitingForOpponent(false);
              setError("Soru değişti. Güncel soru yüklendi.");
            }
            return;
          }

          const detailedMessage = [
            rpcError?.message,
            rpcError?.details,
            rpcError?.hint,
          ]
            .filter(Boolean)
            .join(" • ");

          throw new Error(
            detailedMessage || "Cevap server tarafından kabul edilmedi."
          );
        }

        const raw = firstRow<DuelRpcRow>(data);
        if (!raw) {
          throw new Error("Cevap sonucu alınamadı.");
        }

        const rawIsCorrect = raw?.is_correct;
        const answerWasProcessed = typeof rawIsCorrect === "boolean";
        const correct = rawIsCorrect === true;

        const returnedUserScore = Number(raw?.user_score ?? 0);
        const returnedOpponentScore = Number(raw?.opponent_score ?? 0);
        const returnedStatus = String(
          raw?.duel_status ?? raw?.status ?? currentState.status
        ) as DuelStatus;
        const returnedWinner = raw?.winner_id
          ? String(raw.winner_id)
          : null;
        const rpcCurrentQuestion = Number(raw?.current_question ?? 0);

        if (!answerWasProcessed) {
          submittingRef.current = false;
          isAnsweredRef.current = false;

          if (mountedRef.current) {
            setUserScore(
              Number.isFinite(returnedUserScore) ? returnedUserScore : 0
            );
            setOpponentScore(
              Number.isFinite(returnedOpponentScore) ? returnedOpponentScore : 0
            );
            setSelectedOption(null);
            setIsAnswered(false);
            setFeedback(null);
            setWaitingForOpponent(false);
            setError("");
          }

          const syncState = await loadState();
          const syncTiming = await loadTiming();
          await loadQuestions();

          if (!syncState) return;

          if (
            syncState.status === "finished" ||
            syncState.status === "cancelled"
          ) {
            if (mountedRef.current) {
              setFinished(true);
              setWinnerId(syncState.winner_id);
              setWaitingForOpponent(false);
            }
            await loadScores();
            await processReward();
            return;
          }

          if (syncState.status === "active") {
            await syncToServerQuestion(
              syncState.current_question,
              syncTiming
            );
            await loadScores();
          }
          return;
        }

        if (mountedRef.current) {
          setUserScore(
            Number.isFinite(returnedUserScore) ? returnedUserScore : 0
          );
          setOpponentScore(
            Number.isFinite(returnedOpponentScore) ? returnedOpponentScore : 0
          );
          setSelectedOption(answer);
          setIsAnswered(true);
          questionAdvanceNotBeforeRef.current = Date.now() + 500;

          if (streakQuestionRef.current !== question.question_id) {
            streakQuestionRef.current = question.question_id;
            setCorrectStreak((previous) => (correct ? previous + 1 : 0));
          }

          if (correct) {
            setFeedback({
              type: "correct",
              title: `+${POINT_PER_CORRECT} puan`,
              text: "Doğru cevap.",
            });
            setScoreBurst(true);

            if (scoreBurstTimerRef.current) {
              clearTimeout(scoreBurstTimerRef.current);
            }

            scoreBurstTimerRef.current = setTimeout(() => {
              if (mountedRef.current) {
                setScoreBurst(false);
              }
            }, 700);

            void playResultSound("correct");
            try {
              navigator.vibrate?.(24);
            } catch {}
          } else {
            setFeedback({
              type: "wrong",
              title: "Yanlış cevap",
              text: "Bu sorudan puan kazanamadın.",
            });
            setScoreBurst(false);

            void playResultSound("wrong");
            try {
              navigator.vibrate?.([18, 28, 18]);
            } catch {}
          }
        }

        if (
          returnedStatus === "finished" ||
          returnedStatus === "cancelled"
        ) {
          if (mountedRef.current) {
            setFinished(true);
            setWinnerId(returnedWinner);
            setWaitingForOpponent(false);
          }
          await loadState();
          await loadScores();
          await processReward();
          return;
        }

        if (
          rpcCurrentQuestion > 0 &&
          rpcCurrentQuestion !== serverQuestionNumber
        ) {
          const nextTiming = await loadTiming();
          const moved = await syncToServerQuestion(
            rpcCurrentQuestion,
            nextTiming
          );
          if (moved) {
            await loadScores();
            if (mountedRef.current) {
              setWaitingForOpponent(false);
            }
            return;
          }
        }

        const freshState = await loadState();
        if (!freshState) return;

        const freshTiming = await loadTiming();

        if (
          freshState.status === "finished" ||
          freshState.status === "cancelled"
        ) {
          if (mountedRef.current) {
            setFinished(true);
            setWinnerId(freshState.winner_id);
            setWaitingForOpponent(false);
          }
          await processReward();
          return;
        }

        const freshServerQuestion = Number(freshState.current_question);
        const postSubmitLocalQuestionNumber = currentIndexRef.current + 1;

        if (freshServerQuestion !== postSubmitLocalQuestionNumber) {
          const moved = await syncToServerQuestion(
            freshServerQuestion,
            freshTiming
          );
          if (moved) {
            await loadScores();
            if (mountedRef.current) {
              setWaitingForOpponent(false);
            }
            return;
          }
        }

        const submittedQuestionStillVisible =
          questionsRef.current[currentIndexRef.current]?.question_id ===
          question.question_id;

        if (!submittedQuestionStillVisible) {
          return;
        }

        if (mountedRef.current) {
          setWaitingForOpponent(true);
        }
      } catch (submitErrorValue: unknown) {
      const submitError = getErrorDetails(submitErrorValue);
        console.warn("submitAnswer handled:", {
          code: submitError?.code ?? null,
          message: submitError?.message ?? String(submitError ?? ""),
          details: submitError?.details ?? null,
          hint: submitError?.hint ?? null,
        });

        submittingRef.current = false;
        isAnsweredRef.current = false;

        if (mountedRef.current) {
          setSelectedOption(null);
          setIsAnswered(false);
          setAnswerLoading(false);
          setError(
            submitError?.message ?? "Cevap gönderilirken bir hata oluştu."
          );
        }
      } finally {
        submittingRef.current = false;
        if (mountedRef.current) {
          setAnswerLoading(false);
        }
      }
    },
    [
      duelId,
      loadQuestions,
      loadScores,
      loadState,
      loadTiming,
      playResultSound,
      processReward,
      syncToServerQuestion,
      touchPresence,
      user,
    ]
  );

  const handleOptionClick = useCallback(
    (key: string) => {
      if (
        !duelStateRef.current ||
        duelStateRef.current.status !== "active" ||
        isAnsweredRef.current ||
        submittingRef.current ||
        timeoutProcessingRef.current ||
        answerLoading ||
        waitingForOpponent
      ) {
        return;
      }

      void submitAnswer(key);
    },
    [answerLoading, submitAnswer, waitingForOpponent]
  );

  const handleForfeit = useCallback(async () => {
    if (
      !duelId ||
      isFinished ||
      submittingRef.current ||
      timeoutProcessingRef.current
    ) {
      return;
    }

    const confirmed = await confirm({
      title: "Düellodan Ayrıl",
      description:
        "Düellodan ayrılırsan rakibin kazanan olarak belirlenir. Devam etmek istiyor musun?",
      confirmLabel: "Düellodan Ayrıl",
      cancelLabel: "Maça Dön",
      tone: "danger",
    });

    if (!confirmed) return;

    try {
      setAnswerLoading(true);
      const { error: rpcError } = await supabase.rpc(
        "forfeit_duel",
        { p_duel_id: duelId }
      );

      if (rpcError) throw rpcError;

      await loadState();
      await loadScores();
      await loadLeaderboard();
    } catch (forfeitErrorValue: unknown) {
      const forfeitError = getErrorDetails(forfeitErrorValue);
      console.error("forfeit_duel:", forfeitError);
      if (mountedRef.current) {
        setError(
          forfeitError?.message ?? "Düellodan ayrılırken hata oluştu."
        );
      }
    } finally {
      if (mountedRef.current) {
        setAnswerLoading(false);
      }
    }
  }, [confirm, duelId, isFinished, loadLeaderboard, loadScores, loadState]);

  const handleCancelWaiting = useCallback(async () => {
    if (!duelId) return;

    try {
      setAnswerLoading(true);
      const freshState = await loadState();
      if (!freshState) return;

      if (freshState.status !== "waiting") {
        if (mountedRef.current) {
          setWaitingForOpponent(false);
          setError("");
        }
        return;
      }

      const { error: rpcError } = await supabase.rpc(
        "cancel_waiting_duel",
        { p_duel_id: duelId }
      );

      if (rpcError) {
        const recoveredDuelId = await recoverCanonicalDuel();
        if (recoveredDuelId) return;
        throw rpcError;
      }

      if (mountedRef.current) {
        setWaitingForOpponent(false);
      }

      router.replace("/duello");
    } catch (cancelErrorValue: unknown) {
      const cancelError = getErrorDetails(cancelErrorValue);
      console.warn("cancel_waiting_duel handled:", cancelError);
      if (mountedRef.current) {
        setError(
          cancelError?.message ?? "Düello iptal edilirken hata oluştu."
        );
      }
    } finally {
      if (mountedRef.current) {
        setAnswerLoading(false);
      }
    }
  }, [duelId, loadState, recoverCanonicalDuel, router]);

  const initialize = useCallback(async () => {
    if (authLoading) {
      return;
    }

    if (!duelId) {
      if (mountedRef.current) {
        setError("Geçersiz düello bağlantısı.");
        setLoading(false);
      }
      return;
    }

    try {
      setLoading(true);
      setError("");

      const currentUser = await loadUser();
      if (!currentUser) return;

      /*
       * Leaderboard ilk arena çizimi için kritik değil.
       * Kritik yolu bloklamadan arka planda güncelle.
       */
      void loadLeaderboard();

      let freshState =
        await loadState();

      if (!freshState) {
        return;
      }

      if (freshState.status === "waiting") {
        /*
         * Waiting ekranını eşleştirme RPC'si bitmeden göster.
         * Böylece kullanıcı tam ekran spinner'da gereksiz beklemez.
         */
        if (mountedRef.current) {
          setLoading(false);
        }

        const {
          data: matchData,
          error: matchError,
        } = await supabase.rpc(
          "find_duel_match",
          {
            p_user_id:
              currentUser.id,
          }
        );

        if (matchError) {
          if (
            matchError.code !==
            "P0001"
          ) {
            console.error(
              "find_duel_match:",
              matchError
            );
          }
        } else {
          const matchResult =
            firstRow<DuelRpcRow>(
              matchData
            );

          const matchedDuelId =
            matchResult?.duel_id
              ? String(
                  matchResult.duel_id
                )
              : null;

          if (
            matchedDuelId &&
            matchedDuelId !== duelId
          ) {
            router.replace(
              `/duello/${matchedDuelId}`
            );
            return;
          }
        }

        /*
         * find_duel_match aynı duel kaydını waiting -> matched
         * durumuna taşımış olabilir; yalnız bu durumda tekrar oku.
         */
        freshState =
          (await loadState()) ??
          freshState;
      }

      if (
        freshState.status ===
          "matched" ||
        freshState.status ===
          "active" ||
        freshState.status ===
          "finished"
      ) {
        const [
          loaded,
          freshTiming,
        ] = await Promise.all([
          loadQuestions(),
          loadTiming(),
          loadScores(),
        ]);

        if (
          loaded.length >=
          freshState.current_question
        ) {
          await syncToServerQuestion(
            freshState.current_question,
            freshTiming
          );
        }
      } else {
        /*
         * Waiting state için timing ve skor kritik render yolunda değil.
         */
        void loadTiming();
        void loadScores();
      }

      if (
        freshState.question_started_at
      ) {
        const startedAt =
          new Date(
            freshState.question_started_at
          ).getTime();

        if (
          Number.isFinite(
            startedAt
          )
        ) {
          questionStartedAtRef.current =
            startedAt;
        }
      }

      if (
        freshState.status ===
        "finished"
      ) {
        if (mountedRef.current) {
          setFinished(true);
          setWinnerId(
            freshState.winner_id
          );
          setWaitingForOpponent(
            false
          );
        }

        /*
         * Sonuç ekranını ödül RPC'si tamamlanana kadar bloklama.
         * Ödül/rating bilgisi geldiğinde state kendini günceller.
         */
        void processReward();
      }
    } catch (initializeErrorValue: unknown) {
      const initializeError = getErrorDetails(initializeErrorValue);
      console.error("Duel initialize:", initializeError);
      if (mountedRef.current) {
        setError(
          initializeError?.message ??
            "Düello yüklenirken bir hata oluştu."
        );
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [
    authLoading,
    duelId,
    loadLeaderboard,
    loadQuestions,
    loadScores,
    loadState,
    loadTiming,
    loadUser,
    processReward,
    router,
    syncToServerQuestion,
  ]);

  const subscribeRealtime = useCallback(() => {
    if (!duelId) return;

    if (realtimeChannelRef.current) {
      supabase.removeChannel(realtimeChannelRef.current);
      realtimeChannelRef.current = null;
    }

    const channel = supabase
      .channel(`duel-${duelId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "duels",
          filter: `id=eq.${duelId}`,
        },
        async (payload) => {
          if (!mountedRef.current) return;

          if (
            payload?.eventType === "DELETE" ||
            ("event" in payload && payload.event === "DELETE")
          ) {
            if (timerRef.current) {
              clearInterval(timerRef.current);
              timerRef.current = null;
            }
            if (heartbeatRef.current) {
              clearInterval(heartbeatRef.current);
              heartbeatRef.current = null;
            }
            if (timingPollRef.current) {
              clearInterval(timingPollRef.current);
              timingPollRef.current = null;
            }
            if (matchPollRef.current) {
              clearInterval(matchPollRef.current);
              matchPollRef.current = null;
            }
            if (activePollRef.current) {
              clearInterval(activePollRef.current);
              activePollRef.current = null;
            }

            matchPollRunningRef.current = false;
            submittingRef.current = false;
            timeoutProcessingRef.current = false;

            if (realtimeChannelRef.current) {
              const oldChannel = realtimeChannelRef.current;
              realtimeChannelRef.current = null;
              supabase.removeChannel(oldChannel);
            }

            const recoveredDuelId = await recoverCanonicalDuel();
            if (!recoveredDuelId) {
              router.replace("/duello");
            }
            return;
          }

          const row = payload?.new;
          if (!row) return;

          const updatedState = normalizeDuelState(row, duelId);
          const previousState = duelStateRef.current;

          if (
            !updatedState.player_one_name &&
            previousState?.player_one_name
          ) {
            updatedState.player_one_name = previousState.player_one_name;
          }

          if (
            !updatedState.player_two_name &&
            previousState?.player_two_name
          ) {
            updatedState.player_two_name = previousState.player_two_name;
          }

          const previousQuestion = previousState?.current_question ?? null;
          const previousStatus = previousState?.status ?? null;
          const questionChanged =
            previousQuestion !== updatedState.current_question;
          const becameActive =
            updatedState.status === "active" && previousStatus !== "active";

          duelStateRef.current = updatedState;
          if (mountedRef.current) {
            setDuelState(updatedState);
          }

          if (
            updatedState.status === "finished" ||
            updatedState.status === "cancelled"
          ) {
            setFinished(true);
            setWinnerId(updatedState.winner_id);
            setWaitingForOpponent(false);

            if (timerRef.current) {
              clearInterval(timerRef.current);
              timerRef.current = null;
            }

            await loadScores();
            await loadLeaderboard();

            if (updatedState.status === "finished") {
              await processReward();
            }
            return;
          }

          if (updatedState.status === "matched") {
            if (mountedRef.current) {
              setFinished(false);
              setWaitingForOpponent(false);
              setFeedback(null);
            }

            await loadQuestions();
            await loadTiming();
            await loadScores();
            return;
          }

          if (updatedState.status === "active") {
            if (questionsRef.current.length < updatedState.current_question) {
              const loaded = await loadQuestions();
              if (loaded.length < updatedState.current_question) {
                console.warn(
                  "Realtime sonrası server sorusu client listesinde henüz yok.",
                  {
                    serverQuestion: updatedState.current_question,
                    loadedQuestions: loaded.length,
                  }
                );
                return;
              }
            }

            const freshTiming = await loadTiming();

            if (becameActive) {
              setFinished(false);
              submittingRef.current = false;
              isAnsweredRef.current = false;
              timeoutProcessingRef.current = false;
              setAnswerLoading(false);
              setSelectedOption(null);
              setIsAnswered(false);
              setWaitingForOpponent(false);
              setFeedback(null);
              setTimeLeft(QUESTION_TIME);
            }

            if (
              becameActive ||
              (questionChanged && !submittingRef.current)
            ) {
              const moved = await syncToServerQuestion(
                updatedState.current_question,
                freshTiming
              );
              if (moved && mountedRef.current) {
                setWaitingForOpponent(false);
              }
            }

            await loadScores();
            return;
          }

          if (updatedState.status === "waiting") {
            if (mountedRef.current) {
              setWaitingForOpponent(false);
            }
          }

          await loadScores();
        }
      )
      .subscribe((status: string) => {
        if (status === "SUBSCRIBED") {
          console.log("Duel Realtime connected:", duelId);
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("Duel Realtime connection issue:", status);
        }
      });

    realtimeChannelRef.current = channel;
  }, [
    duelId,
    loadLeaderboard,
    loadQuestions,
    loadScores,
    loadTiming,
    processReward,
    recoverCanonicalDuel,
    router,
    syncToServerQuestion,
  ]);

  useEffect(() => {
    mountedRef.current = true;

    const initializeTimer = window.setTimeout(() => {
      if (mountedRef.current) {
        void initialize();
      }
    }, 0);

    return () => {
      window.clearTimeout(initializeTimer);
      mountedRef.current = false;

      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
      if (timingPollRef.current) {
        clearInterval(timingPollRef.current);
        timingPollRef.current = null;
      }
      if (matchPollRef.current) {
        clearInterval(matchPollRef.current);
        matchPollRef.current = null;
      }
      if (matchedReadyPollRef.current) {
        clearInterval(matchedReadyPollRef.current);
        matchedReadyPollRef.current = null;
      }
      if (activePollRef.current) {
        clearInterval(activePollRef.current);
        activePollRef.current = null;
      }

      matchPollRunningRef.current = false;
      submittingRef.current = false;
      timeoutProcessingRef.current = false;

      if (realtimeChannelRef.current) {
        const channel = realtimeChannelRef.current;
        realtimeChannelRef.current = null;
        supabase.removeChannel(channel);
      }
    };
  }, [initialize]);

  useEffect(() => {
    if (!isActive || loading || currentQuestion || questionLoadFailed) return;

    let cancelled = false;

    const recoverQuestions = async () => {
      for (let attempt = 0; attempt < 3 && !cancelled; attempt += 1) {
        try {
          const loaded = await loadQuestions();
          if (cancelled) return;

          const serverQuestion = Math.max(
            1,
            Number(duelStateRef.current?.current_question ?? 1)
          );
          if (loaded.length >= serverQuestion) {
            const freshTiming = await loadTiming();
            if (cancelled) return;
            await syncToServerQuestion(serverQuestion, freshTiming);
            if (!cancelled) setError("");
            return;
          }
        } catch (questionError) {
          console.error("get_duel_questions:", questionError);
        }

        if (attempt < 2) {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, 500);
          });
        }
      }

      if (!cancelled) {
        setQuestionLoadFailed(true);
        setError("Düellonun soruları sunucudan alınamadı.");
      }
    };

    void recoverQuestions();
    return () => {
      cancelled = true;
    };
  }, [
    isActive,
    loading,
    currentQuestion,
    questionLoadFailed,
    loadQuestions,
    loadTiming,
    syncToServerQuestion,
  ]);

  useEffect(() => {
    if (!duelId) return;
    subscribeRealtime();

    return () => {
      if (realtimeChannelRef.current) {
        const channel = realtimeChannelRef.current;
        realtimeChannelRef.current = null;
        supabase.removeChannel(channel);
      }
    };
  }, [duelId, subscribeRealtime]);

  useEffect(() => {
    if (!duelId || !user || !isWaitingMatch) {
      if (matchPollRef.current) {
        clearInterval(matchPollRef.current);
        matchPollRef.current = null;
      }
      matchPollRunningRef.current = false;
      return;
    }

    const pollMatch = async () => {
      if (matchPollRunningRef.current) return;
      matchPollRunningRef.current = true;

      try {
        const state = await loadState();
        if (!state) return;

        if (state.status !== "waiting") {
          if (matchPollRef.current) {
            clearInterval(matchPollRef.current);
            matchPollRef.current = null;
          }

          if (
            state.status === "matched" ||
            state.status === "active" ||
            state.status === "finished"
          ) {
            const loaded = await loadQuestions();
            const freshTiming = await loadTiming();

            if (loaded.length >= state.current_question) {
              await syncToServerQuestion(
                state.current_question,
                freshTiming
              );
            }
          }

          if (mountedRef.current) {
            setWaitingForOpponent(false);
          }

          await loadScores();
          return;
        }

        const { data: matchData, error: matchError } = await supabase.rpc(
          "find_duel_match",
          { p_user_id: user.id }
        );

        if (matchError) {
          if (matchError.code !== "P0001") {
            console.error("find_duel_match:", matchError);
          }
          return;
        }

        const matchResult = firstRow<DuelRpcRow>(matchData);
        const matchedDuelId = matchResult?.duel_id
          ? String(matchResult.duel_id)
          : null;

        if (matchedDuelId && matchedDuelId !== duelId) {
          router.replace(`/duello/${matchedDuelId}`);
          return;
        }

        const freshState = await loadState();
        if (!freshState) return;

        if (freshState.status === "waiting") {
          if (mountedRef.current) {
            setWaitingForOpponent(false);
          }
          return;
        }

        if (
          freshState.status === "matched" ||
          freshState.status === "active" ||
          freshState.status === "finished"
        ) {
          const loaded = await loadQuestions();
          const freshTiming = await loadTiming();

          if (loaded.length >= freshState.current_question) {
            await syncToServerQuestion(
              freshState.current_question,
              freshTiming
            );
          }
        }

        if (mountedRef.current) {
          setWaitingForOpponent(false);
        }

        await loadScores();
      } catch (pollError) {
        console.error("Matchmaking poll:", pollError);
      } finally {
        matchPollRunningRef.current = false;
      }
    };

    void pollMatch();

    matchPollRef.current = setInterval(() => {
      void pollMatch();
    }, 2500);

    return () => {
      if (matchPollRef.current) {
        clearInterval(matchPollRef.current);
        matchPollRef.current = null;
      }
      matchPollRunningRef.current = false;
    };
  }, [
    duelId,
    isWaitingMatch,
    loadQuestions,
    loadScores,
    loadState,
    loadTiming,
    router,
    syncToServerQuestion,
    user,
  ]);

  useEffect(() => {
    if (!duelId || !isActive) {
      if (activePollRef.current) {
        clearInterval(activePollRef.current);
        activePollRef.current = null;
      }
      return;
    }

    let activePollRunning = false;

    const pollActive = async () => {
      if (activePollRunning) return;
      activePollRunning = true;

      try {
        const state = await loadState();
        if (!state) return;

        if (
          state.status === "finished" ||
          state.status === "cancelled"
        ) {
          if (mountedRef.current) {
            setFinished(true);
            setWinnerId(state.winner_id);
            setWaitingForOpponent(false);
          }
          await loadScores();

          if (state.status === "finished") {
            await processReward();
          }
          return;
        }

        if (state.status !== "active") return;

        const freshTiming = await loadTiming();
        if (!freshTiming) return;

        const serverQuestion = Number(state.current_question);
        const localQuestion = currentIndexRef.current + 1;

        if (serverQuestion !== localQuestion) {
          const moved = await syncToServerQuestion(
            serverQuestion,
            freshTiming
          );
          if (moved && mountedRef.current) {
            setWaitingForOpponent(false);
            await loadScores();
          }
          return;
        }

        if (
          submittingRef.current ||
          timeoutProcessingRef.current ||
          (isAnsweredRef.current && !isSystemOpponent)
        ) {
          return;
        }

        if (isSystemOpponent) {
          await processTimeout();
        } else if (freshTiming.question_deadline_at) {
          const deadline = new Date(
            freshTiming.question_deadline_at
          ).getTime();
          const adjustedNow = Date.now() + serverOffsetMsRef.current;

          if (Number.isFinite(deadline) && adjustedNow >= deadline) {
            await processTimeout();
          }
        }
      } catch (pollError) {
        console.error("Active duel poll:", pollError);
      } finally {
        activePollRunning = false;
      }
    };

    void pollActive();

    activePollRef.current = setInterval(
      () => {
        void pollActive();
      },
      isSystemOpponent ? 1000 : 4000
    );

    return () => {
      if (activePollRef.current) {
        clearInterval(activePollRef.current);
        activePollRef.current = null;
      }
      activePollRunning = false;
    };
  }, [
    duelId,
    isActive,
    isSystemOpponent,
    loadScores,
    loadState,
    loadTiming,
    processReward,
    processTimeout,
    syncToServerQuestion,
  ]);

  useEffect(() => {
    if (
      !duelId ||
      !isActive ||
      !isAnswered ||
      !waitingForOpponent
    ) {
      return;
    }

    let cancelled = false;
    let running = false;

    const pollAnsweredWait = async () => {
      if (cancelled || running) return;
      running = true;

      try {
        const state = await loadState();
        if (cancelled || !state) return;

        if (
          state.status === "finished" ||
          state.status === "cancelled"
        ) {
          if (mountedRef.current) {
            setFinished(true);
            setWinnerId(state.winner_id);
            setWaitingForOpponent(false);
          }
          await loadScores();

          if (state.status === "finished") {
            await processReward();
          }
          return;
        }

        if (state.status !== "active") return;

        const serverQuestion = Number(state.current_question);
        const localQuestion = currentIndexRef.current + 1;

        if (
          Number.isFinite(serverQuestion) &&
          serverQuestion > localQuestion
        ) {
          const freshTiming = await loadTiming();
          const moved = await syncToServerQuestion(
            serverQuestion,
            freshTiming
          );
          if (moved) {
            await loadScores();
            if (mountedRef.current) {
              setWaitingForOpponent(false);
            }
          }
        }
      } catch (pollErrorValue: unknown) {
      const pollError = getErrorDetails(pollErrorValue);
        console.warn("Answered wait sync handled:", {
          code: pollError?.code ?? null,
          message: pollError?.message ?? String(pollError ?? ""),
        });
      } finally {
        running = false;
      }
    };

    void pollAnsweredWait();
    const interval = setInterval(() => {
      void pollAnsweredWait();
    }, 600);

    return () => {
      cancelled = true;
      running = false;
      clearInterval(interval);
    };
  }, [
    duelId,
    isActive,
    isAnswered,
    loadScores,
    loadState,
    loadTiming,
    processReward,
    syncToServerQuestion,
    waitingForOpponent,
  ]);

  useEffect(() => {
    if (!duelId || !isActive) {
      if (timingPollRef.current) {
        clearInterval(timingPollRef.current);
        timingPollRef.current = null;
      }
      return;
    }

    void loadTiming();
    timingPollRef.current = setInterval(() => {
      void loadTiming();
    }, 1000);

    return () => {
      if (timingPollRef.current) {
        clearInterval(timingPollRef.current);
        timingPollRef.current = null;
      }
    };
  }, [duelId, isActive, loadTiming]);

  useEffect(() => {
    if (!duelId || !isActive) {
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
      return;
    }

    void touchPresence();
    heartbeatRef.current = setInterval(() => {
      void touchPresence();
    }, 10000);

    return () => {
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
    };
  }, [duelId, isActive, touchPresence]);

  useEffect(() => {
    const unlockAudio = () => {
      try {
        const AudioContextClass =
          window.AudioContext ??
          (
            window as typeof window & {
              webkitAudioContext?: typeof AudioContext;
            }
          ).webkitAudioContext;

        if (!AudioContextClass) return;

        if (!audioContextRef.current) {
          audioContextRef.current = new AudioContextClass();
        }

        const context = audioContextRef.current;
        if (context.state === "suspended") {
          void context.resume().catch(() => {});
        }

        const warmupOscillator = context.createOscillator();
        const warmupGain = context.createGain();
        warmupGain.gain.setValueAtTime(0.0001, context.currentTime);
        warmupOscillator.connect(warmupGain);
        warmupGain.connect(context.destination);
        warmupOscillator.start();
        warmupOscillator.stop(context.currentTime + 0.01);
      } catch {}
    };

    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("touchstart", unlockAudio, { passive: true });

    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("touchstart", unlockAudio);

      const context = audioContextRef.current;
      audioContextRef.current = null;
      if (context) {
        void context.close().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (
      !isActive ||
      isAnswered ||
      waitingForOpponent ||
      timeLeft < 1 ||
      timeLeft > 3 ||
      timing?.current_question !== questionNumber
    ) {
      return;
    }

    const pulseKey = `${questionNumber}:${timeLeft}`;
    if (lastCountdownPulseRef.current === pulseKey) return;

    const playPulse = async () => {
      const context = audioContextRef.current;
      if (!context) return;

      if (context.state === "suspended") {
        try {
          await context.resume();
        } catch {
          return;
        }
      }

      if (context.state !== "running") return;
      if (lastCountdownPulseRef.current === pulseKey) return;

      lastCountdownPulseRef.current = pulseKey;

      try {
        const now = context.currentTime;
        const oscillator = context.createOscillator();
        const gain = context.createGain();

        oscillator.type = "sine";
        const startFrequency =
          timeLeft === 3 ? 210 : timeLeft === 2 ? 185 : 160;

        oscillator.frequency.setValueAtTime(startFrequency, now);
        oscillator.frequency.exponentialRampToValueAtTime(
          Math.max(120, startFrequency - 35),
          now + 0.12
        );

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(
          timeLeft === 1 ? 0.052 : 0.038,
          now + 0.008
        );
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

        oscillator.connect(gain);
        gain.connect(context.destination);

        oscillator.start(now);
        oscillator.stop(now + 0.135);
      } catch {}
    };

    void playPulse();
  }, [
    isActive,
    isAnswered,
    questionNumber,
    timeLeft,
    timing?.current_question,
    waitingForOpponent,
  ]);

  useEffect(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (!isActive || isAnswered || waitingForOpponent) return;
    if (!timing?.question_deadline_at) return;

    const updateTimer = () => {
      const currentTiming = timingRef.current;
      const deadlineMs = new Date(
        currentTiming?.question_deadline_at ?? ""
      ).getTime();

      if (!Number.isFinite(deadlineMs)) return;

      const adjustedNow = Date.now() + serverOffsetMsRef.current;
      const remainingMs = Math.max(0, deadlineMs - adjustedNow);
      const remaining = Math.ceil(remainingMs / 1000);

      if (mountedRef.current) {
        setTimeLeft((previous) => (previous === remaining ? previous : remaining));
      }

      if (
        remainingMs <= 0 &&
        !isAnsweredRef.current &&
        !submittingRef.current &&
        !timeoutProcessingRef.current
      ) {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        void processTimeout();
      }
    };

    updateTimer();
    timerRef.current = setInterval(updateTimer, 200);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [
    isActive,
    isAnswered,
    processTimeout,
    timing?.question_deadline_at,
    waitingForOpponent,
  ]);

  useEffect(() => {
    if (!error) return;
    const timeout = setTimeout(() => {
      if (mountedRef.current) {
        setError("");
      }
    }, 5000);

    return () => {
      clearTimeout(timeout);
    };
  }, [error]);

  return {
    router,
    duelId,
    user,
    authLoading,
    loading,
    duelState,
    questions,
    currentIndex,
    currentQuestion,
    questionNumber,
    totalQuestions,
    progress,
    selectedOption,
    isAnswered,
    waitingForOpponent,
    answerLoading,
    timeLeft,
    feedback,
    correctStreak,
    scoreBurst,
    userScore,
    opponentScore,
    scoreDifference,
    leaderboard,
    currentLeaderboardEntry,
    currentPlayerName,
    opponentPlayerName,
    isSystemOpponent,
    isActive,
    isWaitingMatch,
    isMatched,
    isFinished,
    winnerId,
    rewardAmount,
    ratingChange,
    newRating,
    error,
    setError,
    questionLoadFailed,
    mountedRef,
    matchedReadyPollRef,
    activateMatchedDuelRef,
    handleOptionClick,
    handleForfeit,
    handleCancelWaiting,
  };
}
