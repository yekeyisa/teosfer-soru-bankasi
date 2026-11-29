export const VALID_EXAM_TYPES = ["DKAB", "DHBT", "MBSTS"] as const;

export type CanonicalExamType = (typeof VALID_EXAM_TYPES)[number];

export const DEFAULT_EXAM_TYPE: CanonicalExamType = "DHBT";

export const EXAM_STORAGE_KEY = "teosfer_exam_type";
export const LEGACY_EXAM_STORAGE_KEY = "selectedExam";
export const EXAM_ONBOARDED_PREFIX = "teosfer_exam_onboarded:";
export const EXAM_CHANGED_EVENT = "teosfer:exam-changed";

const VALID_EXAM_SET = new Set<string>(VALID_EXAM_TYPES);

/**
 * Yalnız geçerli kanonik sınav kodlarını (DKAB / DHBT / MBSTS) kabul eder.
 * Eski 'AGS' vb. kayıtlar geçersiz kabul edilerek null döner.
 */
export function normalizeCanonicalExam(
  value: unknown
): CanonicalExamType | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return VALID_EXAM_SET.has(normalized)
    ? (normalized as CanonicalExamType)
    : null;
}

/**
 * Herhangi bir ham değeri (null, '', 'AGS' dahil) güvenli varsayılan sınava düşürür.
 */
export function resolveCanonicalExam(
  value: unknown,
  fallback: CanonicalExamType = DEFAULT_EXAM_TYPE
): CanonicalExamType {
  return normalizeCanonicalExam(value) ?? fallback;
}

/**
 * Veritabanında veya önbellekte kalmış eski/geçersiz (örn. 'AGS') bir sınav kaydı olup olmadığını saptar.
 */
export function isLegacyInvalidExam(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && normalizeCanonicalExam(trimmed) === null;
}

export function readStoredExamPreference(): CanonicalExamType | null {
  if (typeof window === "undefined") return null;
  try {
    return (
      normalizeCanonicalExam(window.localStorage.getItem(EXAM_STORAGE_KEY)) ??
      normalizeCanonicalExam(
        window.localStorage.getItem(LEGACY_EXAM_STORAGE_KEY)
      )
    );
  } catch {
    return null;
  }
}

export function writeStoredExamPreference(exam: CanonicalExamType): void {
  if (typeof window === "undefined") return;
  try {
    const normalized = exam.toLowerCase();
    const current = window.localStorage.getItem(EXAM_STORAGE_KEY);
    const hadLegacy =
      window.localStorage.getItem(LEGACY_EXAM_STORAGE_KEY) !== null;

    if (current !== normalized) {
      window.localStorage.setItem(EXAM_STORAGE_KEY, normalized);
    }
    if (hadLegacy) {
      window.localStorage.removeItem(LEGACY_EXAM_STORAGE_KEY);
    }
    if (current !== normalized || hadLegacy) {
      window.dispatchEvent(new Event(EXAM_CHANGED_EVENT));
    }
  } catch {
    // Gizli sekme veya depolama kısıtlarında sessizce geç
  }
}

export function clearStoredExamPreference(): void {
  if (typeof window === "undefined") return;
  try {
    const hadCanonical =
      window.localStorage.getItem(EXAM_STORAGE_KEY) !== null;
    const hadLegacy =
      window.localStorage.getItem(LEGACY_EXAM_STORAGE_KEY) !== null;

    window.localStorage.removeItem(EXAM_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_EXAM_STORAGE_KEY);

    if (hadCanonical || hadLegacy) {
      window.dispatchEvent(new Event(EXAM_CHANGED_EVENT));
    }
  } catch {
    // Gizli sekme veya depolama kısıtlarında sessizce geç
  }
}

/**
 * Kullanıcı çıkış yaptığında sınav tercihleri ve oturuma bağlı tüm localStorage verilerini temizler.
 */
export function clearUserSessionStorage(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key) continue;
      if (
        key === EXAM_STORAGE_KEY ||
        key === LEGACY_EXAM_STORAGE_KEY ||
        key.startsWith(EXAM_ONBOARDED_PREFIX) ||
        key.startsWith("teosfer:")
      ) {
        keysToRemove.push(key);
      }
    }

    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }

    window.dispatchEvent(new Event(EXAM_CHANGED_EVENT));
  } catch {
    // Gizli sekme veya depolama kısıtlarında sessizce geç
  }
}
