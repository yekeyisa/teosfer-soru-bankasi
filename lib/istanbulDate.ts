const ISTANBUL_TIME_ZONE = "Europe/Istanbul";

function getIstanbulParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ISTANBUL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }

  return values;
}

export function getIstanbulDateKey(date: Date = new Date()): string {
  const parts = getIstanbulParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isDueByIstanbulCalendarDay(
  nextReviewAt: string | Date,
  todayKey: string = getIstanbulDateKey()
): boolean {
  const date = nextReviewAt instanceof Date ? nextReviewAt : new Date(nextReviewAt);
  if (Number.isNaN(date.getTime())) return true;
  return getIstanbulDateKey(date) <= todayKey;
}

export function getMsUntilIstanbulMidnight(now: Date = new Date()): number {
  const parts = getIstanbulParts(now);
  const hour = Number(parts.hour ?? 0);
  const minute = Number(parts.minute ?? 0);
  const second = Number(parts.second ?? 0);
  const elapsedSeconds = hour * 3600 + minute * 60 + second;
  return Math.max(1000, (86400 - elapsedSeconds) * 1000 + 250);
}
