/** One unconfirmed answer per user. The database remains the scoring authority. */
export interface PendingDailyAnswer {
  userId: string;
  dayDate: string;
  questionId: string;
  answer: string;
  showFeedback: boolean;
}

export function dailyPendingKey(userId: string) {
  return `teosfer:daily-10:pending:v1:${userId}`;
}

export function readDailyPending(storage: Storage, userId: string): PendingDailyAnswer | null {
  const raw = storage.getItem(dailyPendingKey(userId));
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object") throw new Error("Bekleyen cevap kaydı okunamadı.");
  const item = value as Partial<PendingDailyAnswer>;
  if (
    item.userId !== userId ||
    typeof item.dayDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.dayDate) ||
    typeof item.questionId !== "string" || !/^[0-9a-f-]{36}$/i.test(item.questionId) ||
    typeof item.answer !== "string" || !/^[A-E]$/.test(item.answer) ||
    typeof item.showFeedback !== "boolean"
  ) throw new Error("Bekleyen cevap kaydı geçersiz. Tarayıcı depolamasını kontrol edin.");
  return item as PendingDailyAnswer;
}

export function saveDailyPending(storage: Storage, item: PendingDailyAnswer) {
  const key = dailyPendingKey(item.userId);
  const existing = readDailyPending(storage, item.userId);
  if (existing && JSON.stringify(existing) !== JSON.stringify(item)) {
    throw new Error("Önce bekleyen cevabın kaydı tamamlanmalı.");
  }
  storage.setItem(key, JSON.stringify(item));
  if (storage.getItem(key) !== JSON.stringify(item)) {
    throw new Error("Cevap cihazda saklanamadı. Yeniden deneyin.");
  }
}

export function clearDailyPending(storage: Storage, item: PendingDailyAnswer) {
  const existing = readDailyPending(storage, item.userId);
  if (existing && JSON.stringify(existing) === JSON.stringify(item)) {
    storage.removeItem(dailyPendingKey(item.userId));
  }
}

export function istanbulDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** A durable queue lets the solver move on without waiting for the network. */
export function readDailyQueue(storage: Storage, userId: string): PendingDailyAnswer[] {
  const key = `teosfer:daily-10:queue:v2:${userId}`;
  const raw = storage.getItem(key);
  if (!raw) {
    const legacy = readDailyPending(storage, userId);
    if (!legacy) return [];
    writeDailyQueue(storage, userId, [legacy]);
    clearDailyPending(storage, legacy);
    return [legacy];
  }
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || value.length > 10) throw new Error("Cevap kuyruğu okunamadı.");
  const seen = new Set<string>();
  return value.map((entry: unknown) => {
    if (!entry || typeof entry !== "object") throw new Error("Cevap kaydı geçersiz.");
    const item = entry as Partial<PendingDailyAnswer>;
    if (item.userId !== userId
      || typeof item.dayDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.dayDate)
      || typeof item.questionId !== "string" || !/^[0-9a-f-]{36}$/i.test(item.questionId)
      || typeof item.answer !== "string" || !/^[A-E]$/.test(item.answer)
      || typeof item.showFeedback !== "boolean") throw new Error("Cevap kaydı geçersiz.");
    const identity = `${item.dayDate}:${item.questionId}`;
    if (seen.has(identity)) throw new Error("Yinelenmiş cevap kaydı.");
    seen.add(identity);
    return item as PendingDailyAnswer;
  });
}

export function writeDailyQueue(storage: Storage, userId: string, queue: PendingDailyAnswer[]) {
  const key = `teosfer:daily-10:queue:v2:${userId}`;
  const serialized = JSON.stringify(queue);
  storage.setItem(key, serialized);
  if (storage.getItem(key) !== serialized) throw new Error("Cevap kaydedilemedi. Tekrar deneyin.");
}

export function enqueueDailyAnswer(storage: Storage, item: PendingDailyAnswer) {
  const queue = readDailyQueue(storage, item.userId);
  const existing = queue.find((entry) => entry.dayDate === item.dayDate && entry.questionId === item.questionId);
  if (existing) {
    if (existing.answer !== item.answer) throw new Error("Bu sorunun cevabı zaten gönderildi.");
    return queue;
  }
  if (queue.length >= 10) throw new Error("Cevaplar gönderilemedi. Bağlantınızı kontrol edin.");
  const updated = [...queue, item];
  writeDailyQueue(storage, item.userId, updated);
  return updated;
}

export function acknowledgeDailyAnswer(storage: Storage, item: PendingDailyAnswer) {
  const updated = readDailyQueue(storage, item.userId).filter((entry) => !(
    entry.dayDate === item.dayDate && entry.questionId === item.questionId && entry.answer === item.answer
  ));
  writeDailyQueue(storage, item.userId, updated);
  return updated;
}
