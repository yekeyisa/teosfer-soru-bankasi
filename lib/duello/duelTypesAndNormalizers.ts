import { DUEL_RULES } from "@/lib/exams";

export const QUESTION_TIME = DUEL_RULES.secondsPerQuestion;
export const QUESTION_TIME_MS = QUESTION_TIME * 1000;
export const POINT_PER_CORRECT = DUEL_RULES.correctPoints;
export const MAX_QUESTIONS = DUEL_RULES.questionCount;

export type DuelStatus =
  | "waiting"
  | "matched"
  | "active"
  | "finished"
  | "cancelled";

export type DuelState = {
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

export type DuelQuestion = {
  id: string;
  question_id: string;
  order_no?: number;
  text: string;
  options: Record<string, string>;
};

export type LeaderboardRow = {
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

export type TimingState = {
  server_now: string;
  status: DuelStatus;
  current_question: number;
  total_questions: number;
  question_started_at: string | null;
  question_deadline_at: string | null;
  match_deadline_at: string | null;
};

export type FeedbackState = {
  type: "correct" | "wrong" | "timeout";
  title: string;
  text: string;
};

export function asArray<T>(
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

export function firstRow<T>(
  value: T | T[] | null | undefined
): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

export function looksLikeSystemOpponent(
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

export function normalizeOptions(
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


export type DuelRpcRow = Partial<Omit<DuelState, "status">> & {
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

export function normalizeQuestion(row: DuelRpcRow): DuelQuestion {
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

export function normalizeDuelState(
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
