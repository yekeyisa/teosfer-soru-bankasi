"use client";

import { getErrorDetails } from "@/lib/error-details";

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
  Scale,
  Trophy,
  TrendingUp,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { getDuelLeague } from "@/lib/duelLeague";
import { DUEL_RULES } from "@/lib/exams";
import QuestionTextContent from "@/components/tests/QuestionTextContent";

const QUESTION_TIME = DUEL_RULES.secondsPerQuestion;
const QUESTION_TIME_MS = QUESTION_TIME * 1000;
const POINT_PER_CORRECT = DUEL_RULES.correctPoints;
const MAX_QUESTIONS = DUEL_RULES.questionCount;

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
  user_score: number;
  opponent_score: number;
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

function DuelArenaIcon({
  className = "h-4 w-4",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M8.3 6.4 5.7 3.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M15.7 6.4 18.3 3.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M9.2 7.3 4.3 12.2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M14.8 7.3 19.7 12.2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M9.7 11.6 5.9 15.4"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M14.3 11.6 18.1 15.4"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M11 9.5 7.8 6.3"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M13 9.5 16.2 6.3"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M10.2 14.2 7.1 17.3"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M13.8 14.2 16.9 17.3"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M9.3 19.1 11.3 17.1"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M14.7 19.1 12.7 17.1"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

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


type DuelRpcRow = Partial<Omit<DuelState, "status">> & {
  status?: string;
  question_id?: string;
  text?: string;
  question?: string;
  options?: unknown;
  order_no?: number;
  questions?: { id?: string; question_id?: string; text?: string; question?: string; options?: unknown };
  rank?: number;
  user_id?: string;
  full_name?: string;
  avatar_url?: string | null;
  duel_rating?: number;
  duel_wins?: number;
  duel_id?: string;
  server_now?: string;
  question_deadline_at?: string | null;
  match_deadline_at?: string | null;
  question_duration_seconds?: number;
  reward_amount?: number;
  reward?: number;
  credit_reward?: number;
  rating_change?: number;
  elo_change?: number;
  duel_status?: string;
  is_correct?: boolean | null;
  [key: string]: unknown;
};

function normalizeQuestion(row: DuelRpcRow): DuelQuestion {
  const realQuestionId =
    row?.question_id ??
    row?.questions?.id ??
    row?.questions?.question_id ??
    row?.id ??
    "";

  const text =
    row?.question_text ??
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
  row: DuelRpcRow,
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
    user_score: Number(
      row?.user_score ?? 0
    ),
    opponent_score: Number(
      row?.opponent_score ?? 0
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

      const targetIndex = typeof currentIndex === 'number' && currentIndex >= 0 ? currentIndex : serverQuestionNumber - 1;
      const question = questionsRef.current[targetIndex] ?? questions[targetIndex];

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

  if (!loading && error && !duelState) {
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

  const waitingForQuestions = isActive && !currentQuestion && !questionLoadFailed;

  if (!isFinished && (loading || isWaitingMatch || isMatched || waitingForQuestions)) {
    const connecting = loading && !isWaitingMatch && !isMatched;
    const waitingRating =
      currentLeaderboardEntry?.duel_rating ?? DUEL_RULES.initialRating;

    const playerInitial =
      currentPlayerName
        .trim()
        .charAt(0)
        .toLocaleUpperCase("tr-TR") || "S";

    return (
      <main className="min-h-screen bg-[var(--ts-bg)] px-4 py-8 text-[var(--ts-text)]">
        <div className="mx-auto flex min-h-[80vh] w-full max-w-[440px] items-center justify-center">
          <section className="relative w-full overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] p-5 text-white shadow-[0_18px_40px_-32px_rgba(9,58,102,0.78)] sm:p-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-14 -top-16 h-40 w-40 rounded-full bg-white/[0.08] blur-2xl"
            />

            <div className="relative">
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.10] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#C7E4EF]">
                  <DuelArenaIcon className="h-3.5 w-3.5" />
                  Düello Arenası
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.08] px-2.5 py-1.5 text-[9px] font-semibold text-[#D8EEF4]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#74D3D6] motion-safe:animate-pulse" />
                  {connecting
                    ? "Bağlantı kuruluyor"
                    : waitingForQuestions
                      ? "Düello açılıyor"
                    : isMatched
                      ? "Eşleşme tamamlandı"
                      : "Eşleştirme aktif"}
                </div>
              </div>

              <div className="mt-5 text-center">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#BFEAF2]">
                  {connecting
                    ? "Düello açılıyor"
                    : waitingForQuestions
                      ? "Rakip bulundu"
                    : isMatched
                      ? "Rakip bulundu"
                      : "Rakip aranıyor"}
                </p>

                <h1 className="mt-2 text-[21px] font-extrabold tracking-[-0.025em] text-white">
                  {connecting
                    ? "Eşleşme kontrol ediliyor"
                    : waitingForQuestions
                      ? "İlk soru açılıyor"
                    : isMatched
                      ? "İlk soru açılıyor"
                      : "Rakip aranıyor"}
                </h1>
                <p className="mt-2 text-[11px] font-medium text-white/[0.75]" aria-live="polite">
                  {connecting
                    ? "Mevcut düellon kontrol ediliyor."
                    : waitingForQuestions
                      ? "Karşılaşma başlıyor."
                    : isMatched
                      ? "Rakip bulundu; karşılaşma başlıyor."
                      : "Rakip bulunduğunda sorular doğrudan açılacak."}
                </p>
              </div>

              <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-stretch gap-3">
                <div className="min-w-0 rounded-[16px] border border-white/[0.14] bg-white/[0.96] p-3 text-center text-[var(--ts-text)]">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#EDF4FC] text-sm font-extrabold text-[#0E467C]">
                    {playerInitial}
                  </div>

                  <p className="mt-2 truncate text-[11px] font-bold">
                    {connecting ? "Sen" : currentPlayerName}
                  </p>

                  <p className="mt-1 text-[10px] font-semibold tabular-nums text-[var(--ts-text-secondary)]">
                    {connecting ? "Rating kontrol ediliyor" : `${waitingRating} Rating`}
                  </p>
                </div>

                <div className="flex items-center justify-center">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.10] text-[10px] font-extrabold text-white">
                    VS
                  </div>
                </div>

                <div
                  className={[
                    "min-w-0 rounded-[16px] p-3 text-center",
                    isMatched || waitingForQuestions
                      ? "border border-white/[0.14] bg-white/[0.96] text-[var(--ts-text)]"
                      : "border border-dashed border-white/[0.28] bg-white/[0.10] text-white",
                  ].join(" ")}
                >
                  {isMatched || waitingForQuestions ? (
                    <>
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E8F7F8] text-sm font-extrabold text-[#117C91]">
                        {opponentPlayerName
                          .trim()
                          .charAt(0)
                          .toLocaleUpperCase("tr-TR") || "R"}
                      </div>

                      <p className="mt-2 truncate text-[11px] font-bold">
                        {opponentPlayerName}
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.10]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#BFEAF2]" />
                      </div>

                      <p className="mt-2 text-[11px] font-bold text-white">
                        {connecting ? "Eşleşme kontrol ediliyor" : "Rakip aranıyor…"}
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-white/[0.10] bg-white/[0.08] px-3 py-2.5 text-center">
                <p className="text-[11px] font-semibold tabular-nums text-[#D8EEF4]">
                  {MAX_QUESTIONS} soru
                  {" · "}
                  {QUESTION_TIME} sn
                </p>
              </div>

              <div className="mt-3 flex items-center justify-center gap-2 text-[10px] font-semibold" aria-label="Düello aşamaları">
                <span className={connecting ? "text-white" : "text-white/[0.55]"}>Bağlan</span>
                <span aria-hidden="true" className="text-white/[0.4]">→</span>
                <span className={!connecting && isWaitingMatch ? "text-white" : "text-white/[0.55]"}>Rakip ara</span>
                <span aria-hidden="true" className="text-white/[0.4]">→</span>
                <span className={isMatched || waitingForQuestions ? "text-white" : "text-white/[0.55]"}>İlk soru</span>
              </div>

              {!connecting ? (
                <button
                  type="button"
                  onClick={handleCancelWaiting}
                  disabled={answerLoading}
                  className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.16] bg-white/[0.95] text-[12px] font-bold text-[#0E467C] transition-[background-color,transform] hover:bg-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {answerLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <X className="h-4 w-4" strokeWidth={1.8} />
                  )}
                  Aramayı İptal Et
                </button>
              ) : null}
            </div>
          </section>
        </div>
      </main>
    );
  }

  if (!currentQuestion && !isFinished) {
    return (
      <main className="min-h-screen bg-[var(--ts-bg)] px-4 py-8 text-[var(--ts-text)]">
        <div className="mx-auto flex min-h-[80vh] max-w-xl items-center justify-center">
          <div className="w-full rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-8 text-center shadow-[var(--ts-shadow)]">
            <h1 className="text-xl font-bold">Düello açılamadı</h1>
            <p className="mt-2 text-sm text-[var(--ts-text-secondary)]">
              {error || "Düello verileri alınamadı."}
            </p>
            <button
              type="button"
              onClick={() => router.replace("/duello")}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Düelloya dön
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (isFinished) {
    const isCancelled =
      duelState?.status === "cancelled";

    const didWin =
      !isCancelled &&
      (
        winnerId === user?.id ||
        (isSystemOpponent &&
          duelState?.winner_side === "player_one")
      );

    const isDraw =
      !isCancelled &&
      duelState?.status === "finished" &&
      (
        duelState?.winner_side === "draw" ||
        (!isSystemOpponent &&
          !winnerId &&
          !duelState?.winner_side)
      );

    const displayedRating =
      newRating ??
      currentLeaderboardEntry?.duel_rating ??
      DUEL_RULES.initialRating;

    const resultLeague =
      getDuelLeague(
        displayedRating
      );

    const userLedOnScore =
      userScore > opponentScore;

    const opponentLedOnScore =
      opponentScore > userScore;

    const scoresAreEqual =
      userScore === opponentScore;

    const resultTitle =
      isCancelled
        ? "Düello İptal Edildi"
        : isDraw
          ? "Berabere Bitti"
          : didWin
            ? "Düelloyu Kazandın!"
            : "Düello Sona Erdi";

    /*
     * Sonuç authoritative winner_side üzerinden belirlenmeye devam eder.
     * Ancak açıklama, ekranda görünen skorla çelişen bir üstünlük iddiası
     * üretmez. Örn. skor 0-0 iken "rakibin üstün geldi" yazılmaz.
     */
    const resultSubtitle =
      isCancelled
        ? "Eşleşme tamamlanmadan kapandı."
        : isDraw
          ? "İki taraf da eşit puan aldı."
          : didWin
            ? userLedOnScore
              ? "Rakibinden daha yüksek puanla karşılaşmayı tamamladın."
              : scoresAreEqual
                ? "Karşılaşma senin lehine sonuçlandı."
                : "Karşılaşma senin lehine sonuçlandı."
            : opponentLedOnScore
              ? "Rakip daha yüksek puanla karşılaşmayı tamamladı."
              : scoresAreEqual
                ? "Skor eşit olmasına rağmen karşılaşma rakip lehine sonuçlandı."
                : "Karşılaşma rakip lehine sonuçlandı.";

    const resultStatus =
      isCancelled
        ? "İptal"
        : isDraw
          ? "Beraberlik"
          : didWin
            ? "Galibiyet"
            : "Mağlubiyet";

    const resultIcon = isCancelled ? (
      <XCircle
        className="h-6 w-6 text-white"
        strokeWidth={1.8}
      />
    ) : isDraw ? (
      <Scale
        className="h-6 w-6 text-[#BFEAF2]"
        strokeWidth={1.8}
      />
    ) : didWin ? (
      <Trophy
        className="h-6 w-6 text-[#F4C466]"
        strokeWidth={1.8}
      />
    ) : (
      <DuelArenaIcon className="h-6 w-6 text-white" />
    );

    return (
      <main className="min-h-screen bg-[var(--ts-bg)] px-4 py-4 text-[var(--ts-text)]">
        <div className="mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-xl items-center justify-center">
          <section className="w-full overflow-hidden rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-[var(--ts-shadow)]">
            <div className="relative bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] px-4 py-4 text-center text-white sm:px-5 sm:py-5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-white/[0.08] blur-2xl"
              />

              <div className="relative">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.14] bg-white/[0.10]">
                  {resultIcon}
                </div>

                <h1 className="mt-3 text-[24px] font-extrabold tracking-[-0.03em] text-white sm:text-[26px]">
                  {resultTitle}
                </h1>

                <p className="mx-auto mt-1.5 max-w-sm text-[12px] leading-[1.45] text-white/[0.68]">
                  {resultSubtitle}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 border-b border-[var(--ts-border)]">
              <div className="px-3 py-3 text-center">
                <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                  Sen
                </p>
                <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[#0E467C]">
                  {userScore}
                </p>
              </div>

              <div className="border-x border-[var(--ts-border)] px-3 py-3 text-center">
                <p className="truncate text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                  {isSystemOpponent
                    ? "Rakip"
                    : opponentPlayerName}
                </p>
                <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[#117C91]">
                  {opponentScore}
                </p>
              </div>

              <div className="px-3 py-3 text-center">
                <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                  Durum
                </p>
                <p className="mt-1 text-[13px] font-extrabold">
                  {resultStatus}
                </p>
              </div>
            </div>

            <div className="grid gap-2.5 p-4 sm:grid-cols-3 sm:p-4">
              <div className="rounded-[14px] border border-[#C7E4EF] bg-[#F4FAFC] p-3 dark:border-[#74D3D6]/20 dark:bg-[#117C91]/[0.06]">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F7F8] text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]">
                    <Zap
                      className="h-4 w-4"
                      strokeWidth={1.8}
                    />
                  </div>

                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-[var(--ts-text-secondary)]">
                      Ödül
                    </p>
                    <p className="mt-0.5 truncate text-[16px] font-extrabold text-[#0E467C] dark:text-[#BFEAF2]">
                      {isCancelled
                        ? "—"
                        : rewardAmount > 0
                          ? `+${rewardAmount} Kredi`
                          : "Ödül yok"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-[14px] border border-[var(--ts-border)] bg-[var(--ts-bg)] p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDF4FC]">
                    <Crown
                      className="h-[18px] w-[18px] text-[#0E5A86]"
                      strokeWidth={1.8}
                    />
                  </div>

                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-[var(--ts-text-secondary)]">
                      Rating
                    </p>
                    <p className="mt-0.5 text-[16px] font-extrabold tabular-nums">
                      {displayedRating}
                    </p>
                    <p className="mt-0.5 truncate text-[9px] font-bold text-[#0E5A86]">
                      {resultLeague.name} ligi
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-[14px] border border-[var(--ts-border)] bg-[var(--ts-bg)] p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F7F8]">
                    <TrendingUp
                      className="h-[18px] w-[18px] text-[#117C91]"
                      strokeWidth={1.8}
                    />
                  </div>

                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-[var(--ts-text-secondary)]">
                      Rating değişimi
                    </p>
                    <p
                      className={[
                        "mt-0.5 text-[16px] font-extrabold tabular-nums",
                        ratingChange > 0
                          ? "text-[#059669]"
                          : ratingChange < 0
                            ? "text-[#C85C5C]"
                            : "text-[var(--ts-text-secondary)]",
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

            <div className="border-t border-[var(--ts-border)] p-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    router.replace(
                      "/duello"
                    )
                  }
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[linear-gradient(180deg,#2EA9E4,#168BC7)] px-4 text-[14px] font-bold text-white shadow-[0_9px_22px_-17px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-white/[0.12] transition-[filter,transform] hover:brightness-105 active:scale-[0.995] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                  <DuelArenaIcon className="h-4 w-4" />
                  Yeni Düello
                </button>

                <Link
                  href="/duello/siralama"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 text-[13px] font-bold text-[var(--ts-text)] transition-colors hover:bg-[var(--ts-surface-soft)]"
                >
                  <Trophy
                    className="h-4 w-4 text-[#0E5A86]"
                    strokeWidth={1.8}
                  />
                  Sıralama
                </Link>
              </div>

              <Link
                href="/duello"
                className="mt-2 flex min-h-8 items-center justify-center text-[11px] font-semibold text-[#0E5A86] transition-opacity hover:opacity-80"
              >
                Düello Paneline Dön
              </Link>
            </div>
          </section>
        </div>
      </main>
    );
  }

  const optionEntries =
    Object.entries(
      currentQuestion?.options ?? {}
    );

  const scoreTotal =
    userScore +
    opponentScore;

  const userScoreShare =
    scoreTotal > 0
      ? Math.min(
          95,
          Math.max(
            5,
            (userScore /
              scoreTotal) *
              100
          )
        )
      : 50;

  const opponentScoreShare =
    100 -
    userScoreShare;

  const playerInitial =
    currentPlayerName
      .trim()
      .charAt(0)
      .toLocaleUpperCase("tr-TR") ||
    "S";

  const opponentInitial =
    opponentPlayerName
      .trim()
      .charAt(0)
      .toLocaleUpperCase("tr-TR") ||
    "R";

  return (
    <main className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
      <div className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6">
        {/* =====================================================
            HEADER — TEOSFER soru çözme standardı
            ===================================================== */}
        <header className="sticky top-0 z-30 -mx-4 bg-[var(--ts-bg)]/95 px-4 pb-3 pt-1 backdrop-blur-xl sm:-mx-6 sm:px-6">
          <div className="flex h-[52px] items-center gap-3">
            <button
              type="button"
              onClick={handleForfeit}
              disabled={answerLoading}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#0E467C] transition-colors hover:bg-[#EDF4FC] disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-100 dark:hover:bg-white/[0.05]"
              aria-label="Düellodan ayrıl"
            >
              <ArrowLeft
                className="h-5 w-5"
                strokeWidth={1.8}
              />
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
              <Clock3
                className="h-4 w-4"
                strokeWidth={1.8}
              />
              <span>
                {timeLeft} sn
              </span>
            </div>
          </div>

          <div className="h-[3px] overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-[#168BC7] transition-[width] duration-200 ease-out"
              style={{
                width: `${progress}%`,
              }}
            />
          </div>
        </header>

        {/* =====================================================
            LIVE VS BAR — lobby arena renk sisteminin kompakt hali
            ===================================================== */}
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
                <p className="text-[10px] font-medium leading-none text-[#C7E4EF]">
                  Sen
                </p>
                <p className="mt-1 text-[14px] font-extrabold leading-none tabular-nums text-white">
                  {userScore}
                </p>
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex items-center justify-center">
                <span className="text-[9px] font-bold tabular-nums text-white/[0.62]">
                  {scoreDifference === 0
                    ? "Eşit"
                    : `Fark ${
                        scoreDifference > 0
                          ? "+"
                          : ""
                      }${scoreDifference}`}
                </span>
              </div>

              <div className="mt-1.5 flex h-1 overflow-hidden rounded-full bg-white/[0.12]">
                <div
                  className="h-full bg-[#2EA9E4] transition-[width] duration-150 ease-out"
                  style={{
                    width: `${userScoreShare}%`,
                  }}
                />
                <div
                  className="h-full bg-[#74D3D6] transition-[width] duration-150 ease-out"
                  style={{
                    width: `${opponentScoreShare}%`,
                  }}
                />
              </div>
            </div>

            <div className="flex min-w-0 items-center justify-end gap-2 text-right">
              <div className="min-w-0">
                <div className="flex items-center justify-end gap-1">
                  <p className="max-w-[92px] truncate text-[10px] font-medium leading-none text-[#D8EEF4] sm:max-w-[150px]">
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

        {/* =====================================================
            QUESTION — shared renderer korunur
            ===================================================== */}
        <section className="pt-5">
          <div className="px-1">
            <QuestionTextContent
              text={
                currentQuestion?.text ??
                "Soru yükleniyor..."
              }
              options={
                currentQuestion?.options
              }
              compact
            />
          </div>

          {/* ===================================================
              OPTIONS — referans soru sistemi + arena renk ailesi
              =================================================== */}
          <div className="mt-6 grid gap-3">
            {optionEntries.map(
              ([key, value]) => {
                const selected =
                  selectedOption === key;

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={
                      isAnswered ||
                      answerLoading ||
                      waitingForOpponent
                    }
                    onClick={() =>
                      handleOptionClick(
                        key
                      )
                    }
                    className={[
                      "group relative flex min-h-[58px] w-full items-start gap-3 rounded-[16px] border px-3.5 py-3.5 text-left transition-[border-color,background-color,transform] duration-150 ease-in-out active:scale-[0.99]",
                      selected &&
                      feedback?.type ===
                        "correct"
                        ? "border-[#10B981] bg-[#ECFDF5] dark:bg-emerald-500/[0.08]"
                        : selected &&
                            feedback?.type ===
                              "wrong"
                          ? "border-[#D98282] bg-[#FFF4F3] dark:bg-rose-500/[0.08]"
                          : selected
                            ? "border-[#2EA9E4] bg-[#EEF8FD] dark:bg-[#168BC7]/10"
                            : "border-[var(--ts-border)] bg-[var(--ts-surface)] hover:border-[#7DB9D8] dark:hover:border-[#5A879C]",
                      isAnswered ||
                      waitingForOpponent
                        ? "cursor-default"
                        : "cursor-pointer",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "mt-0.5 flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[14px] font-bold leading-none transition-colors duration-150",
                        selected &&
                        feedback?.type ===
                          "correct"
                          ? "bg-[#059669] text-white"
                          : selected &&
                              feedback?.type ===
                                "wrong"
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

                    {selected &&
                    feedback?.type ===
                      "correct" ? (
                      <Check
                        className="mt-2 h-4 w-4 shrink-0 text-[#059669]"
                        strokeWidth={2}
                      />
                    ) : selected &&
                      feedback?.type ===
                        "wrong" ? (
                      <X
                        className="mt-2 h-4 w-4 shrink-0 text-[#C85C5C]"
                        strokeWidth={2}
                      />
                    ) : null}

                    {selected &&
                      feedback?.type ===
                        "correct" &&
                      scoreBurst ? (
                        <span className="pointer-events-none absolute -right-1 -top-3 z-20 rounded-full bg-[#059669] px-2 py-1 text-[10px] font-bold text-white shadow-sm">
                          +
                          {
                            POINT_PER_CORRECT
                          }
                        </span>
                      ) : null}
                  </button>
                );
              }
            )}
          </div>

          {/* ===================================================
              FEEDBACK / LOCK — sakin, semantik
              =================================================== */}
          {feedback ? (
            <div
              className={[
                "mt-4 flex min-h-10 items-center gap-2.5 rounded-xl border px-3 py-2.5",
                feedback.type ===
                "correct"
                  ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/[0.05]"
                  : feedback.type ===
                      "timeout"
                    ? "border-[#7DB9D8] bg-[#EEF8FD] dark:border-[#168BC7]/20 dark:bg-[#168BC7]/[0.06]"
                    : "border-[#E3A2A2] bg-[#FFF4F3] dark:border-rose-500/20 dark:bg-rose-500/[0.05]",
              ].join(" ")}
            >
              {waitingForOpponent ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#168BC7]" />
              ) : feedback.type ===
                "correct" ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
              ) : feedback.type ===
                "timeout" ? (
                <Clock3 className="h-3.5 w-3.5 shrink-0 text-[#0E5A86]" />
              ) : (
                <X className="h-3.5 w-3.5 shrink-0 text-[#C85C5C]" />
              )}

              <p className="min-w-0 flex-1 text-[11px] font-semibold leading-4 text-[var(--ts-text-secondary)]">
                {waitingForOpponent
                  ? "Cevabın kilitlendi. Rakip bekleniyor..."
                  : `${feedback.title} · ${feedback.text}`}
              </p>

              {feedback.type ===
                "correct" &&
              correctStreak >= 2 ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-[#D97706] dark:bg-amber-400/[0.06] dark:text-amber-300">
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
            <p className="text-[10px] font-medium text-[var(--ts-text-secondary)]">
              Her doğru cevap +
              {POINT_PER_CORRECT} puan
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
              <p className="text-sm font-bold">
                İşlem başarısız
              </p>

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
