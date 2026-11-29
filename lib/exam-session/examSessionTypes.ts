export type Question = {
  session_question_id: string;
  question_id: string;
  order_no: number;
  selected_option: string | null;
  solution_revealed?: boolean;
  is_correct?: boolean | null;
  question: {
    id: string;
    text: string;
    options: Record<string, string> | string[] | null;
    subject?: string | null;
    correct_answer?: string | null;
    explanation?: string | null;
  } | null;
};

export type TestSession = {
  id: string;
  exam_type: string;
  session_type: string;
  session_date: string;
  status: string;
  started_at: string | null;
  expires_at: string | null;
  completed_at: string | null;
  correct_count: number | null;
  wrong_count: number | null;
  empty_count: number | null;
  net_score: number | null;
  score: number | null;
  time_spent_seconds: number | null;
  test_type?: string | null;
  test_title?: string | null;
  test_no?: number | null;
  title?: string | null;
  subject_id?: string | null;
  subject_name?: string | null;
};

export type ApiResponse = {
  session?: TestSession | null;
  questions?: Question[];
  test?: {
    id?: string;
    title?: string | null;
    test_no?: number | null;
    test_type?: string | null;
    exam_type?: string | null;
    subject_id?: string | null;
    subject_name?: string | null;
  } | null;
};

export type TimeAction = "resume" | "checkpoint" | "pause";

export type TimeActionResult = {
  success?: boolean;
  noop?: boolean;
  status?: string;
  time_spent_seconds?: number;
  active_started_at?: string | null;
  server_now?: string | null;
  added_seconds?: number;
  discarded_stale_segment?: boolean;
};

export type TimeApiResponse = {
  success?: boolean;
  action?: TimeAction;
  result?: TimeActionResult | null;
  error?: string;
};

export type Solution = {
  selected_answer: string | null;
  is_correct: boolean | null;
  correct_answer: string | null;
  explanation: string | null;
};

export type ReviewFilter = "all" | "wrong" | "empty" | "correct" | "marked";
export type ReviewAnswerState = "correct" | "wrong" | "empty";

export type ReviewCounts = {
  correct: number;
  wrong: number;
  empty: number;
  marked: number;
};

export function getReviewAnswerState(item: Question): ReviewAnswerState {
  if (!item.selected_option) return "empty";
  if (item.is_correct === true) return "correct";
  return "wrong";
}

export function matchesReviewFilter(
  item: Question,
  filter: ReviewFilter,
  markedQuestions: Record<string, boolean>
) {
  if (filter === "all") return true;
  if (filter === "marked") return Boolean(markedQuestions[item.question_id]);
  return getReviewAnswerState(item) === filter;
}

export function normalizeOptions(options: unknown) {
  if (!options) return [];

  const asText = (value: unknown): string => {
    if (typeof value === "string" || typeof value === "number") {
      return String(value);
    }
    if (!value || typeof value !== "object") return "";
    const item = value as { text?: unknown; label?: unknown; value?: unknown };
    return asText(item.text ?? item.label ?? item.value);
  };

  if (Array.isArray(options)) {
    return options
      .map((item, index) => {
        const objectItem =
          item && typeof item === "object"
            ? (item as {
                key?: unknown;
                text?: unknown;
                label?: unknown;
                value?: unknown;
              })
            : null;
        const key =
          typeof objectItem?.key === "string" && objectItem.key.trim()
            ? objectItem.key.trim().toUpperCase()
            : String.fromCharCode(65 + index);
        const text = asText(
          objectItem
            ? objectItem.text ?? objectItem.label ?? objectItem.value
            : item
        );
        return { key, text };
      })
      .filter((item) => item.text.length > 0);
  }

  if (typeof options !== "object") return [];

  return Object.entries(options as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({
      key: key.toUpperCase(),
      text: asText(value),
    }))
    .filter((item) => item.text.length > 0);
}

export function formatTime(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
      2,
      "0"
    )}:${String(seconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
    2,
    "0"
  )}`;
}

export function normalizeExamType(value: string | null | undefined) {
  return String(value ?? "").trim().toUpperCase();
}

export function normalizeTestType(value: string | null | undefined) {
  return String(value ?? "").trim().toLowerCase();
}

export function safeTimestamp(value: string | null | undefined) {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

export function normalizeTimeSeconds(value: unknown) {
  const seconds = Number(value ?? 0);
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return Math.floor(seconds);
}

export function getInitialElapsedSeconds(session: TestSession) {
  return normalizeTimeSeconds(session.time_spent_seconds);
}
