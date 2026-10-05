export type PendingTestAnswer = { option: string; revision: string };
export type PendingTestAnswers = Record<string, PendingTestAnswer>;

export function pendingAnswersKey(userId: string, sessionId: string) {
  return `teosfer:pending-answers:v1:${userId}:${sessionId}`;
}

export function readPendingAnswers(key: string): PendingTestAnswers {
  const raw = window.localStorage.getItem(key);
  if (!raw) return {};
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Bekleyen cevap kayıtları okunamadı.");
  }
  const entries: PendingTestAnswers = {};
  for (const [id, entry] of Object.entries(value)) {
    if (entry && typeof entry === "object" &&
        typeof entry.option === "string" && /^[A-E]$/.test(entry.option) &&
        typeof entry.revision === "string") {
      entries[id] = { option: entry.option, revision: entry.revision };
    }
  }
  return entries;
}

export function queuePendingAnswer(key: string, questionId: string, option: string) {
  const entries = readPendingAnswers(key);
  const entry = { option, revision: crypto.randomUUID() };
  entries[questionId] = entry;
  window.localStorage.setItem(key, JSON.stringify(entries));
  return entry;
}

export function acknowledgePendingAnswer(key: string, questionId: string, revision: string) {
  const entries = readPendingAnswers(key);
  if (entries[questionId]?.revision !== revision) return;
  delete entries[questionId];
  if (Object.keys(entries).length === 0) window.localStorage.removeItem(key);
  else window.localStorage.setItem(key, JSON.stringify(entries));
}
