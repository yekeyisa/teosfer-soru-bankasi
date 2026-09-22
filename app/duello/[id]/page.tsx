"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clock3,
  Crown,
  Loader2,
  Medal,
  RefreshCw,
  Swords,
  Trophy,
  X,
  Zap,
} from "lucide-react";
// @ts-ignore
import { supabase } from "@/lib/supabaseClient";
import { getDuelLeague } from "@/lib/duelLeague";
import { DUEL_RULES } from "@/lib/exams";
import QuestionTextContent from "@/components/tests/QuestionTextContent";

const QUESTION_TIME = DUEL_RULES.secondsPerQuestion;
const QUESTION_TIME_MS = QUESTION_TIME * 1000;
const POINT_PER_CORRECT = DUEL_RULES.correctPoints;
const MAX_QUESTIONS = DUEL_RULES.questionCount;
const MAX_SCORE = DUEL_RULES.questionCount * DUEL_RULES.correctPoints;
const HUMAN_SEARCH_SECONDS = DUEL_RULES.humanSearchSeconds;

type DuelStatus =
  | "waiting"
  | "matched"
  | "active"
  | "finished"
  | "cancelled";

type DuelState = {
  id: string;
  player_one_id: string;
  player_two_id: string | null;
  player_one_name: string | null;
  player_two_name: string | null;
  status: DuelStatus;
  opponent_type: "human" | "system";
  total_questions: number;
  current_question: number;
  winner_id: string | null;
  winner_side: "player_one" | "player_two" | "system" | "draw" | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  question_started_at: string | null;
  match_expires_at: string | null;
};

type DuelQuestion = {
  id: string;
  question_id: string;
  order_no?: number;
  text: string;
  options: Record<string, string>;
};

type LeaderboardRow = {
  rank: number;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  duel_rating: number;
  duel_wins: number;
  duel_draws: number;
  duel_losses: number;
  is_current_user: boolean;
};

type TimingState = {
  server_now: string;
  status: DuelStatus;
  current_question: number;
  total_questions: number;
  question_started_at: string | null;
  question_deadline_at: string | null;
  match_deadline_at: string | null;
};

type FeedbackState = {
  type: "correct" | "wrong" | "timeout";
  title: string;
  text: string;
};

function asArray<T>(
  value: T | T[] | null | undefined
): T[] {
  if (Array.isArray(value)) {
    return value;
  }

  if (value == null) {
    return [];
  }

  return [value];
}

function firstRow<T>(
  value: T | T[] | null | undefined
): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

function looksLikeSystemOpponent(
  value: string | null | undefined
): boolean {
  const normalized = String(value ?? "")
    .trim()
    .toLocaleLowerCase("tr-TR");

  return (
    normalized.includes("sistem") ||
    normalized.includes("system") ||
    normalized.includes("bot")
  );
}

function normalizeOptions(
  value: unknown
): Record<string, string> {
  let normalizedValue = value;

  if (typeof normalizedValue === "string") {
    try {
      normalizedValue = JSON.parse(normalizedValue);
    } catch {
      return {};
    }
  }

  if (Array.isArray(normalizedValue)) {
    return normalizedValue.reduce<Record<string, string>>(
      (result, item, index) => {
        if (item && typeof item === "object") {
          const option = item as Record<string, unknown>;
          const rawKey =
            option.key ??
            option.id ??
            option.label ??
            String.fromCharCode(65 + index);

          const rawText =
            option.text ??
            option.value ??
            option.content ??
            option.option ??
            "";

          const key = String(rawKey).trim().toUpperCase();
          result[key] = String(rawText ?? "");
          return result;
        }

        const fallbackKey = String.fromCharCode(65 + index);
        result[fallbackKey] = String(item ?? "");
        return result;
      },
      {}
    );
  }

  if (normalizedValue && typeof normalizedValue === "object") {
    return Object.entries(
      normalizedValue as Record<string, unknown>
    ).reduce<Record<string, string>>((result, [key, item]) => {
      if (item && typeof item === "object") {
        const option = item as Record<string, unknown>;
        result[key.trim().toUpperCase()] = String(
          option.text ??
            option.value ??
            option.content ??
            option.option ??
            ""
        );
      } else {
        result[key.trim().toUpperCase()] = String(item ?? "");
      }
      return result;
    }, {});
  }

  return {};
}

function normalizeQuestion(row: any): DuelQuestion {
  const realQuestionId =
    row?.question_id ??
    row?.questions?.id ??
    row?.questions?.question_id ??
    row?.id ??
    "";

  const text =
    row?.text ??
    row?.question ??
    row?.questions?.text ??
    row?.questions?.question ??
    "";

  const options =
    row?.options ??
    row?.questions?.options ??
    {};

  return {
    id: String(realQuestionId),
    question_id: String(realQuestionId),
    order_no:
      typeof row?.order_no === "number"
        ? row.order_no
        : undefined,
    text: String(text),
    options: normalizeOptions(options),
  };
}

function normalizeDuelState(
  row: any,
  fallbackId: string
): DuelState {
  return {
    id: String(row?.id ?? fallbackId),
    player_one_id: String(row?.player_one_id ?? ""),
    player_two_id: row?.player_two_id
      ? String(row.player_two_id)
      : null,
    player_one_name: row?.player_one_name
      ? String(row.player_one_name)
      : null,
    player_two_name: row?.player_two_name
      ? String(row.player_two_name)
      : null,
    status: String(row?.status ?? "waiting") as DuelStatus,
    opponent_type:
      String(row?.opponent_type ?? "human") === "system"
        ? "system"
        : "human",
    total_questions: Number(
      row?.total_questions ?? MAX_QUESTIONS
    ),
    current_question: Number(
      row?.current_question ?? 1
    ),
    winner_id: row?.winner_id
      ? String(row.winner_id)
      : null,
    winner_side: row?.winner_side
      ? (String(row.winner_side) as DuelState["winner_side"])
      : null,
    started_at: row?.started_at ?? null,
    finished_at: row?.finished_at ?? null,
    created_at: row?.created_at ?? null,
    updated_at: row?.updated_at ?? null,
    question_started_at: row?.question_started_at ?? null,
    match_expires_at: row?.match_expires_at ?? null,
  };
}

export default function DuelGamePage() {
  const params = useParams();
  const router = useRouter();

  const duelId =
    typeof params?.id === "string"
      ? params.id
      : Array.isArray(params?.id)
        ? params.id[0]
        : "";

  const [user, setUser] = useState<any>(null);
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
  const realtimeChannelRef = useRef<any>(null);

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

    if (mountedRef.current) {
      setCurrentIndex(0);
      setTiming(null);
      setTimeLeft(QUESTION_TIME);
      setCorrectStreak(0);
      setScoreBurst(false);
    }
  }, [duelId]);

  const questionNumber = Math.max(
    1,
    Math.floor(Number(duelState?.current_question ?? 1)),
    Math.floor(Number(timing?.current_question ?? 1)),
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
    questionNumber >= 1 && questionNumber <= questions.length
      ? questions[questionNumber - 1] ?? null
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

  const opponentUserId = useMemo(() => {
    if (!duelState || !user?.id) {
      return null;
    }

    if (duelState.player_one_id === user.id) {
      return duelState.player_two_id;
    }

    if (duelState.player_two_id === user.id) {
      return duelState.player_one_id;
    }

    return null;
  }, [duelState, user?.id]);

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
        (!opponentUserId ? "Sistem Rakibi" : "Rakip")
      : duelState?.player_one_name ??
        opponentLeaderboardEntry?.full_name ??
        (!opponentUserId ? "Sistem Rakibi" : "Rakip");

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
    const { data, error: authError } = await supabase.auth.getUser();

    if (authError) {
      throw authError;
    }

    if (!data.user) {
      router.replace("/sign-in");
      return null;
    }

    if (mountedRef.current) {
      setUser(data.user);
    }

    return data.user;
  }, [router]);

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
      asArray<any>(data).map((row) => ({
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
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) return null;

      const { data: matchData, error: matchError } = await supabase.rpc(
        "find_duel_match",
        { p_user_id: authData.user.id }
      );

      if (matchError) {
        if (matchError.code !== "P0001") {
          console.warn("canonical duel recovery:", matchError);
        }
        return null;
      }

      const row = firstRow<any>(matchData);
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
  }, [duelId, router]);

  const loadState = useCallback(async () => {
    if (!duelId) return null;

    const { data, error: rpcError } = await supabase.rpc(
      "get_duel_state_authoritative",
      { p_duel_id: duelId }
    );

    if (rpcError) throw rpcError;

    const raw = firstRow<any>(data);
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
      setDuelState(safeNormalized);
      if (
        safeNormalized.status === "finished" ||
        safeNormalized.status === "cancelled"
      ) {
        setFinished(true);
        setWinnerId(safeNormalized.winner_id);
        setWaitingForOpponent(false);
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

    const loaded = asArray<any>(data)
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

    const row = firstRow<any>(data);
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

    const raw = firstRow<any>(data);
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

    const raw = firstRow<any>(data);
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

      const raw = firstRow<any>(data);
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

      const raw = firstRow<any>(data);
      const rpcStatus = String(
        raw?.duel_status ?? raw?.status ?? ""
      ) as DuelStatus;
      const rpcQuestion = Number(raw?.current_question ?? 0);
      const rpcWinner = raw?.winner_id ? String(raw.winner_id) : null;

      await loadScores();

      if (rpcStatus === "finished" || rpcStatus === "cancelled") {
        if (mountedRef.current) {
          setFinished(true);
          setWinnerId(rpcWinner);
          setWaitingForOpponent(false);
          setFeedback(null);
        }
        await loadState();
        await processReward();
        return;
      }

      const freshState = await loadState();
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

      const freshTiming = await loadTiming();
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
    } catch (timeoutError: any) {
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
      let serverQuestionNumber = Math.max(
        1,
        Math.floor(
          Number(
            currentState?.current_question ??
              timingRef.current?.current_question ??
              1
          )
        )
      );

      let question = questionsRef.current[serverQuestionNumber - 1];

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

      if (mountedRef.current) {
        setAnswerLoading(true);
      }

      try {
        await touchPresence();

        const freshStateBeforeSubmit = await loadState();
        if (
          !freshStateBeforeSubmit ||
          freshStateBeforeSubmit.status !== "active"
        ) {
          submittingRef.current = false;
          isAnsweredRef.current = false;
          if (mountedRef.current) {
            setIsAnswered(false);
            setAnswerLoading(false);
          }
          return;
        }

        const freshTimingBeforeSubmit = await loadTiming();
        const freshQuestionsBeforeSubmit = await loadQuestions();

        const latestServerQuestionNumber = Math.max(
          1,
          Math.floor(
            Number(freshStateBeforeSubmit.current_question ?? 1)
          )
        );

        const localQuestionNumber = currentIndexRef.current + 1;

        if (
          latestServerQuestionNumber !== localQuestionNumber ||
          latestServerQuestionNumber !== serverQuestionNumber
        ) {
          await syncToServerQuestion(
            latestServerQuestionNumber,
            freshTimingBeforeSubmit
          );

          submittingRef.current = false;
          isAnsweredRef.current = false;

          if (mountedRef.current) {
            setIsAnswered(false);
            setAnswerLoading(false);
            setWaitingForOpponent(false);
            setError("Soru süresi değişti. Güncel soru yüklendi.");
          }
          return;
        }

        serverQuestionNumber = latestServerQuestionNumber;
        question = freshQuestionsBeforeSubmit[serverQuestionNumber - 1];

        if (!question) {
          throw new Error("Aktif düello sorusu istemcide bulunamadı.");
        }

        const startedAt = freshTimingBeforeSubmit?.question_started_at
          ? new Date(freshTimingBeforeSubmit.question_started_at).getTime()
          : questionStartedAtRef.current ?? Date.now();

        const elapsed = Math.max(
          0,
          Math.floor(Date.now() - startedAt)
        );
        const responseTimeMs = Math.min(QUESTION_TIME_MS, elapsed);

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

        const raw = firstRow<any>(data);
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

        if (mountedRef.current) {
          setWaitingForOpponent(true);
        }
      } catch (submitError: any) {
        console.warn("submitAnswer handled:", {
          code: submitError?.code ?? null,
          message: submitError?.message ?? String(submitError ?? ""),
          details: submitError?.details ?? null,
          hint: submitError?.hint ?? null,
        });

        submittingRef.current = false;
        isAnsweredRef.current = false;

        if (mountedRef.current) {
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

    const confirmed = window.confirm(
      "Düellodan ayrılırsan rakibin kazananı olarak belirlenir. Devam etmek istiyor musun?"
    );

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
    } catch (forfeitError: any) {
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
  }, [duelId, isFinished, loadLeaderboard, loadScores, loadState]);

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
    } catch (cancelError: any) {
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

      await Promise.all([loadLeaderboard(), loadScores()]);

      const state = await loadState();
      if (!state) return;

      if (state.status === "waiting") {
        const { data: matchData, error: matchError } = await supabase.rpc(
          "find_duel_match",
          { p_user_id: currentUser.id }
        );

        if (matchError) {
          if (matchError.code !== "P0001") {
            console.error("find_duel_match:", matchError);
          }
        } else {
          const matchResult = firstRow<any>(matchData);
          const matchedDuelId = matchResult?.duel_id
            ? String(matchResult.duel_id)
            : null;

          if (matchedDuelId && matchedDuelId !== duelId) {
            router.replace(`/duello/${matchedDuelId}`);
            return;
          }
        }
      }

      const freshState = (await loadState()) ?? state;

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
      } else {
        await loadTiming();
      }

      if (freshState.question_started_at) {
        const startedAt = new Date(
          freshState.question_started_at
        ).getTime();
        if (Number.isFinite(startedAt)) {
          questionStartedAtRef.current = startedAt;
        }
      }

      if (freshState.status === "finished") {
        if (mountedRef.current) {
          setFinished(true);
          setWinnerId(freshState.winner_id);
          setWaitingForOpponent(false);
        }
        await processReward();
      }
    } catch (initializeError: any) {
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
        async (payload: any) => {
          if (!mountedRef.current) return;

          if (
            payload?.eventType === "DELETE" ||
            payload?.event === "DELETE"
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

            if (questionChanged || becameActive) {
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
    void initialize();

    return () => {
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

        const matchResult = firstRow<any>(matchData);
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
      } catch (activateError: any) {
        console.error("activate_matched_duel:", activateError);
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
  }, [duelId, isMatched]);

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
          isAnsweredRef.current ||
          submittingRef.current ||
          timeoutProcessingRef.current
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
      } catch (pollError: any) {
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

  if (loading) {
    return (
      <main className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
        <div className="flex min-h-screen items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)]">
              <Loader2 className="h-7 w-7 animate-spin text-[var(--ts-brand)]" />
            </div>
            <div className="text-center">
              <p className="font-semibold">Düello hazırlanıyor</p>
              <p className="mt-1 text-sm text-[var(--ts-text-secondary)]">
                Rakibin ve soruların hazırlanıyor...
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (error && !duelState) {
    return (
      <main className="min-h-screen bg-[var(--ts-bg)] px-4 py-8 text-[var(--ts-text)]">
        <div className="mx-auto flex min-h-[80vh] max-w-xl items-center justify-center">
          <div className="w-full rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-8 text-center shadow-[var(--ts-shadow)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-500/10">
              <X className="h-7 w-7 text-red-500" />
            </div>
            <h1 className="mt-5 text-xl font-bold">Düello yüklenemedi</h1>
            <p className="mt-3 text-sm leading-6 text-[var(--ts-text-secondary)]">
              {error}
            </p>
            <button
              type="button"
              onClick={() => router.back()}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--ts-brand-pressed)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Geri dön
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!isFinished && isWaitingMatch) {
    const waitingRating =
      currentLeaderboardEntry?.duel_rating ?? DUEL_RULES.initialRating;

    return (
      <main className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
        <div className="pointer-events-none fixed inset-0 hidden overflow-hidden">
          <div className="absolute left-1/2 top-[12%] h-72 w-72 -translate-x-1/2 rounded-full bg-[#C1A15D]/[0.10] blur-3xl" />
          <div className="absolute bottom-[12%] right-[-25%] h-72 w-72 rounded-full bg-[#C1A15D]/[0.06] blur-3xl" />
        </div>

        <div className="relative mx-auto flex min-h-screen max-w-xl flex-col px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--ts-brand)]">
              <Swords className="h-3.5 w-3.5" />
              Düello Arenası
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ts-border)] bg-[var(--ts-surface)] px-2.5 py-2 text-[9px] font-bold text-[#159A9C]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#159A9C]" />
              Eşleştirme aktif
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center py-7">
            <section className="relative w-full overflow-hidden rounded-[22px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-7 shadow-[var(--ts-shadow)]">
              <div className="pointer-events-none absolute hidden -right-20 -top-24 h-64 w-64 rounded-full bg-[#C1A15D]/[0.10] blur-3xl" />
              <div className="pointer-events-none absolute hidden -bottom-24 -left-20 h-56 w-56 rounded-full bg-[#C1A15D]/[0.06] blur-3xl" />

              <div className="relative">
                <div className="mx-auto flex h-[92px] w-[92px] items-center justify-center">
                  <div className="absolute h-[92px] w-[92px] animate-ping rounded-full border border-[var(--ts-brand)]/10" />
                  <div className="absolute h-[72px] w-[72px] rounded-full border border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)]" />
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-[18px] border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                    <Swords className="h-6 w-6" />
                  </div>
                </div>

                <div className="mt-5 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--ts-brand)]">
                    Rakip aranıyor
                  </p>
                  <h1 className="mt-2 text-[26px] font-extrabold tracking-[-0.035em] text-[var(--ts-text)]">
                    Dengeli eşleşme hazırlanıyor
                  </h1>
                  <p className="mx-auto mt-3 max-w-sm text-[12px] font-medium leading-5 text-[var(--ts-text-secondary)]">
                    Önce gerçek oyuncu aranır. Yaklaşık {HUMAN_SEARCH_SECONDS} saniye içinde eşleşme olmazsa sistem rakibi devreye girebilir.
                  </p>
                </div>

                <div className="mx-auto mt-6 flex max-w-[290px] items-center justify-center gap-1.5">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--ts-brand)]/25" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--ts-brand)]/25 [animation-delay:180ms]" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--ts-brand)]/25 [animation-delay:360ms]" />
                </div>

                <div className="mt-6 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--ts-text-secondary)]">
                        Senin ratingin
                      </p>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold tracking-[-0.03em] text-[var(--ts-text)]">
                          {waitingRating}
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[var(--ts-brand)]">
                          Rating
                        </span>
                      </div>
                    </div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                      <Crown className="h-4.5 w-4.5" />
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-2 py-3 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Soru
                    </p>
                    <p className="mt-1 text-[16px] font-extrabold text-[var(--ts-text)]">
                      {MAX_QUESTIONS}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-2 py-3 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Süre
                    </p>
                    <p className="mt-1 text-[16px] font-extrabold text-[var(--ts-text)]">
                      {QUESTION_TIME} sn
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-2 py-3 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Doğru
                    </p>
                    <p className="mt-1 text-[16px] font-extrabold text-[var(--ts-brand)]">
                      +{POINT_PER_CORRECT}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3.5 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)]">
                    <RefreshCw className="h-4 w-4 animate-spin text-[var(--ts-brand)]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[var(--ts-text)]">
                      İnsan rakip aranıyor
                    </p>
                    <p className="mt-0.5 text-[9px] font-medium text-[var(--ts-text-secondary)]">
                      Eşleşme uzarsa sistem rakibi sunucu tarafından atanabilir.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCancelWaiting}
                  disabled={answerLoading}
                  className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 text-[11px] font-bold text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-surface-soft)] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {answerLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <X className="h-4 w-4" />
                  )}
                  Aramayı İptal Et
                </button>
              </div>
            </section>
          </div>
        </div>
      </main>
    );
  }

  if (!isFinished && isMatched) {
    const myRating =
      currentLeaderboardEntry?.duel_rating ?? DUEL_RULES.initialRating;
    const opponentRating =
      opponentLeaderboardEntry?.duel_rating ?? DUEL_RULES.initialRating;

    return (
      <main className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
        <div className="pointer-events-none fixed inset-0 hidden overflow-hidden">
          <div className="absolute left-[-25%] top-[18%] h-72 w-72 rounded-full bg-[#C1A15D]/[0.08] blur-3xl" />
          <div className="absolute right-[-25%] top-[18%] h-72 w-72 rounded-full bg-[#C1A15D]/[0.08] blur-3xl" />
        </div>

        <div className="relative mx-auto flex min-h-screen max-w-xl flex-col px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--ts-brand)]">
              <Swords className="h-3.5 w-3.5" />
              Düello Arenası
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ts-border)] bg-[var(--ts-surface)] px-2.5 py-2 text-[9px] font-bold text-[#159A9C]">
              <Check className="h-3.5 w-3.5" />
              {isSystemOpponent ? "Sistem Rakibi" : "Rakip bulundu"}
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center py-7">
            <section className="relative w-full overflow-hidden rounded-[22px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-7 shadow-[var(--ts-shadow)]">
              <div className="pointer-events-none absolute hidden left-1/2 top-0 h-56 w-56 -translate-x-1/2 rounded-full bg-[#C1A15D]/[0.08] blur-3xl" />

              <div className="relative">
                <div className="text-center">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#159A9C]">
                    Eşleşme tamamlandı
                  </p>
                  <h1 className="mt-2 text-[26px] font-extrabold tracking-[-0.035em] text-[var(--ts-text)]">
                    Arena hazır
                  </h1>
                  <p className="mx-auto mt-2 max-w-sm text-[12px] font-medium leading-5 text-[var(--ts-text-secondary)]">
                    Aynı {MAX_QUESTIONS} soruda karşı karşıyasınız. Düello başlıyor.
                  </p>
                </div>

                <div className="mt-7 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <div className="min-w-0 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3 py-4 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                      <Crown className="h-5 w-5" />
                    </div>
                    <p className="mt-3 truncate text-[12px] font-bold text-[var(--ts-text)]">
                      {currentPlayerName}
                    </p>
                    <p className="mt-1 text-[10px] font-semibold text-[var(--ts-text-secondary)]">
                      {myRating} rating
                    </p>
                  </div>

                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] text-[18px] font-extrabold tracking-[-0.04em] text-[var(--ts-brand)]">
                    VS
                  </div>

                  <div className="min-w-0 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3 py-4 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)]">
                      <Swords className="h-5 w-5" />
                    </div>
                    <p className="mt-3 truncate text-[12px] font-bold text-[var(--ts-text)]">
                      {opponentPlayerName}
                    </p>
                    <p className="mt-1 text-[10px] font-semibold text-[var(--ts-text-secondary)]">
                      {isSystemOpponent
                        ? "Sistem eşleşmesi"
                        : `${opponentRating} rating`}
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-2">
                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-2 py-3 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Soru
                    </p>
                    <p className="mt-1 text-[16px] font-extrabold text-[var(--ts-text)]">
                      {MAX_QUESTIONS}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-2 py-3 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Süre
                    </p>
                    <p className="mt-1 text-[16px] font-extrabold text-[var(--ts-text)]">
                      {QUESTION_TIME} sn
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-2 py-3 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Doğru
                    </p>
                    <p className="mt-1 text-[16px] font-extrabold text-[var(--ts-brand)]">
                      +{POINT_PER_CORRECT}
                    </p>
                  </div>
                </div>

                <div className="mt-5 overflow-hidden rounded-full bg-[var(--ts-surface-soft)]">
                  <div className="h-1.5 w-full origin-left animate-[pulse_700ms_ease-in-out_infinite] rounded-full bg-[var(--ts-brand)]/25" />
                </div>

                <div className="mt-3 flex items-center justify-center gap-2 text-[10px] font-bold text-[var(--ts-text-secondary)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ts-brand)]" />
                  Maç başlıyor
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>
    );
  }

  if (!currentQuestion && !isFinished) {
    return (
      <main className="min-h-screen bg-[var(--ts-bg)] px-4 py-8 text-[var(--ts-text)]">
        <div className="mx-auto flex min-h-[80vh] max-w-xl items-center justify-center">
          <div className="w-full rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-8 text-center shadow-[var(--ts-shadow)]">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[var(--ts-brand)]" />
            <h1 className="mt-5 text-xl font-bold">Sorular hazırlanıyor</h1>
            <p className="mt-2 text-sm text-[var(--ts-text-secondary)]">
              Düello soruları server üzerinden yükleniyor.
            </p>
            <button
              type="button"
              onClick={async () => {
                try {
                  const state = await loadState();
                  const loaded = await loadQuestions();
                  const freshTiming = await loadTiming();

                  if (
                    state &&
                    loaded.length >= state.current_question
                  ) {
                    await syncToServerQuestion(
                      state.current_question,
                      freshTiming
                    );
                  }
                  await loadScores();
                } catch (loadError: any) {
                  if (mountedRef.current) {
                    setError(
                      loadError?.message ?? "Sorular yüklenemedi."
                    );
                  }
                }
              }}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)]"
            >
              <RefreshCw className="h-4 w-4" />
              Yenile
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (isFinished) {
    const isCancelled = duelState?.status === "cancelled";

    const didWin =
      !isCancelled &&
      (
        winnerId === user?.id ||
        (isSystemOpponent && duelState?.winner_side === "player_one")
      );

    const isDraw =
      !isCancelled &&
      duelState?.status === "finished" &&
      (
        duelState?.winner_side === "draw" ||
        (!isSystemOpponent && !winnerId && !duelState?.winner_side)
      );

    const displayedRating =
      newRating ??
      currentLeaderboardEntry?.duel_rating ??
      DUEL_RULES.initialRating;

    const resultLeague = getDuelLeague(displayedRating);

    const resultTitle = isCancelled
      ? "Düello iptal edildi"
      : isDraw
        ? "Berabere"
        : didWin
          ? "Düelloyu kazandın"
          : "Düello sona erdi";

    const resultSubtitle = isCancelled
      ? "Bu eşleşme tamamlanmadan kapandı."
      : isDraw
        ? "İki oyuncu da aynı puanda bitirdi."
        : didWin
          ? "Rakibinden daha yüksek skorla tamamladın."
          : "Bu kez rakibin üstün geldi.";

    return (
      <main className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
        <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-5 sm:px-6">
          <div className="flex items-center justify-between">
            <Link
              href="/duello"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 py-2 text-sm font-medium transition hover:bg-[var(--ts-surface-soft)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Arena
            </Link>

            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[var(--ts-brand)]">
              <Trophy className="h-4 w-4" />
              Sonuç
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center py-10">
            <div className="w-full max-w-3xl">
              <div className="overflow-hidden rounded-[24px] border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-[var(--ts-shadow)]">
                <div className="bg-[var(--ts-surface)] p-8 text-center sm:p-12">
                  <div
                    className={[
                      "mx-auto flex h-24 w-24 items-center justify-center rounded-[2rem] border",
                      didWin
                        ? "border-[var(--ts-brand)]/30 bg-[var(--ts-brand-soft)]"
                        : "border-black/10 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.04]",
                    ].join(" ")}
                  >
                    {didWin ? (
                      <Trophy className="h-11 w-11 text-[var(--ts-brand)]" />
                    ) : (
                      <Medal className="h-11 w-11 text-[var(--ts-text-secondary)]" />
                    )}
                  </div>

                  <p className="mt-7 text-xs font-bold uppercase tracking-[0.18em] text-[var(--ts-brand)]">
                    Düello tamamlandı
                  </p>

                  <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">
                    {resultTitle}
                  </h1>

                  <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-[var(--ts-text-secondary)]">
                    {resultSubtitle}
                  </p>
                </div>

                <div className="grid grid-cols-2 border-y border-[var(--ts-border)] sm:grid-cols-3">
                  <div className="p-6 text-center">
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                      Sen
                    </p>
                    <p className="mt-2 text-3xl font-black">{userScore}</p>
                  </div>

                  <div className="border-l border-[var(--ts-border)] p-6 text-center">
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                      {isSystemOpponent ? "Sistem Rakibi" : opponentPlayerName}
                    </p>
                    <p className="mt-2 text-3xl font-black">{opponentScore}</p>
                  </div>

                  <div className="col-span-2 border-t border-[var(--ts-border)] p-6 text-center sm:col-span-1 sm:border-l sm:border-t-0">
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                      Durum
                    </p>
                    <p className="mt-2 text-lg font-black">
                      {isCancelled
                        ? "İptal"
                        : isDraw
                          ? "Beraberlik"
                          : didWin
                            ? "Galibiyet"
                            : "Mağlubiyet"}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 p-6 sm:grid-cols-3 sm:p-8">
                  <div className="rounded-2xl border border-amber-300/40 bg-amber-50/60 p-5 dark:border-amber-400/15 dark:bg-amber-400/[0.06]">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                        <Zap className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[var(--ts-text-secondary)]">
                          Ödül
                        </p>
                        <p className="mt-0.5 text-xl font-black">
                          {isCancelled ? "—" : `+${rewardAmount} Kredi`}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)]">
                        <Crown className="h-5 w-5 text-[var(--ts-brand)]" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[var(--ts-text-secondary)]">
                          Rating
                        </p>
                        <p className="mt-0.5 text-xl font-black">
                          {displayedRating}
                        </p>
                        <p className="mt-0.5 text-[10px] font-bold text-[var(--ts-brand)]">
                          {resultLeague.name} ligi
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)]">
                        <Medal className="h-5 w-5 text-[var(--ts-brand)]" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[var(--ts-text-secondary)]">
                          Rating değişimi
                        </p>
                        <p
                          className={[
                            "mt-0.5 text-xl font-black",
                            ratingChange > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : ratingChange < 0
                                ? "text-red-600 dark:text-red-400"
                                : "",
                          ].join(" ")}
                        >
                          {isCancelled
                            ? "—"
                            : ratingChange > 0
                              ? `+${ratingChange}`
                              : ratingChange}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-t border-[var(--ts-border)] p-6 sm:flex-row sm:p-8">
                  <button
                    type="button"
                    onClick={() => router.push("/duello")}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)]"
                  >
                    <Swords className="h-4 w-4" />
                    Yeni düello
                  </button>

                  <Link
                    href="/duello/siralama"
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-3.5 text-sm font-bold transition hover:bg-[var(--ts-surface-soft)]"
                  >
                    <Trophy className="h-4 w-4" />
                    Sıralama
                  </Link>

                  <Link
                    href="/panel"
                    className="inline-flex flex-1 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-3.5 text-sm font-bold transition hover:bg-[var(--ts-surface-soft)]"
                  >
                    Panele dön
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const optionEntries = Object.entries(currentQuestion?.options ?? {});

  return (
    <main className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
      <div className="mx-auto min-h-screen max-w-4xl px-3 py-3 sm:px-5 sm:py-5">
        <div className="flex min-h-[calc(100vh-24px)] flex-col overflow-hidden rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-[var(--ts-shadow)]">
          <header className="border-b border-[var(--ts-border)] px-4 py-4 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Link
                  href="/duello"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] transition hover:bg-[var(--ts-surface-soft)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Link>

                <div>
                  <div className="flex items-center gap-2">
                    <Swords className="h-4 w-4 text-[var(--ts-brand)]" />
                    <p className="text-xs font-bold uppercase tracking-[0.15em] text-[var(--ts-text-secondary)]">
                      Arena
                    </p>
                  </div>
                  <p className="mt-0.5 text-sm font-black sm:text-base">
                    Düello
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="hidden items-center gap-2 rounded-xl bg-[var(--ts-surface-soft)] px-3 py-2 text-xs font-bold sm:flex">
                  <span className="text-[var(--ts-text-secondary)]">
                    Soru
                  </span>
                  <span>
                    {questionNumber}/{totalQuestions}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleForfeit}
                  disabled={answerLoading}
                  className="rounded-xl border border-[var(--ts-border)] px-3 py-2 text-xs font-semibold text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-surface-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Ayrıl
                </button>
              </div>
            </div>

            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[var(--ts-surface-soft)]">
              <div
                className="h-full rounded-full bg-[var(--ts-brand)] transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </header>

          <section className="grid grid-cols-3 border-b border-[var(--ts-border)] bg-[var(--ts-surface)]">
            <div className="p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                  <Crown className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--ts-text-secondary)]">
                    Sen
                  </p>
                  <p className="text-2xl font-black">{userScore}</p>
                </div>
              </div>
            </div>

            <div className="border-x border-[var(--ts-border)] p-4 text-center sm:p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--ts-text-secondary)]">
                Fark
              </p>
              <p
                className={[
                  "mt-1 text-xl font-black",
                  scoreDifference > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : scoreDifference < 0
                      ? "text-red-600 dark:text-red-400"
                      : "",
                ].join(" ")}
              >
                {scoreDifference > 0
                  ? `+${scoreDifference}`
                  : scoreDifference}
              </p>
            </div>

            <div className="p-4 sm:p-5">
              <div className="flex items-center justify-end gap-3 text-right">
                <div className="min-w-0">
                  <div className="flex items-center justify-end gap-1.5">
                    <p className="truncate text-xs font-semibold text-[var(--ts-text-secondary)]">
                      {opponentPlayerName}
                    </p>
                    {isSystemOpponent && (
                      <span className="shrink-0 rounded-md border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-[var(--ts-brand)]">
                        Sistem
                      </span>
                    )}
                  </div>
                  <p className="text-2xl font-black">{opponentScore}</p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)]">
                  <Medal className="h-5 w-5" />
                </div>
              </div>
            </div>
          </section>

          <section className="flex flex-1 flex-col">
            <div className="flex flex-1 items-center px-4 py-6 sm:px-8 sm:py-10 lg:px-14">
              <div className="mx-auto w-full max-w-4xl">
                <div className="rounded-[18px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 sm:p-7">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--ts-brand)]">
                      Soru {questionNumber}/{totalQuestions}
                    </p>
                    <div
                      className={[
                        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-black tabular-nums",
                        timeLeft <= 3
                          ? "border-red-500/25 bg-red-500/[0.07] text-red-500 motion-safe:animate-pulse"
                          : timeLeft <= 5
                            ? "border-amber-300/50 bg-amber-50/50 text-amber-700 dark:border-amber-400/20 dark:bg-amber-400/[0.06] dark:text-amber-300"
                            : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)]",
                      ].join(" ")}
                      aria-label={`Kalan süre ${timeLeft} saniye`}
                    >
                      <Clock3 className="h-3 w-3" />
                      <span>{timeLeft} sn</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] font-bold text-[var(--ts-brand)]">
                      ?
                    </div>
                    <div className="min-w-0 flex-1">
                      <QuestionTextContent
                        text={currentQuestion?.text ?? "Soru yükleniyor..."}
                        options={currentQuestion?.options}
                        compact
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid gap-3">
                  {optionEntries.map(([key, value]) => {
                    const selected = selectedOption === key;

                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={
                          isAnswered ||
                          answerLoading ||
                          waitingForOpponent
                        }
                        onClick={() => handleOptionClick(key)}
                        className={[
                          "group relative flex min-h-[72px] w-full items-center gap-4 overflow-visible rounded-[16px] border p-4 text-left transition duration-200",
                          selected && feedback?.type === "correct"
                            ? "border-emerald-400/70 bg-[var(--ts-surface)]"
                            : selected && feedback?.type === "wrong"
                              ? "border-rose-400/70 bg-[var(--ts-surface)]"
                              : selected
                                ? "border-[var(--ts-brand)] bg-[var(--ts-brand-soft)]"
                                : "border-[var(--ts-border)] bg-[var(--ts-surface)] hover:border-[var(--ts-brand)]/35 hover:bg-[var(--ts-surface-soft)]",
                          isAnswered || waitingForOpponent
                            ? "cursor-default"
                            : "cursor-pointer",
                        ].join(" ")}
                      >
                        <span
                          className={[
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-black transition",
                            selected && feedback?.type === "correct"
                              ? "bg-emerald-500 text-white"
                              : selected && feedback?.type === "wrong"
                                ? "bg-red-500 text-white"
                                : selected
                                  ? "bg-[var(--ts-brand)] text-white"
                                  : "border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] group-hover:border-[var(--ts-brand)]/30 group-hover:text-[var(--ts-brand)]",
                          ].join(" ")}
                        >
                          {key}
                        </span>

                        <span className="flex-1 text-sm font-semibold leading-6 sm:text-base">
                          {value}
                        </span>

                        {selected && (
                          <Check
                            className={[
                              "h-5 w-5 shrink-0",
                              feedback?.type === "correct"
                                ? "text-emerald-500"
                                : feedback?.type === "wrong"
                                  ? "text-red-500"
                                  : "text-[var(--ts-brand)]",
                            ].join(" ")}
                          />
                        )}

                        {selected &&
                          feedback?.type === "correct" &&
                          scoreBurst && (
                            <span className="pointer-events-none absolute -right-1 -top-4 z-20 rounded-full border border-emerald-400/30 bg-emerald-500 px-2.5 py-1 text-xs font-black text-white shadow-lg motion-safe:animate-bounce">
                              +{POINT_PER_CORRECT}
                            </span>
                          )}
                      </button>
                    );
                  })}
                </div>

                {feedback ? (
                  <div
                    className={[
                      "mt-5 flex items-start gap-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 py-4 transition",
                      feedback.type === "correct"
                        ? "border-emerald-400/45 bg-[var(--ts-surface)]"
                        : feedback.type === "timeout"
                          ? "border-amber-300/45 bg-[var(--ts-surface)]"
                          : "border-rose-400/45 bg-[var(--ts-surface)]",
                    ].join(" ")}
                  >
                    <div
                      className={[
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                        feedback.type === "correct"
                          ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : feedback.type === "timeout"
                            ? "bg-amber-50 text-amber-700 dark:bg-amber-400/[0.06] dark:text-amber-300"
                            : "bg-red-500/10 text-red-600 dark:text-red-400",
                      ].join(" ")}
                    >
                      {feedback.type === "correct" ? (
                        <Check className="h-5 w-5" />
                      ) : feedback.type === "timeout" ? (
                        <Clock3 className="h-5 w-5" />
                      ) : (
                        <X className="h-5 w-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-black">
                          {feedback.title}
                        </p>
                        {feedback.type === "correct" &&
                          correctStreak >= 2 && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/50 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:border-amber-400/20 dark:bg-amber-400/[0.06] dark:text-amber-300">
                              <Zap className="h-3 w-3" />
                              {correctStreak} seri
                            </span>
                          )}
                      </div>

                      <p className="mt-0.5 text-xs text-[var(--ts-text-secondary)]">
                        {waitingForOpponent
                          ? "Cevabın kilitlendi · Rakibinin cevabı bekleniyor."
                          : feedback.text}
                      </p>
                    </div>

                    {waitingForOpponent && (
                      <Loader2 className="mt-1 h-4 w-4 shrink-0 animate-spin text-[var(--ts-brand)]" />
                    )}
                  </div>
                ) : waitingForOpponent ? (
                  <div className="mt-5 flex items-center gap-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 py-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)]">
                      <Loader2 className="h-5 w-5 animate-spin text-[var(--ts-brand)]" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">Cevabın alındı</p>
                      <p className="mt-0.5 text-xs text-[var(--ts-text-secondary)]">
                        Rakibinin cevabı bekleniyor.
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <footer className="border-t border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 py-4 sm:px-8">
              <div className="mx-auto flex max-w-4xl items-center justify-start">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ts-text-secondary)]">
                  <Zap className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                  Her doğru cevap +{POINT_PER_CORRECT} puan · Maksimum {MAX_SCORE} puan
                </div>
              </div>
            </footer>
          </section>
        </div>
      </div>

      {error && (
        <div className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-24px)] max-w-md -translate-x-1/2 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 py-3 shadow-xl">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/10">
              <X className="h-4 w-4 text-red-500" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold">İşlem başarısız</p>
              <p className="mt-0.5 text-xs leading-5 text-[var(--ts-text-secondary)]">
                {error}
              </p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}