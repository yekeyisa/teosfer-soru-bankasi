"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpenCheck,
  BookText,
  Brain,
  ChevronRight,
  Compass,
  GitBranch,
  Globe2,
  GraduationCap,
  HeartHandshake,
  Landmark,
  Lightbulb,
  MessageSquareQuote,
  Search,
  ScrollText,
  ShieldCheck,
  Scale,
  Users2,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";

type ExamType = "DKAB" | "DHBT" | "MBSTS";

type Branch = {
  slug: string;
  name: string;
  description: string;
  icon: React.ElementType;
  tone: "blue" | "teal" | "amber" | "violet";
};

const ICON_TONES = {
  blue: "bg-[#E8F1FF] text-[#1765C1] dark:bg-[#19395B] dark:text-[#8CC5FF]",
  teal: "bg-[#E4F6F3] text-[#087E80] dark:bg-[#123A43] dark:text-[#64D4D0]",
  amber: "bg-[#FFF2DD] text-[#A66516] dark:bg-[#3C3023] dark:text-[#F3C179]",
  violet: "bg-[#F0ECFF] text-[#7051B2] dark:bg-[#302B4B] dark:text-[#B9ACFF]",
} as const;

const BRANCHES: Branch[] = [
  {
    slug: "kuran-bilgisi",
    name: "Kur'an Bilgisi & Tecvid",
    description: "Kur'an bilgisi, tecvid ve temel Kur'an ilimleri.",
    icon: ScrollText,
    tone: "blue",
  },
  {
    slug: "tefsir",
    name: "Tefsir & Kur'an İlimleri",
    description: "Tefsir bilgisi, usulü ve Kur'an ilimleri.",
    icon: BookOpenCheck,
    tone: "blue",
  },
  {
    slug: "hadis",
    name: "Hadis & Usulü",
    description: "Hadis bilgisi, kavramları ve hadis usulü.",
    icon: BookText,
    tone: "teal",
  },
  {
    slug: "fikih-ilmihal",
    name: "Fıkıh / İslam Hukuku",
    description: "Fıkıh, İslam hukuku, ibadetler ve günlük dinî hayat.",
    icon: Scale,
    tone: "teal",
  },
  {
    slug: "islam-ibadet-esaslari",
    name: "İslam İbadet Esasları",
    description: "İbadet esasları ve temel uygulamalar.",
    icon: BookOpenCheck,
    tone: "teal",
  },
  {
    slug: "kelam-akaid",
    name: "Akaid / Kelam",
    description: "İnanç esasları, akaid ve kelam konuları.",
    icon: ShieldCheck,
    tone: "blue",
  },
  {
    slug: "islam-inanc-esaslari",
    name: "İslam İnanç Esasları",
    description: "İman ve inanç esaslarına ilişkin konular.",
    icon: ShieldCheck,
    tone: "blue",
  },
  {
    slug: "islam-ahlaki",
    name: "İslam Ahlakı",
    description: "Ahlak ilkeleri ve dinî yaşantı.",
    icon: HeartHandshake,
    tone: "violet",
  },
  {
    slug: "mezhepler-tarihi",
    name: "Mezhepler Tarihi",
    description: "İslam mezhepleri ve tarihî gelişimleri.",
    icon: GitBranch,
    tone: "amber",
  },
  {
    slug: "siyer",
    name: "Siyer",
    description: "Hz. Muhammed'in hayatı ve siyer bilgisi.",
    icon: Compass,
    tone: "teal",
  },
  {
    slug: "islam-tarihi",
    name: "İslam Tarihi",
    description: "İslam tarihi, medeniyet ve önemli dönemler.",
    icon: Landmark,
    tone: "amber",
  },
  {
    slug: "dinler-tarihi",
    name: "Dinler Tarihi",
    description: "Dinler, inanç sistemleri ve tarihî gelişimleri.",
    icon: Globe2,
    tone: "amber",
  },
  {
    slug: "din-felsefesi",
    name: "Din Felsefesi",
    description: "Din felsefesinin temel problemleri ve yaklaşımları.",
    icon: Lightbulb,
    tone: "violet",
  },
  {
    slug: "islam-felsefesi",
    name: "İslam Felsefesi",
    description: "İslam düşüncesi ve temel felsefî yaklaşımlar.",
    icon: Brain,
    tone: "violet",
  },
  {
    slug: "din-sosyolojisi",
    name: "Din Sosyolojisi",
    description: "Din, toplum ve sosyal yapı ilişkileri.",
    icon: Users2,
    tone: "teal",
  },
  {
    slug: "din-psikolojisi",
    name: "Din Psikolojisi",
    description: "Dinî yaşantı, davranış ve psikolojik süreçler.",
    icon: HeartHandshake,
    tone: "violet",
  },
  {
    slug: "din-egitimi",
    name: "Din Eğitimi",
    description: "Din eğitimi ve temel eğitim yaklaşımları.",
    icon: GraduationCap,
    tone: "blue",
  },
  {
    slug: "dini-hitabet",
    name: "Dini Hitabet",
    description: "Hitabet, iletişim ve dinî anlatım becerileri.",
    icon: MessageSquareQuote,
    tone: "teal",
  },
];

const EXAM_BRANCHES: Record<ExamType, string[]> = {
  DKAB: [
    "kuran-bilgisi",
    "tefsir",
    "hadis",
    "fikih-ilmihal",
    "kelam-akaid",
    "mezhepler-tarihi",
    "islam-tarihi",
    "dinler-tarihi",
    "din-felsefesi",
    "islam-felsefesi",
    "din-sosyolojisi",
    "din-psikolojisi",
    "din-egitimi",
  ],
  DHBT: [
    "kuran-bilgisi",
    "tefsir",
    "hadis",
    "fikih-ilmihal",
    "islam-ibadet-esaslari",
    "kelam-akaid",
    "islam-inanc-esaslari",
    "islam-ahlaki",
    "mezhepler-tarihi",
    "siyer",
    "islam-tarihi",
    "dinler-tarihi",
    "dini-hitabet",
  ],
  MBSTS: [
    "kuran-bilgisi",
    "tefsir",
    "hadis",
    "fikih-ilmihal",
    "kelam-akaid",
    "mezhepler-tarihi",
    "islam-tarihi",
    "dinler-tarihi",
  ],
};

function normalizeExamType(
  value: string | null | undefined
): ExamType | null {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();

  if (
    normalized === "DKAB" ||
    normalized === "DHBT" ||
    normalized === "MBSTS"
  ) {
    return normalized;
  }

  return null;
}

function examDisplayName(examType: ExamType) {
  return examType === "DKAB" ? "DKAB ÖABT" : examType;
}

export default function BranchTestsPage() {
  const router = useRouter();
  const { profile } = useAuth();
  const [search, setSearch] = useState("");

  const examType = useMemo<ExamType>(
    () => normalizeExamType(profile?.exam_type) ?? "DHBT",
    [profile?.exam_type]
  );

  const [searchExamType, setSearchExamType] = useState(examType);
  if (searchExamType !== examType) {
    setSearchExamType(examType);
    setSearch("");
  }

  const branches = useMemo(
    () =>
      BRANCHES.filter((branch) =>
        EXAM_BRANCHES[examType].includes(branch.slug)
      ),
    [examType]
  );

  const filteredBranches = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr-TR");

    if (!query) {
      return branches;
    }

    return branches.filter((branch) =>
      branch.name.toLocaleLowerCase("tr-TR").includes(query)
    );
  }, [branches, search]);

  const examName = examDisplayName(examType);

  const handleBack = () => {
    router.push("/panel/konu-ogren");
  };

  return (
    <div className="mx-auto max-w-3xl pb-3">
      <header>
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Konu Öğren sayfasına dön"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.9}
            />
          </button>

          <div className="min-w-0 pt-0.5">
            <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              Ders ve Konu Testleri
            </h1>

            <p className="mt-1.5 text-[13px] font-medium leading-[1.45] text-[var(--ts-text-secondary)]">
              {examName} · {branches.length} ders
            </p>

            <p className="mt-1 text-[13px] leading-[1.45] text-[var(--ts-text-secondary)]">
              Öğrenmek ve konu testlerini çözmek istediğiniz dersi seçin.
            </p>
          </div>
        </div>

        <div className="relative mt-4">
          <Search
            size={17}
            strokeWidth={1.8}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8797AA]"
            aria-hidden="true"
          />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Ders ara..."
            aria-label="Ders ara"
            className="h-11 w-full rounded-[14px] border border-slate-200/90 bg-white pl-10 pr-4 text-base font-medium text-[var(--ts-text)] outline-none transition placeholder:text-[#9AA8B8] focus:border-[#7FB0E8] focus:ring-2 focus:ring-[#2464D8]/10 dark:border-white/[0.08] dark:bg-[var(--ts-surface)]"
          />
        </div>
      </header>

      <section aria-labelledby="branches-title" className="mt-5">
        <div className="flex items-end justify-between gap-3 px-1">
          <div className="min-w-0">
            <h2
              id="branches-title"
              className="text-[14px] font-bold tracking-[-0.01em] text-[#40566F] dark:text-slate-300"
            >
              Dersler
            </h2>
          </div>

          {search.trim() ? (
            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[var(--ts-text-secondary)]">
              {filteredBranches.length} sonuç
            </span>
          ) : null}
        </div>

        {filteredBranches.length === 0 ? (
          <div className="mt-2.5 rounded-[16px] border border-slate-100/90 bg-white px-4 py-8 text-center shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8]">
              <Search size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>

            <h3 className="mt-3 text-[14px] font-bold text-[var(--ts-text)]">
              Ders bulunamadı
            </h3>

            <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
              Arama ifadenizle eşleşen bir ders yok.
            </p>
          </div>
        ) : (
          <div className="mt-2.5 space-y-2.5">
            {filteredBranches.map((branch) => {
              const Icon = branch.icon;

              return (
                <Link
                  key={branch.slug}
                  href={`/panel/brans-testleri/${branch.slug}`}
                  className="group flex min-h-[72px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
                >
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${ICON_TONES[branch.tone]}`}>
                    <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
                      {branch.name}
                    </h3>

                    <p className="mt-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
                      {branch.description}
                    </p>
                  </div>

                  <ChevronRight
                    size={17}
                    strokeWidth={1.9}
                    className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
