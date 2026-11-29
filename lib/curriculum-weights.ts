import type { ExamBranch, ExamType } from "@/lib/exams";

export type CurriculumPriorityTier = "high" | "medium" | "low";

export type CurriculumBranchWeight = {
  tier: CurriculumPriorityTier;
  priorityLabel: string;
  weightLabel: string;
  sectionTag?: "DHBT-1" | "DHBT-2";
  weightPercent: number;
  estimatedQuestions: string;
};

const DKAB_WEIGHTS: Record<string, CurriculumBranchWeight> = {
  "islam-tarihi": {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%16 · ~8 Soru",
    weightPercent: 16,
    estimatedQuestions: "~8 soru",
  },
  "fikih-ilmihal": {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%14 · ~7 Soru",
    weightPercent: 14,
    estimatedQuestions: "~7 soru",
  },
  "kelam-akaid": {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%12 · ~6 Soru",
    weightPercent: 12,
    estimatedQuestions: "~6 soru",
  },
  hadis: {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%10 · ~5 Soru",
    weightPercent: 10,
    estimatedQuestions: "~5 soru",
  },
  tefsir: {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%10 · ~5 Soru",
    weightPercent: 10,
    estimatedQuestions: "~5 soru",
  },
  "kuran-bilgisi": {
    tier: "medium",
    priorityLabel: "Orta Ağırlık",
    weightLabel: "%8 · ~4 Soru",
    weightPercent: 8,
    estimatedQuestions: "~4 soru",
  },
  "mezhepler-tarihi": {
    tier: "medium",
    priorityLabel: "Orta Ağırlık",
    weightLabel: "%6 · ~3 Soru",
    weightPercent: 6,
    estimatedQuestions: "~3 soru",
  },
  "din-egitimi": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%4 · ~2 Soru",
    weightPercent: 4,
    estimatedQuestions: "~2 soru",
  },
  "din-felsefesi": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%4 · ~2 Soru",
    weightPercent: 4,
    estimatedQuestions: "~2 soru",
  },
  "din-psikolojisi": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%4 · ~2 Soru",
    weightPercent: 4,
    estimatedQuestions: "~2 soru",
  },
  "din-sosyolojisi": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%4 · ~2 Soru",
    weightPercent: 4,
    estimatedQuestions: "~2 soru",
  },
  "dinler-tarihi": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%4 · ~2 Soru",
    weightPercent: 4,
    estimatedQuestions: "~2 soru",
  },
  "islam-felsefesi": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%4 · ~2 Soru",
    weightPercent: 4,
    estimatedQuestions: "~2 soru",
  },
};

const DHBT_WEIGHTS: Record<string, CurriculumBranchWeight> = {
  siyer: {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%12,5 · ~5 Soru",
    sectionTag: "DHBT-1",
    weightPercent: 12.5,
    estimatedQuestions: "~5 soru",
  },
  "islam-ibadet-esaslari": {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%12,5 · ~5 Soru",
    sectionTag: "DHBT-1",
    weightPercent: 12.5,
    estimatedQuestions: "~5 soru",
  },
  "kuran-bilgisi": {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%10 · ~4 Soru",
    sectionTag: "DHBT-1",
    weightPercent: 10,
    estimatedQuestions: "~4 soru",
  },
  "fikih-ilmihal": {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%9 · ~4 Soru",
    sectionTag: "DHBT-2",
    weightPercent: 9,
    estimatedQuestions: "~4 soru",
  },
  tefsir: {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%9 · ~4 Soru",
    sectionTag: "DHBT-2",
    weightPercent: 9,
    estimatedQuestions: "~4 soru",
  },
  hadis: {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%9 · ~4 Soru",
    sectionTag: "DHBT-2",
    weightPercent: 9,
    estimatedQuestions: "~4 soru",
  },
  "islam-inanc-esaslari": {
    tier: "medium",
    priorityLabel: "Orta Ağırlık",
    weightLabel: "%7,5 · ~3 Soru",
    sectionTag: "DHBT-1",
    weightPercent: 7.5,
    estimatedQuestions: "~3 soru",
  },
  "islam-ahlaki": {
    tier: "medium",
    priorityLabel: "Orta Ağırlık",
    weightLabel: "%7,5 · ~3 Soru",
    sectionTag: "DHBT-1",
    weightPercent: 7.5,
    estimatedQuestions: "~3 soru",
  },
  "kelam-akaid": {
    tier: "medium",
    priorityLabel: "Orta Ağırlık",
    weightLabel: "%6 · ~2-3 Soru",
    sectionTag: "DHBT-2",
    weightPercent: 6,
    estimatedQuestions: "~2-3 soru",
  },
  "islam-tarihi": {
    tier: "medium",
    priorityLabel: "Orta Ağırlık",
    weightLabel: "%6 · ~2-3 Soru",
    sectionTag: "DHBT-2",
    weightPercent: 6,
    estimatedQuestions: "~2-3 soru",
  },
  "dinler-tarihi": {
    tier: "medium",
    priorityLabel: "Orta Ağırlık",
    weightLabel: "%5 · ~2 Soru",
    sectionTag: "DHBT-2",
    weightPercent: 5,
    estimatedQuestions: "~2 soru",
  },
  "mezhepler-tarihi": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%3 · ~1-2 Soru",
    sectionTag: "DHBT-2",
    weightPercent: 3,
    estimatedQuestions: "~1-2 soru",
  },
  "dini-hitabet": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%3 · ~1-2 Soru",
    sectionTag: "DHBT-2",
    weightPercent: 3,
    estimatedQuestions: "~1-2 soru",
  },
};

const MBSTS_WEIGHTS: Record<string, CurriculumBranchWeight> = {
  "fikih-ilmihal": {
    tier: "high",
    priorityLabel: "1. Öncelik · Ana Alan",
    weightLabel: "%33 · ~20 Soru",
    weightPercent: 33,
    estimatedQuestions: "~20 soru",
  },
  "kuran-bilgisi": {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%12 · ~7 Soru",
    weightPercent: 12,
    estimatedQuestions: "~7 soru",
  },
  tefsir: {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%12 · ~7 Soru",
    weightPercent: 12,
    estimatedQuestions: "~7 soru",
  },
  hadis: {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%12 · ~7 Soru",
    weightPercent: 12,
    estimatedQuestions: "~7 soru",
  },
  "kelam-akaid": {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%12 · ~7 Soru",
    weightPercent: 12,
    estimatedQuestions: "~7 soru",
  },
  "islam-tarihi": {
    tier: "high",
    priorityLabel: "Yüksek Öncelik",
    weightLabel: "%12 · ~7 Soru",
    weightPercent: 12,
    estimatedQuestions: "~7 soru",
  },
  "mezhepler-tarihi": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%4 · ~3 Soru",
    weightPercent: 4,
    estimatedQuestions: "~3 soru",
  },
  "dinler-tarihi": {
    tier: "low",
    priorityLabel: "Tamamlayıcı Alan",
    weightLabel: "%3 · ~2 Soru",
    weightPercent: 3,
    estimatedQuestions: "~2 soru",
  },
};

const FALLBACK_WEIGHT: CurriculumBranchWeight = {
  tier: "medium",
  priorityLabel: "Müfredat Dersi",
  weightLabel: "Müfredat Kapsamı",
  weightPercent: 5,
  estimatedQuestions: "",
};

const EXAM_CURRICULUM_MAP: Record<
  ExamType,
  Record<string, CurriculumBranchWeight>
> = {
  DKAB: DKAB_WEIGHTS,
  DHBT: DHBT_WEIGHTS,
  MBSTS: MBSTS_WEIGHTS,
};

export function getCurriculumWeight(
  examType: ExamType,
  branchSlug: string
): CurriculumBranchWeight {
  return EXAM_CURRICULUM_MAP[examType]?.[branchSlug] ?? FALLBACK_WEIGHT;
}

export function sortBranchesByCurriculumPriority(
  examType: ExamType,
  branches: readonly ExamBranch[]
): ExamBranch[] {
  return [...branches].sort((a, b) => {
    const wa = getCurriculumWeight(examType, a.slug);
    const wb = getCurriculumWeight(examType, b.slug);
    if (wb.weightPercent !== wa.weightPercent) {
      return wb.weightPercent - wa.weightPercent;
    }
    return a.name.localeCompare(b.name, "tr-TR");
  });
}

export function getPriorityBadgeClasses(tier: CurriculumPriorityTier): string {
  switch (tier) {
    case "high":
      return "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300";
    case "medium":
      return "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300";
    case "low":
      return "border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)]";
  }
}
