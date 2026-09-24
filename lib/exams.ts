export const EXAM_TYPES = ["DKAB", "DHBT", "MBSTS"] as const;
export type ExamType = (typeof EXAM_TYPES)[number];

export function normalizeExam(value: unknown): ExamType | null {
  const exam = typeof value === "string" ? value.trim().toUpperCase() : "";
  return EXAM_TYPES.includes(exam as ExamType) ? (exam as ExamType) : null;
}

// Display mapping from the current product architecture. Existing subject IDs/slugs stay intact.
export type ExamBranch = { slug: string; name: string };
const branch = (slug: string, name: string): ExamBranch => ({ slug, name });
const commonBranches = [
  branch("kuran-bilgisi", "Kur'an Bilgisi"), branch("tefsir", "Tefsir"), branch("hadis", "Hadis"),
  branch("fikih-ilmihal", "Fıkıh / İlmihal"), branch("kelam-akaid", "Kelam / Akaid"),
  branch("mezhepler-tarihi", "Mezhepler Tarihi"), branch("siyer", "Siyer"),
  branch("islam-tarihi", "İslam Tarihi"), branch("dinler-tarihi", "Dinler Tarihi"),
];
export const EXAM_BRANCHES: Record<ExamType, readonly ExamBranch[]> = {
  DKAB: [
    branch("fikih-ilmihal", "Fıkıh / İslam Hukuku"), branch("hadis", "Hadis"),
    branch("islam-tarihi", "İslam Tarihi ve Kültür Medeniyeti"), branch("kelam-akaid", "Kelam / Akaid"),
    branch("tefsir", "Tefsir"), branch("kuran-bilgisi", "Kur'an / Tecvid"),
    branch("mezhepler-tarihi", "Mezhepler Tarihi"),
    branch("din-egitimi", "Din Eğitimi"), branch("din-felsefesi", "Din Felsefesi"),
    branch("din-psikolojisi", "Din Psikolojisi"), branch("din-sosyolojisi", "Din Sosyolojisi"),
    branch("dinler-tarihi", "Dinler Tarihi"), branch("islam-felsefesi", "İslam Felsefesi"),
  ],
  DHBT: [
    ...commonBranches.map((item) => {
      if (item.slug === "kuran-bilgisi") return branch(item.slug, "Kur'an İlimleri & Tecvit");
      if (item.slug === "tefsir") return branch(item.slug, "Tefsir & Usulü");
      return item;
    }),
    branch("islam-ibadet-esaslari", "İslam İbadet Esasları"),
    branch("islam-inanc-esaslari", "İslam İnanç Esasları"),
    branch("islam-ahlaki", "İslam Ahlakı"),
    branch("dini-hitabet", "Dini Hitabet"),
  ],
  MBSTS: commonBranches.filter((item) => item.slug !== "siyer"),
};
export const EXAM_BRANCH_NAMES = {
  DKAB: EXAM_BRANCHES.DKAB.map(b => b.name),
  DHBT: EXAM_BRANCHES.DHBT.map(b => b.name),
  MBSTS: EXAM_BRANCHES.MBSTS.map(b => b.name),
};
export function examBranches(exam: unknown): readonly ExamBranch[] {
  const selected = normalizeExam(exam);
  return selected ? EXAM_BRANCHES[selected] : [];
}
const subjectKey = (value: string) => value.toLocaleLowerCase("tr-TR").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");
const subjectAliases: Record<string, string> = {};
for (const [slug, names] of Object.entries({
  "fikih-ilmihal": ["Fıkıh", "İslam Hukuku", "Fıkıh / İslam Hukuku", "Fıkıh / İlmihal", "Fıkıh & İlmihal"],
  "kelam-akaid": ["Kelam", "Akaid", "Akait", "Kelam / Akaid", "Kelam & Akait", "Akaid / Kelam"],
  "kuran-bilgisi": [
    "Kur'an Bilgisi",
    "Kur'an Bilgisi & Tecvid",
    "Kur'an İlimleri & Tecvit",
    "Kur'an / Tecvid",
    "Kur'an-ı Kerim ve Tecvid",
  ],
  "tefsir": ["Tefsir", "Tefsir & Kur'an İlimleri", "Tefsir & Usulü"],
  "hadis": ["Hadis", "Hadis & Usulü"],
  "islam-tarihi": ["İslam Tarihi", "İslam Tarihi ve Kültür Medeniyeti", "İslam Tarihi Kültür Medeniyeti"],
})) for (const name of names) subjectAliases[subjectKey(name)] = slug;

const canonicalSubjectDisplayNames: Record<string, string> = {
  "fikih-ilmihal": "Fıkıh / İslam Hukuku",
  "kelam-akaid": "Akaid / Kelam",
  "kuran-bilgisi": "Kur'an Bilgisi & Tecvid",
};

export function canonicalSubjectDisplayName(
  value: unknown,
  fallback = "Genel"
): string {
  if (typeof value !== "string") return fallback;

  const raw = value.trim();
  if (!raw) return fallback;

  const key = subjectKey(raw);
  const slug =
    subjectAliases[key] ??
    Object.keys(canonicalSubjectDisplayNames).find(
      (candidate) => subjectKey(candidate) === key
    );

  return (slug && canonicalSubjectDisplayNames[slug]) || raw;
}
export function examBranchName(exam: unknown, value: unknown): string | null {
  if (typeof value !== "string") return null;
  const key = subjectKey(value);
  return examBranches(exam).find(b => subjectKey(b.slug) === key || subjectKey(b.name) === key || b.slug === subjectAliases[key])?.name ?? null;
}

export function examBranchDisplayName(
  exam: unknown,
  value: unknown,
  fallback = "Genel"
): string {
  if (typeof value !== "string") return fallback;
  const raw = value.trim();
  if (!raw) return fallback;
  return examBranchName(exam, raw) ?? raw;
}

export const DUEL_RULES = Object.freeze({
  questionCount: 10, secondsPerQuestion: 25, correctPoints: 20,
  maxLives: 5, entryLives: 3, entryCredits: 9, adLives: 3,
  initialRating: 1000, eloK: 32, humanSearchSeconds: 8,
});
