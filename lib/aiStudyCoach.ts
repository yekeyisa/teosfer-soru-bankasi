"use strict";

// ============================================================
// TEOSFER — AI STUDY COACH
// ============================================================

export type ExamType = "DHBT" | "DKAB" | "MBSTS";

// ============================================================
// INTERFACES
// ============================================================

export interface StudentProfile {
  id?: string;
  targetExam: ExamType;
  /**
   * Geriye dönük uyumluluk için opsiyonel tutulur.
   * Aylık plan motoru artık sınav tarihinden baskı katsayısı üretmez.
   */
  examDate?: string;
  dailyStudyHours: number;
  weeklyStudyDays: number;
  preferredStudyHours?: string;
}

export interface BranchPerformance {
  name: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  emptyCount: number;
  successRate: number;
  lastStudyDate?: string | null;
  /**
   * error_notebook içindeki çözülmemiş hata sayısı.
   * Zayıflık önceliğine ve aralıklı tekrara doğrudan etki eder.
   */
  errorCount?: number;
}

export interface DenemeResult {
  id?: string;
  date?: string;
  createdAt?: string;
  completedAt?: string;
  net: number;
  correctCount: number;
  wrongCount: number;
  emptyCount: number;
  branchBreakdown?: Record<string, number>;
  // Geriye dönük uyumluluk
  correct?: number;
  wrong?: number;
  empty?: number;
}

export interface ExamHistoryEntry {
  id?: string;
  examTitle?: string | null;
  netScore?: number | null;
  createdAt?: string | null;
  correctCount?: number | null;
  wrongCount?: number | null;
  emptyCount?: number | null;
  questionDetails?: unknown;
}

export type TaskPriority = "low" | "medium" | "high" | "critical";

export interface DailyTask {
  id: string;
  subject: string;
  type: string;
  estimatedMinutes: number;
  targetQuestions: number;
  priority: TaskPriority;
  isCompleted: boolean;
}

export interface DailyPlan {
  date: string;
  dayName: string;
  isRestDay: boolean;
  totalMinutes: number;
  summary: string;
  tasks: DailyTask[];
}

export interface WeeklyPlan {
  weekNumber: number;
  startDate: string;
  endDate: string;
  focusBranches: string[];
  days: Record<string, DailyPlan>;
  totalStudyHours: number;
  totalQuestions: number;
}

export interface MonthlyGoals {
  totalStudyDays: number;
  totalQuestions: number;
  branchStudies: number;
  denemeCount: number;
  targetNetIncrease: number;
}

export interface MonthlyPlan {
  month: number;
  year: number;
  weeks: WeeklyPlan[];
  monthlyGoals: MonthlyGoals;
  /**
   * Plan üretildiği sıradaki öğrenci profili.
   * UI ve ileride AI analizleri tarafından kullanılabilir.
   */
  studentProfile: StudentProfile;
  /**
   * Plan üretiminde kullanılan branş performansları.
   */
  branchPerformances: BranchPerformance[];
}

export interface PerformanceTrend {
  averageNet: number;
  previousAverageNet: number;
  change: number;
  direction: "rising" | "falling" | "stable";
  multiplier: number;
}

export interface WeekProgress {
  progress: number;
  completedDays: number;
  totalDays: number;
}

export interface SingleBranchStatus {
  name: string;
  successRate: number;
  totalQuestions: number;
  status: "critical" | "weak" | "medium" | "strong";
}

export interface BranchStatusGroup {
  weak: BranchPerformance[];
  medium: BranchPerformance[];
  strong: BranchPerformance[];
}

interface UrgencyComponents {
  weakness: number;
  blueprint: number;
  recency: number;
  trend: number;
  volume: number;
  errorNotebookPressure: number;
}

interface InternalBranchScore {
  name: string;
  performance: BranchPerformance | null;
  urgency: number;
  weight: number;
  score: number;
  components: UrgencyComponents;
}

interface ParsedDate {
  date: Date;
  timestamp: number;
}

const TIME_ZONE = "Europe/Istanbul";
const PLAN_WEEKS = 4;
const DAYS_PER_WEEK = 7;
const MIN_TASK_MINUTES = 20;
const MIN_DAILY_ACTIVE_MINUTES = 30;

const QUESTION_RATE_WEAK = 0.7;
const QUESTION_RATE_NORMAL = 0.65;
const QUESTION_RATE_REVIEW = 0.55;

const DAYS = [
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
  "Pazar",
] as const;

type DayName = (typeof DAYS)[number];

// ============================================================
// EXAM BRANCHES
// ============================================================

export const DKAB_BRANCHES: string[] = [
  "Kur'an Bilgisi",
  "Tefsir & Kur'an İlimleri",
  "Hadis & Usulü",
  "Fıkıh & İlmihal",
  "Kelam & Akait",
  "Mezhepler Tarihi",
  "Siyer",
  "İslam Tarihi",
  "Dinler Tarihi",
  "Din Felsefesi",
  "İslam Felsefesi",
  "Din Sosyolojisi",
  "Din Psikolojisi",
  "Din Eğitimi",
];

export const DHBT_BRANCHES: string[] = [
  "Kur'an Bilgisi",
  "Tefsir & Kur'an İlimleri",
  "Hadis & Usulü",
  "Fıkıh & İlmihal",
  "Kelam & Akait",
  "Mezhepler Tarihi",
  "Siyer",
  "İslam Tarihi",
  "Dinler Tarihi",
  "Dini Hitabet",
];

export const MBSTS_BRANCHES: string[] = [
  "Kur'an Bilgisi",
  "Tefsir & Kur'an İlimleri",
  "Hadis & Usulü",
  "Fıkıh & İlmihal",
  "Kelam & Akait",
  "Mezhepler Tarihi",
  "Siyer",
  "İslam Tarihi",
  "Dinler Tarihi",
];

export const ALL_BRANCHES = [...DKAB_BRANCHES];

// ============================================================
// EXAM BLUEPRINT WEIGHTS
// ============================================================

export const EXAM_BLUEPRINT_WEIGHTS: Record<
  "DHBT" | "DKAB" | "MBSTS",
  Record<string, number>
> = {
  DHBT: {
    Siyer: 25,
    "Fıkıh & İlmihal": 25,
    "Kur'an Bilgisi": 20,
    "Dini Hitabet": 15,
    "Kelam & Akait": 15,
    "Tefsir & Kur'an İlimleri": 18,
    "Hadis & Usulü": 18,
    "İslam Tarihi": 12,
    "Mezhepler Tarihi": 6,
    "Dinler Tarihi": 10,
  },
  DKAB: {
    "Fıkıh & İlmihal": 14,
    "Tefsir & Kur'an İlimleri": 10,
    "Hadis & Usulü": 10,
    "İslam Tarihi": 10,
    "Kelam & Akait": 12,
    "Kur'an Bilgisi": 8,
    Siyer: 6,
    "Mezhepler Tarihi": 6,
    "İslam Felsefesi": 4,
    "Din Felsefesi": 4,
    "Din Psikolojisi": 4,
    "Din Sosyolojisi": 4,
    "Din Eğitimi": 4,
    "Dinler Tarihi": 4,
  },
  MBSTS: {
    "Fıkıh & İlmihal": 33,
    "Tefsir & Kur'an İlimleri": 12,
    "Kelam & Akait": 12,
    "Hadis & Usulü": 12,
    "İslam Tarihi": 12,
    "Kur'an Bilgisi": 12,
    "Mezhepler Tarihi": 4,
    "Dinler Tarihi": 3,
    Siyer: 4,
  },
};

// ============================================================
// BLUEPRINT TOPIC ALIASES
// ============================================================

const BLUEPRINT_TOPIC_ALIASES: Record<
  string,
  Partial<Record<"DHBT" | "DKAB" | "MBSTS", string>>
> = {
  siyer: {
    DHBT: "Siyer",
    DKAB: "Siyer",
  },
  "islam-ibadet-esaslari": {
    DHBT: "Fıkıh & İlmihal",
  },
  "kuran-bilgisi": {
    DHBT: "Kur'an Bilgisi",
    MBSTS: "Kur'an Bilgisi",
  },
  "islam-ahlaki": {
    DHBT: "Din Eğitimi",
  },
  "islam-inanc-esaslari": {
    DHBT: "Kelam & Akait",
  },
  tefsir: {
    DHBT: "Tefsir & Kur'an İlimleri",
    DKAB: "Tefsir & Kur'an İlimleri",
    MBSTS: "Tefsir & Kur'an İlimleri",
  },
  fikih: {
    DHBT: "Fıkıh & İlmihal",
    DKAB: "Fıkıh & İlmihal",
  },
  hadis: {
    DHBT: "Hadis & Usulü",
    DKAB: "Hadis & Usulü",
    MBSTS: "Hadis & Usulü",
  },
  "islam-tarihi": {
    DHBT: "İslam Tarihi",
  },
  "akaid-kelam": {
    DHBT: "Kelam & Akait",
    MBSTS: "Kelam & Akait",
  },
  "dinler-tarihi": {
    DHBT: "Dinler Tarihi",
    DKAB: "Dinler Tarihi",
    MBSTS: "Dinler Tarihi",
  },
  "mezhepler-tarihi": {
    DHBT: "Mezhepler Tarihi",
    DKAB: "Mezhepler Tarihi",
    MBSTS: "Mezhepler Tarihi",
  },
  "dini-hitabet": {
    DHBT: "Dini Hitabet",
  },
  "islam-tarihi-kultur-medeniyeti": {
    DKAB: "İslam Tarihi",
  },
  kelam: {
    DKAB: "Kelam & Akait",
  },
  "kuran-kerim-tecvid": {
    DKAB: "Kur'an Bilgisi",
  },
  "islam-felsefesi": {
    DKAB: "İslam Felsefesi",
  },
  "din-felsefesi": {
    DKAB: "Din Felsefesi",
  },
  "din-psikolojisi": {
    DKAB: "Din Psikolojisi",
  },
  "din-sosyolojisi": {
    DKAB: "Din Sosyolojisi",
  },
  "din-egitimi": {
    DKAB: "Din Eğitimi",
  },
  "siyer-islam-tarihi": {
    MBSTS: "İslam Tarihi",
  },
  akaid: {
    DKAB: "Kelam & Akait",
  },
  "fikih-ilmihal": {
    MBSTS: "Fıkıh & İlmihal",
  },
};

// ============================================================
// GENERAL HELPERS
// ============================================================

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function slugify(value: string): string {
  if (!value) return "";
  return value
    .toLocaleLowerCase("tr-TR")
    .trim()
    .replace(/[’‘´`]/g, "'")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeText(value: string): string {
  return slugify(value);
}

function normalizeExamType(exam: ExamType): "DHBT" | "DKAB" | "MBSTS" {
  if (exam === "DHBT" || exam === "MBSTS") return exam;
  return "DKAB";
}

function getBranchesForExam(exam: ExamType): string[] {
  switch (exam) {
    case "DHBT":
      return [...DHBT_BRANCHES];
    case "MBSTS":
      return [...MBSTS_BRANCHES];
    case "DKAB":
    default:
      return [...DKAB_BRANCHES];
  }
}

/** Mevcut soru ve branş sayfalarındaki başlıkları planın sınav kapsamına eşler. */
export function getExamBranchForSubject(
  exam: ExamType,
  subject?: string | null
): string | null {
  if (!subject) return null;
  const key = normalizeText(subject);
  const aliases: Record<string, string> = {
    "kuran-bilgisi-tecvid": "Kur'an Bilgisi",
    "kur-an-bilgisi-tecvid": "Kur'an Bilgisi",
    "kuran-kerim-tecvid": "Kur'an Bilgisi",
    "kur-an-kerim-tecvid": "Kur'an Bilgisi",
    "fikih-islam-hukuku": "Fıkıh & İlmihal",
    "akaid-kelam": "Kelam & Akait",
    "kelam-akaid": "Kelam & Akait",
    "siyer-islam-tarihi": "İslam Tarihi",
    "islam-tarihi-kultur-medeniyeti": "İslam Tarihi",
  };
  return getBranchesForExam(exam).find(
    (branch) => normalizeText(branch) === key || branch === aliases[key]
  ) ?? null;
}

function calculateSafeNet(correct = 0, wrong = 0): number {
  const c = Math.max(0, Number(correct) || 0);
  const w = Math.max(0, Number(wrong) || 0);
  return Math.max(0, Math.round((c - w * 0.25) * 100) / 100);
}

// ============================================================
// DATE HELPERS
// ============================================================

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function isValidDateParts(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month - 1);
}

export function parseDateValue(value?: string | null): Date | null {
  if (!value) return null;
  const raw = value.trim();
  if (!raw) return null;

  const yyyyMmDd = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(raw);
  if (yyyyMmDd) {
    const year = Number(yyyyMmDd[1]);
    const month = Number(yyyyMmDd[2]);
    const day = Number(yyyyMmDd[3]);
    if (!isValidDateParts(year, month, day)) return null;
    return new Date(Date.UTC(year, month - 1, day));
  }

  const ddMmYyyyDot = /^(\d{2})\.(\d{2})\.(\d{4})$/u.exec(raw);
  if (ddMmYyyyDot) {
    const day = Number(ddMmYyyyDot[1]);
    const month = Number(ddMmYyyyDot[2]);
    const year = Number(ddMmYyyyDot[3]);
    if (!isValidDateParts(year, month, day)) return null;
    return new Date(Date.UTC(year, month - 1, day));
  }

  const ddMmYyyySlash = /^(\d{2})\/(\d{2})\/(\d{4})$/u.exec(raw);
  if (ddMmYyyySlash) {
    const day = Number(ddMmYyyySlash[1]);
    const month = Number(ddMmYyyySlash[2]);
    const year = Number(ddMmYyyySlash[3]);
    if (!isValidDateParts(year, month, day)) return null;
    return new Date(Date.UTC(year, month - 1, day));
  }

  const timestamp = Date.parse(raw);
  if (!Number.isFinite(timestamp)) return null;
  return new Date(timestamp);
}

function parseDateWithTimestamp(value?: string | null): ParsedDate | null {
  const date = parseDateValue(value);
  if (!date) return null;
  const timestamp = date.getTime();
  if (!Number.isFinite(timestamp)) return null;
  return { date, timestamp };
}

function getIstanbulDateString(date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";

  return `${year}-${month}-${day}`;
}

function dateFromDateString(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (match) {
    return new Date(
      Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    );
  }

  const parsed = parseDateValue(value);
  if (!parsed) {
    return new Date(Date.UTC(1970, 0, 1));
  }

  return new Date(
    Date.UTC(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate()
    )
  );
}

function dateToDateString(date: Date): string {
  return [
    date.getUTCFullYear().toString().padStart(4, "0"),
    (date.getUTCMonth() + 1).toString().padStart(2, "0"),
    date.getUTCDate().toString().padStart(2, "0"),
  ].join("-");
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function getMonday(date: Date): Date {
  const utcDay = date.getUTCDay();
  const offset = utcDay === 0 ? -6 : 1 - utcDay;
  return addDays(date, offset);
}

function getDayNameByIndex(index: number): DayName {
  return DAYS[clamp(Math.floor(index), 0, DAYS.length - 1)];
}

// ============================================================
// BLUEPRINT
// ============================================================

function getDefaultBlueprintWeights(exam: ExamType): Record<string, number> {
  const normalized = normalizeExamType(exam);
  return { ...(EXAM_BLUEPRINT_WEIGHTS[normalized] ?? {}) };
}

function mapBlueprintWeightsToBranches(
  exam: ExamType,
  blueprintWeights?: Record<string, number>
): Record<string, number> {
  const normalizedExam = normalizeExamType(exam);
  const source =
    blueprintWeights && Object.keys(blueprintWeights).length > 0
      ? blueprintWeights
      : getDefaultBlueprintWeights(exam);

  const result: Record<string, number> = {};

  for (const [key, value] of Object.entries(source)) {
    if (!Number.isFinite(value) || value <= 0) continue;

    const normalizedKey = normalizeText(key);
    const directBranch = getExamBranchForSubject(exam, key);

    if (directBranch) {
      result[directBranch] = (result[directBranch] ?? 0) + value;
      continue;
    }

    const mappedBranch =
      BLUEPRINT_TOPIC_ALIASES[normalizedKey]?.[normalizedExam];
    if (mappedBranch && getBranchesForExam(exam).includes(mappedBranch)) {
      result[mappedBranch] = (result[mappedBranch] ?? 0) + value;
    }
  }

  return result;
}

function getBlueprintBranchesForExam(
  exam: ExamType,
  blueprintWeights?: Record<string, number>
): string[] {
  // Eksik ağırlık verisi bir branşı plandan tamamen çıkarmamalı.
  void blueprintWeights;
  return getBranchesForExam(exam);
}

// ============================================================
// PERFORMANCE TREND & EXAM COMPLETION ANALYSIS
// ============================================================

function getDenemeDateValue(result: DenemeResult): string | null {
  return result.date ?? result.completedAt ?? result.createdAt ?? null;
}

function normalizeDenemeResults(results: DenemeResult[]): DenemeResult[] {
  if (!Array.isArray(results)) return [];

  return results
    .map((result, originalIndex) => {
      const net =
        Number.isFinite(result.net) && result.net !== undefined
          ? result.net
          : calculateSafeNet(
              result.correctCount ?? result.correct ?? 0,
              result.wrongCount ?? result.wrong ?? 0
            );

      return {
        result: {
          ...result,
          net,
        },
        originalIndex,
        parsed: parseDateWithTimestamp(getDenemeDateValue(result)),
      };
    })
    .sort((a, b) => {
      if (a.parsed && b.parsed) return a.parsed.timestamp - b.parsed.timestamp;
      if (a.parsed && !b.parsed) return -1;
      if (!a.parsed && b.parsed) return 1;
      return a.originalIndex - b.originalIndex;
    })
    .map((item) => item.result);
}

export function analyzePerformanceTrend(
  denemeResults: DenemeResult[]
): PerformanceTrend {
  if (!Array.isArray(denemeResults) || denemeResults.length === 0) {
    return {
      averageNet: 0,
      previousAverageNet: 0,
      change: 0,
      direction: "stable",
      multiplier: 1,
    };
  }

  const normalized = normalizeDenemeResults(denemeResults);
  const recent = normalized.slice(-3);

  const averageNet =
    recent.reduce((sum, result) => sum + Number(result.net ?? 0), 0) /
    recent.length;

  let previousAverageNet = averageNet;

  if (normalized.length > recent.length) {
    const previous = normalized.slice(
      Math.max(0, normalized.length - recent.length * 2),
      normalized.length - recent.length
    );

    if (previous.length > 0) {
      previousAverageNet =
        previous.reduce((sum, result) => sum + Number(result.net ?? 0), 0) /
        previous.length;
    }
  }

  const change = averageNet - previousAverageNet;

  let direction: "rising" | "falling" | "stable" = "stable";
  if (change > 1) {
    direction = "rising";
  } else if (change < -1) {
    direction = "falling";
  }

  let multiplier = 1;
  if (direction === "falling") {
    multiplier = 1.15;
  } else if (direction === "rising") {
    multiplier = 0.95;
  }

  return {
    averageNet: Math.round(averageNet * 10) / 10,
    previousAverageNet: Math.round(previousAverageNet * 10) / 10,
    change: Math.round(change * 10) / 10,
    direction,
    multiplier,
  };
}

// ============================================================
// RECENCY & SPACED REPETITION (ARALIKLI TEKRAR)
// ============================================================

export function getRecencyBoost(lastStudyDate?: string | null): number {
  const lastStudy = parseDateValue(lastStudyDate);
  if (!lastStudy) {
    return 1.35; // Hiç çalışılmamışsa aralıklı tekrar ihtiyacı yüksek
  }

  const today = dateFromDateString(getIstanbulDateString());
  const studyDate = dateFromDateString(dateToDateString(lastStudy));

  const difference = today.getTime() - studyDate.getTime();
  const daysSince = Math.max(
    0,
    Math.floor(difference / (24 * 60 * 60 * 1000))
  );

  // Spaced Repetition (Ebbinghaus Unutma Eğrisi & Leitner Esaslı Aralıklı Tekrar)
  if (daysSince <= 0) return 0.85; // Bugün çalışıldı
  if (daysSince === 1) return 0.95; // 1. gün tekrar zamanı (Optimum)
  if (daysSince <= 3) return 1.05; // 3. gün
  if (daysSince <= 7) return 1.2; // 7. gün kritik tekrar eşiği
  if (daysSince <= 14) return 1.35; // 14. gün
  if (daysSince <= 30) return 1.5; // 1 ay+

  return 1.65; // Tamamen unutulmuş olabilir
}

function getRecencyComponent(lastStudyDate?: string | null): number {
  const boost = getRecencyBoost(lastStudyDate);
  return clamp((boost - 0.85) / 0.8, 0, 1);
}

// ============================================================
// URGENCY COMPONENTS & ERROR NOTEBOOK INTEGRATION
// ============================================================

function getVolumeComponent(totalQuestions: number): number {
  const count = Math.max(0, Number(totalQuestions ?? 0));
  return clamp(1 - count / 60, 0, 1);
}

function getGlobalTrendComponent(trend: PerformanceTrend): number {
  switch (trend.direction) {
    case "falling":
      return 1;
    case "rising":
      return 0.2;
    case "stable":
    default:
      return 0.5;
  }
}

function getBranchTrendComponent(
  branchName: string,
  denemeResults: DenemeResult[],
  fallbackTrend: PerformanceTrend
): number {
  const history: number[] = [];
  const normalizedBranch = normalizeText(branchName);

  for (const result of denemeResults) {
    const breakdown = result.branchBreakdown;
    if (!breakdown || typeof breakdown !== "object") continue;

    for (const [name, value] of Object.entries(breakdown)) {
      if (
        normalizeText(name) === normalizedBranch &&
        Number.isFinite(Number(value))
      ) {
        history.push(clamp(Number(value), 0, 100));
        break;
      }
    }
  }

  if (history.length < 2) {
    return getGlobalTrendComponent(fallbackTrend);
  }

  const recent = history[history.length - 1];
  const previous = history[history.length - 2];
  const delta = recent - previous;

  return clamp(0.5 - delta / 25, 0, 1);
}

function calculateUrgencyComponents(
  performance: BranchPerformance | null,
  blueprintWeight: number,
  totalBlueprintWeight: number,
  denemeResults: DenemeResult[],
  globalTrend: PerformanceTrend
): UrgencyComponents {
  const totalQ = Number(performance?.totalQuestions ?? 0);
  const correct = Number(performance?.correctCount ?? 0);

  let successRate = Number(performance?.successRate);
  if (!Number.isFinite(successRate) || totalQ <= 0) {
    successRate = totalQ > 0 ? (correct / totalQ) * 100 : 50;
  }
  successRate = clamp(successRate, 0, 100);

  // Hata Defteri (Error Notebook) Baskısı
  // Çözülmemiş hata sayısı aralıklı tekrar ihtiyacını kuvvetle tetikler.
  const errorCount = Math.max(0, Number(performance?.errorCount ?? 0));
  const errorNotebookPressure = clamp(errorCount / 8, 0, 1);

  // Basit Eksiklik Skoru
  const weakness = clamp(
    (1 - successRate / 100) * 0.75 + errorNotebookPressure * 0.25,
    0,
    1
  );

  // Blueprint Ağırlığı
  const blueprint =
    totalBlueprintWeight > 0
      ? clamp(blueprintWeight / totalBlueprintWeight, 0, 1)
      : 0;

  // Unutma / Aralıklı Tekrar Sinyali
  const recency = getRecencyComponent(performance?.lastStudyDate);

  // Branş Trendi
  const trend = performance
    ? getBranchTrendComponent(performance.name, denemeResults, globalTrend)
    : getGlobalTrendComponent(globalTrend);

  // Soru Hacmi
  const volume = getVolumeComponent(totalQ);

  return {
    weakness,
    blueprint,
    recency,
    trend,
    volume,
    errorNotebookPressure,
  };
}

/**
 * Dinamik Aciliyet Skoru Hesaplama (Öncelik Algoritması)
 * Eksiklik: %40, Blueprint: %20, Aralıklı Tekrar/Recency: %20, Hata Defteri: %10, Trend: %5, Hacim: %5
 */
function calculateUrgency(components: UrgencyComponents): number {
  return (
    components.weakness * 0.40 +
    components.blueprint * 0.20 +
    components.recency * 0.20 +
    components.errorNotebookPressure * 0.10 +
    components.trend * 0.05 +
    components.volume * 0.05
  );
}

// ============================================================
// BRANCH SCORES
// ============================================================

function buildBranchScores(
  exam: ExamType,
  performances: BranchPerformance[],
  denemeResults: DenemeResult[],
  globalTrend: PerformanceTrend,
  blueprintWeights?: Record<string, number>
): InternalBranchScore[] {
  const weights = mapBlueprintWeightsToBranches(exam, blueprintWeights);
  const branches = getBlueprintBranchesForExam(exam, blueprintWeights);

  const performanceMap = new Map<string, BranchPerformance>();
  for (const performance of performances) {
    const branch = getExamBranchForSubject(exam, performance.name);
    if (branch) performanceMap.set(normalizeText(branch), performance);
  }

  const totalBlueprintWeight = branches.reduce(
    (sum, branch) => sum + Number(weights[branch] ?? 1),
    0
  );

  return branches
    .map((branch) => {
      const performance = performanceMap.get(normalizeText(branch)) ?? null;
      const weight = Number(weights[branch] ?? 1);

      const components = calculateUrgencyComponents(
        performance,
        weight,
        totalBlueprintWeight,
        denemeResults,
        globalTrend
      );

      const urgency = calculateUrgency(components);

      return {
        name: branch,
        performance,
        urgency,
        weight,
        score: urgency,
        components,
      };
    })
    .sort((a, b) => b.score - a.score);
}

// ============================================================
// TASK HELPERS
// ============================================================

function sanitizeDailyMinutes(
  dailyStudyHours: number,
  multiplier: number
): number {
  const hours = Number.isFinite(dailyStudyHours)
    ? Math.max(0.25, dailyStudyHours)
    : 2;

  return Math.max(
    MIN_DAILY_ACTIVE_MINUTES,
    Math.round(hours * 60 * multiplier)
  );
}

function estimateQuestions(minutes: number, rate: number): number {
  if (minutes <= 0) return 0;
  return clamp(Math.round(minutes * rate), 5, 120);
}

function createTaskId(date: string, index: number, type: string): string {
  return [date, index, slugify(type)].join("-");
}

function makeTask(
  date: string,
  index: number,
  subject: string,
  type: string,
  minutes: number,
  targetQuestions: number,
  priority: TaskPriority
): DailyTask {
  return {
    id: createTaskId(date, index, type),
    subject,
    type,
    estimatedMinutes: Math.max(0, Math.round(minutes)),
    targetQuestions: Math.max(0, Math.round(targetQuestions)),
    priority,
    isCompleted: false,
  };
}

function sumTaskMinutes(tasks: DailyTask[]): number {
  return tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0);
}

function sumTaskQuestions(tasks: DailyTask[]): number {
  return tasks.reduce((sum, task) => sum + task.targetQuestions, 0);
}

// ============================================================
// DAILY PLAN & TASK GENERATION
// ============================================================

function createRestDay(date: string, dayName: DayName): DailyPlan {
  return {
    date,
    dayName,
    isRestDay: true,
    totalMinutes: 0,
    summary: "Dinlenme & Zihinsel İyileşme Günü",
    tasks: [],
  };
}

function createStudyTasks(
  date: string,
  totalMinutes: number,
  primary: InternalBranchScore,
  secondary?: InternalBranchScore
): DailyTask[] {
  const tasks: DailyTask[] = [];
  const primaryIsWeak = primary.urgency >= 0.55;
  const primaryHasErrors = (primary.performance?.errorCount ?? 0) > 0;

  const priority: TaskPriority =
    primary.urgency >= 0.8
      ? "critical"
      : primary.urgency >= 0.65
      ? "high"
      : primary.urgency >= 0.45
      ? "medium"
      : "low";

  // ----------------------------------------------------------
  // TEK BRANŞ ODAKLI ÇALIŞMA
  // ----------------------------------------------------------
  if (!secondary || totalMinutes < MIN_TASK_MINUTES * 2) {
    let firstMinutes = totalMinutes < MIN_TASK_MINUTES * 2
      ? totalMinutes
      : totalMinutes < MIN_TASK_MINUTES * 3
      ? totalMinutes - MIN_TASK_MINUTES
      : Math.max(MIN_TASK_MINUTES, Math.round(totalMinutes * 0.5));
    const secondMinutes = totalMinutes < MIN_TASK_MINUTES * 2
      ? 0
      : totalMinutes < MIN_TASK_MINUTES * 3
      ? MIN_TASK_MINUTES
      : Math.max(MIN_TASK_MINUTES, Math.round(totalMinutes * 0.3));
    let remaining = totalMinutes - firstMinutes - secondMinutes;
    if (remaining > 0 && remaining < MIN_TASK_MINUTES) {
      firstMinutes += remaining;
      remaining = 0;
    }

    tasks.push(
      makeTask(
        date,
        tasks.length,
        primary.name,
        primaryIsWeak ? "Konu Çalışması + Soru" : "Soru Çözümü",
        firstMinutes,
        estimateQuestions(
          firstMinutes,
          primaryIsWeak ? QUESTION_RATE_WEAK : QUESTION_RATE_NORMAL
        ),
        priority
      )
    );

    if (secondMinutes >= MIN_TASK_MINUTES) {
      // Hata defterinde birikmiş soru varsa önceliklendir
      const type = primaryHasErrors
        ? "Hata Defteri & Yanlış Analizi"
        : "Aralıklı Tekrar & Pekiştirme";

      tasks.push(
        makeTask(
          date,
          tasks.length,
          primary.name,
          type,
          secondMinutes,
          estimateQuestions(secondMinutes, QUESTION_RATE_REVIEW),
          primaryHasErrors ? "high" : priority
        )
      );
    }

    if (remaining >= MIN_TASK_MINUTES) {
      tasks.push(
        makeTask(
          date,
          tasks.length,
          primary.name,
          "Mini Test",
          remaining,
          estimateQuestions(remaining, QUESTION_RATE_NORMAL),
          "high"
        )
      );
    }

    return tasks;
  }

  // ----------------------------------------------------------
  // İKİ BRANŞLI ÇALIŞMA (ROTASYONLU)
  // ----------------------------------------------------------
  const primaryMinutes = Math.min(
    totalMinutes - MIN_TASK_MINUTES,
    Math.max(MIN_TASK_MINUTES, Math.round(totalMinutes * 0.55))
  );
  const secondaryMinutes = totalMinutes - primaryMinutes;

  tasks.push(
    makeTask(
      date,
      tasks.length,
      primary.name,
      primaryIsWeak ? "Konu Çalışması + Soru" : "Soru Çözümü",
      primaryMinutes,
      estimateQuestions(
        primaryMinutes,
        primaryIsWeak ? QUESTION_RATE_WEAK : QUESTION_RATE_NORMAL
      ),
      priority
    )
  );

  if (secondaryMinutes >= MIN_TASK_MINUTES) {
    const secondaryHasErrors = (secondary.performance?.errorCount ?? 0) > 0;
    const taskType = secondaryHasErrors
      ? "Hata Defteri & Soru Çözümü"
      : "Soru Çözümü & Tekrar";

    tasks.push(
      makeTask(
        date,
        tasks.length,
        secondary.name,
        taskType,
        secondaryMinutes,
        estimateQuestions(secondaryMinutes, QUESTION_RATE_NORMAL),
        secondary.urgency >= 0.65 ? "high" : "medium"
      )
    );
  }

  return tasks;
}

// ============================================================
// WEEKLY FOCUS & ROTATION
// ============================================================

function getWeeklyFocusBranches(
  scores: InternalBranchScore[],
  weekIndex: number
): string[] {
  if (scores.length === 0) return [];

  const priority = scores.slice(0, 2);
  const others = scores.slice(2);
  const offset = others.length ? (weekIndex * 2) % others.length : 0;
  const rotated = [...others.slice(offset), ...others.slice(0, offset)];

  return [...priority, ...rotated]
    .slice(0, Math.min(4, scores.length))
    .map((score) => score.name);
}

function createFallbackStudyDay(
  date: string,
  dayName: DayName,
  minutes: number
): DailyPlan {
  const task = makeTask(
    date,
    0,
    "Genel Tekrar",
    "Genel Soru Çözümü & Hata Analizi",
    minutes,
    estimateQuestions(minutes, QUESTION_RATE_NORMAL),
    "medium"
  );

  return {
    date,
    dayName,
    isRestDay: false,
    totalMinutes: task.estimatedMinutes,
    summary: "Genel tekrar ve soru çözümü",
    tasks: [task],
  };
}

// ============================================================
// NET HEDEFİ HESAPLAMA
// ============================================================

function calculateTargetNetIncrease(
  averageNet: number,
  trend: PerformanceTrend
): number {
  let target = 2;

  if (averageNet < 20) {
    target = 4.5;
  } else if (averageNet < 35) {
    target = 3.5;
  } else if (averageNet < 50) {
    target = 2.5;
  } else {
    target = 1.5;
  }

  if (trend.direction === "falling") {
    target += 1.0;
  }

  return Math.max(1, Math.round(target * 10) / 10);
}

// ============================================================
// CREATE AI COACH PLAN
// ============================================================

export function createAICoachPlan(
  profile: StudentProfile,
  branchPerformances: BranchPerformance[],
  denemeResults: DenemeResult[],
  examHistory: ExamHistoryEntry[],
  blueprintWeights?: Record<string, number>
): MonthlyPlan {
  // Geriye dönük veya gelecekteki examHistory analiz entegrasyonu
  void examHistory;

  // ----------------------------------------------------------
  // GENEL TREND & DENEME ANALİZİ
  // ----------------------------------------------------------
  const trend = analyzePerformanceTrend(denemeResults);

  // ----------------------------------------------------------
  // BRANŞ PUANLARI & ACİLİYET SKORLAMASI
  // ----------------------------------------------------------
  const branchScores = buildBranchScores(
    profile.targetExam,
    branchPerformances,
    denemeResults,
    trend,
    blueprintWeights
  );

  const todayString = getIstanbulDateString();
  const today = dateFromDateString(todayString);
  const planStart = getMonday(today);

  // ----------------------------------------------------------
  // KAPASİTE VE GÜNLÜK SÜRE HESAPLAMA
  // ----------------------------------------------------------
  const baseDailyMinutes = sanitizeDailyMinutes(
    profile.dailyStudyHours,
    1
  );

  const weeklyStudyDays = clamp(
    Math.round(Number(profile.weeklyStudyDays) || 0),
    1,
    7
  );

  const dailyMinutes = Math.max(
    MIN_DAILY_ACTIVE_MINUTES,
    Math.round(baseDailyMinutes)
  );

  // ----------------------------------------------------------
  // 4 HAFTALIK PLAN OLUŞTURMA
  // ----------------------------------------------------------
  const weeks: WeeklyPlan[] = [];

  for (let weekIndex = 0; weekIndex < PLAN_WEEKS; weekIndex += 1) {
    const weekStart = addDays(planStart, weekIndex * DAYS_PER_WEEK);
    const weekEnd = addDays(weekStart, DAYS_PER_WEEK - 1);

    const focusBranches = getWeeklyFocusBranches(branchScores, weekIndex);
    const weekScores = branchScores.filter((score) =>
      focusBranches.includes(score.name)
    );

    const days: Record<string, DailyPlan> = {};

    for (let dayIndex = 0; dayIndex < DAYS_PER_WEEK; dayIndex += 1) {
      const currentDate = addDays(weekStart, dayIndex);
      const dateString = dateToDateString(currentDate);
      const dayName = getDayNameByIndex(dayIndex);

      const isRestDay = dayIndex >= weeklyStudyDays;

      if (isRestDay) {
        days[dayName] = createRestDay(dateString, dayName);
        continue;
      }

      const focusCount =
        weekScores.length > 0 ? weekScores.length : branchScores.length;

      if (focusCount === 0) {
        days[dayName] = createFallbackStudyDay(
          dateString,
          dayName,
          dailyMinutes
        );
        continue;
      }

      const primaryIndex = dayIndex % focusCount;
      const secondaryIndex =
        focusCount > 1 ? (dayIndex + 1) % focusCount : primaryIndex;

      const primary =
        weekScores[primaryIndex] ??
        branchScores[primaryIndex] ??
        branchScores[0];

      if (!primary) {
        days[dayName] = createFallbackStudyDay(
          dateString,
          dayName,
          dailyMinutes
        );
        continue;
      }

      let secondary: InternalBranchScore | undefined =
        focusCount > 1
          ? weekScores[secondaryIndex] ?? branchScores[secondaryIndex]
          : undefined;

      if (secondary && secondary.name === primary.name) {
        secondary =
          weekScores.find((s) => s.name !== primary.name) ??
          branchScores.find((s) => s.name !== primary.name);
      }

      // HAFTANIN DEĞERLENDİRME & TEKRAR GÜNÜ (Aktif son gün)
      const isReviewDay = dayIndex === weeklyStudyDays - 1;

      if (isReviewDay) {
        const reviewTasks: DailyTask[] = [];
        const reviewMinutes = dailyMinutes < MIN_TASK_MINUTES * 2
          ? dailyMinutes
          : Math.min(dailyMinutes - MIN_TASK_MINUTES,
              Math.max(MIN_TASK_MINUTES, Math.round(dailyMinutes * 0.6)));
        const testMinutes = dailyMinutes - reviewMinutes;

        reviewTasks.push(
          makeTask(
            dateString,
            reviewTasks.length,
            primary.name,
            "Haftalık Tekrar & Hata Defteri",
            reviewMinutes,
            estimateQuestions(reviewMinutes, QUESTION_RATE_REVIEW),
            "high"
          )
        );

        const targetSecondaryName = secondary ? secondary.name : primary.name;
        if (testMinutes >= MIN_TASK_MINUTES) {
          reviewTasks.push(
            makeTask(
              dateString,
              reviewTasks.length,
              targetSecondaryName,
              "Mini Deneme / Tarama",
              testMinutes,
              estimateQuestions(testMinutes, QUESTION_RATE_REVIEW),
              "high"
            )
          );
        }

        const reviewActualMinutes = sumTaskMinutes(reviewTasks);

        days[dayName] = {
          date: dateString,
          dayName,
          isRestDay: false,
          totalMinutes: reviewActualMinutes,
          summary: secondary
            ? `${primary.name} + ${secondary.name} genel tekrar ve mini deneme`
            : `${primary.name} genel tekrar ve mini deneme`,
          tasks: reviewTasks,
        };

        continue;
      }

      // NORMAL ÇALIŞMA GÜNÜ
      const tasks = createStudyTasks(
        dateString,
        dailyMinutes,
        primary,
        secondary
      );

      const actualMinutes = sumTaskMinutes(tasks);

      days[dayName] = {
        date: dateString,
        dayName,
        isRestDay: false,
        totalMinutes: actualMinutes,
        summary: secondary
          ? `${primary.name} + ${secondary.name}`
          : `${primary.name} odaklı çalışma`,
        tasks,
      };
    }

    const weekDays = Object.values(days);
    const actualWeekMinutes = weekDays.reduce(
      (sum, day) => sum + day.totalMinutes,
      0
    );

    const actualWeekQuestions = weekDays.reduce(
      (sum, day) => sum + sumTaskQuestions(day.tasks),
      0
    );

    weeks.push({
      weekNumber: weekIndex + 1,
      startDate: dateToDateString(weekStart),
      endDate: dateToDateString(weekEnd),
      focusBranches,
      days,
      totalStudyHours: Math.round((actualWeekMinutes / 60) * 10) / 10,
      totalQuestions: actualWeekQuestions,
    });
  }

  // ----------------------------------------------------------
  // AYLIK TOPLAM HEDEFLER
  // ----------------------------------------------------------
  const allDays = weeks.flatMap((week) => Object.values(week.days));
  const actualStudyDays = allDays.filter((day) => !day.isRestDay);
  const actualMonthlyQuestions = allDays.reduce(
    (sum, day) => sum + sumTaskQuestions(day.tasks),
    0
  );

  const branchStudies = actualStudyDays.reduce(
    (count, day) =>
      count +
      day.tasks.filter((task) => task.subject !== "Genel Tekrar").length,
    0
  );

  const denemeCount = allDays.filter((day) =>
    day.tasks.some(
      (task) =>
        task.type === "Mini Deneme" || task.type === "Mini Deneme / Tarama"
    )
  ).length;

  const targetNetIncrease = denemeResults.length > 0
    ? calculateTargetNetIncrease(trend.averageNet, trend)
    : 0;

  return {
    month: today.getUTCMonth() + 1,
    year: today.getUTCFullYear(),
    weeks,
    monthlyGoals: {
      totalStudyDays: actualStudyDays.length,
      totalQuestions: actualMonthlyQuestions,
      branchStudies,
      denemeCount,
      targetNetIncrease,
    },
    studentProfile: { ...profile },
    branchPerformances: branchPerformances.map((p) => ({ ...p })),
  };
}

// ============================================================
// TODAY & DATE TASKS HELPERS
// ============================================================

export function getTodayTasks(plan: MonthlyPlan): DailyPlan | null {
  const today = getIstanbulDateString();

  for (const week of plan.weeks) {
    for (const day of Object.values(week.days)) {
      if (day.date === today) {
        return day;
      }
    }
  }

  return null;
}

export function getTasksForDate(
  plan: MonthlyPlan,
  date: string
): DailyPlan | null {
  const parsed = parseDateValue(date);
  if (!parsed) return null;

  const targetDate = dateToDateString(parsed);

  for (const week of plan.weeks) {
    for (const day of Object.values(week.days)) {
      if (day.date === targetDate) {
        return day;
      }
    }
  }

  return null;
}

// ============================================================
// WEEK PROGRESS
// ============================================================

export function getWeekProgress(week: WeeklyPlan): WeekProgress {
  const days = Object.values(week.days).filter((day) => !day.isRestDay);
  const completedDays = days.filter((day) => {
    if (day.tasks.length === 0) return false;
    return day.tasks.every((task) => task.isCompleted);
  }).length;

  const totalDays = days.length;
  const progress =
    totalDays > 0 ? Math.round((completedDays / totalDays) * 100) : 0;

  return {
    progress,
    completedDays,
    totalDays,
  };
}

// ============================================================
// BRANCH STATUS OVERLOADS
// ============================================================

export function getBranchStatus(
  performance: BranchPerformance
): SingleBranchStatus;

export function getBranchStatus(
  performances: BranchPerformance[]
): BranchStatusGroup;

export function getBranchStatus(
  input: BranchPerformance | BranchPerformance[]
): SingleBranchStatus | BranchStatusGroup {
  if (Array.isArray(input)) {
    const weak: BranchPerformance[] = [];
    const medium: BranchPerformance[] = [];
    const strong: BranchPerformance[] = [];

    for (const performance of input) {
      const totalQ = Number(performance.totalQuestions ?? 0);
      const correct = Number(performance.correctCount ?? 0);

      let rate = Number(performance.successRate);
      if (!Number.isFinite(rate) || rate <= 0) {
        rate = totalQ > 0 ? (correct / totalQ) * 100 : 0;
      }
      rate = clamp(rate, 0, 100);

      if (rate < 60) {
        weak.push(performance);
      } else if (rate < 80) {
        medium.push(performance);
      } else {
        strong.push(performance);
      }
    }

    return { weak, medium, strong };
  }

  const totalQ = Number(input.totalQuestions ?? 0);
  const correct = Number(input.correctCount ?? 0);

  let successRate = Number(input.successRate);
  if (!Number.isFinite(successRate) || successRate <= 0) {
    successRate = totalQ > 0 ? (correct / totalQ) * 100 : 0;
  }
  successRate = clamp(successRate, 0, 100);

  let status: "critical" | "weak" | "medium" | "strong";
  if (successRate < 40) {
    status = "critical";
  } else if (successRate < 60) {
    status = "weak";
  } else if (successRate < 80) {
    status = "medium";
  } else {
    status = "strong";
  }

  return {
    name: input.name,
    successRate,
    totalQuestions: totalQ,
    status,
  };
}

// ============================================================
// PUBLIC HELPERS
// ============================================================

export function getExamBranches(exam: ExamType): string[] {
  return getBranchesForExam(exam);
}

export function getExamBlueprintWeights(
  exam: ExamType
): Record<string, number> {
  return getDefaultBlueprintWeights(exam);
}
