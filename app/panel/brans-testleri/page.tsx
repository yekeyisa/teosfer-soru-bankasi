"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpenCheck,
  Brain,
  ChevronRight,
  Compass,
  GitBranch,
  Globe2,
  GraduationCap,
  HeartHandshake,
  Landmark,
  Layers3,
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
};

const BRANCHES: Branch[] = [
  {
    slug: "kuran-bilgisi",
    name: "Kur'an Bilgisi & Tecvid",
    description: "Kur'an bilgisi, tecvid ve temel Kur'an ilimleri.",
    icon: ScrollText,
  },
  {
    slug: "tefsir",
    name: "Tefsir & Kur'an İlimleri",
    description: "Tefsir bilgisi, usulü ve Kur'an ilimleri.",
    icon: BookOpenCheck,
  },
  {
    slug: "hadis",
    name: "Hadis & Usulü",
    description: "Hadis bilgisi, kavramları ve hadis usulü.",
    icon: Layers3,
  },
  {
    slug: "fikih-ilmihal",
    name: "Fıkıh / İslam Hukuku",
    description: "Fıkıh, İslam hukuku, ibadetler ve günlük dinî hayat.",
    icon: Scale,
  },
  {
    slug: "kelam-akaid",
    name: "Akaid / Kelam",
    description: "İnanç esasları, akaid ve kelam konuları.",
    icon: ShieldCheck,
  },
  {
    slug: "mezhepler-tarihi",
    name: "Mezhepler Tarihi",
    description: "İslam mezhepleri ve tarihî gelişimleri.",
    icon: GitBranch,
  },
  {
    slug: "siyer",
    name: "Siyer",
    description: "Hz. Muhammed'in hayatı ve siyer bilgisi.",
    icon: Compass,
  },
  {
    slug: "islam-tarihi",
    name: "İslam Tarihi",
    description: "İslam tarihi, medeniyet ve önemli dönemler.",
    icon: Landmark,
  },
  {
    slug: "dinler-tarihi",
    name: "Dinler Tarihi",
    description: "Dinler, inanç sistemleri ve tarihî gelişimleri.",
    icon: Globe2,
  },
  {
    slug: "din-felsefesi",
    name: "Din Felsefesi",
    description: "Din felsefesinin temel problemleri ve yaklaşımları.",
    icon: Lightbulb,
  },
  {
    slug: "islam-felsefesi",
    name: "İslam Felsefesi",
    description: "İslam düşüncesi ve temel felsefî yaklaşımlar.",
    icon: Brain,
  },
  {
    slug: "din-sosyolojisi",
    name: "Din Sosyolojisi",
    description: "Din, toplum ve sosyal yapı ilişkileri.",
    icon: Users2,
  },
  {
    slug: "din-psikolojisi",
    name: "Din Psikolojisi",
    description: "Dinî yaşantı, davranış ve psikolojik süreçler.",
    icon: HeartHandshake,
  },
  {
    slug: "din-egitimi",
    name: "Din Eğitimi",
    description: "Din eğitimi ve temel eğitim yaklaşımları.",
    icon: GraduationCap,
  },
  {
    slug: "dini-hitabet",
    name: "Dini Hitabet",
    description: "Hitabet, iletişim ve dinî anlatım becerileri.",
    icon: MessageSquareQuote,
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
    "siyer",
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
    "kelam-akaid",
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
    "siyer",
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

  useEffect(() => {
    setSearch("");
  }, [examType]);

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
    router.push("/panel/kesfet");
  };

  return (
    <div className="mx-auto max-w-3xl pb-3">
      <header>
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Keşfet sayfasına dön"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.9}
            />
          </button>

          <div className="min-w-0 pt-0.5">
            <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              Branş Testleri
            </h1>

            <p className="mt-1.5 text-[13px] font-medium leading-[1.45] text-[var(--ts-text-secondary)]">
              {examName} · {branches.length} branş
            </p>

            <p className="mt-1 text-[13px] leading-[1.45] text-[var(--ts-text-secondary)]">
              Konu hâkimiyetini ölçmek istediğin branşı seç.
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
            placeholder="Branş ara..."
            aria-label="Branş ara"
            className="h-11 w-full rounded-[14px] border border-slate-200/90 bg-white pl-10 pr-4 text-[13px] font-medium text-[var(--ts-text)] outline-none transition placeholder:text-[#9AA8B8] focus:border-[#7FB0E8] focus:ring-2 focus:ring-[#2464D8]/10 dark:border-white/[0.08] dark:bg-[var(--ts-surface)]"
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
              Branşlar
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
              Branş bulunamadı
            </h3>

            <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
              Arama ifadenle eşleşen bir branş yok.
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
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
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
