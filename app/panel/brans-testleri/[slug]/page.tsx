"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Loader2,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { getSharedBranchTestIds } from "@/lib/catalogUserCache";
import {
  getActiveCatalogCategories,
  getActiveSubjectBySlug,
} from "@/lib/catalogStaticCache";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";
import { examBranches } from "@/lib/exams";

type ExamType = "DKAB" | "DHBT" | "MBSTS";

type Branch = {
  slug: string;
  name: string;
  description: string;
};

type SubjectRow = {
  id: string;
  name: string;
  slug: string;
};

type TestCategory = {
  id: string;
  name: string;
  slug: string;
  scope: "branch_test";
  exam_type: string | null;
  parent_category_id: string | null;
  is_active: boolean;
  sort_order: number;
  selection_mode:
    | "difficulty"
    | "mixed"
    | "tags"
    | "difficulty_and_tags";
  difficulty: string | null;
  required_tags: string[] | null;
  easy_percentage: number | null;
  medium_percentage: number | null;
  hard_percentage: number | null;
};

type ExamTest = {
  id: string;
  test_no: number;
  title: string;
  is_active: boolean;
  is_free: boolean;
  credit_cost: number;
  test_type: "branch";
  exam_type: string;
  subject_id: string;
  category_id: string | null;
  is_unlocked: boolean;
};

const BRANCHES: Branch[] = [
  {
    slug: "kuran-bilgisi",
    name: "Kur'an Bilgisi & Tecvid",
    description: "Kur'an bilgisi, tecvid ve temel Kur'an ilimleri.",
  },
  {
    slug: "tefsir",
    name: "Tefsir & Kur'an İlimleri",
    description: "Tefsir bilgisi, usulü ve Kur'an ilimleri.",
  },
  {
    slug: "hadis",
    name: "Hadis & Usulü",
    description: "Hadis bilgisi, kavramları ve hadis usulü.",
  },
  {
    slug: "fikih-ilmihal",
    name: "Fıkıh / İslam Hukuku",
    description: "Fıkıh, İslam hukuku, ibadetler ve günlük dinî hayat.",
  },
  {
    slug: "islam-ibadet-esaslari",
    name: "İslam İbadet Esasları",
    description: "İbadet esasları ve temel uygulamalar.",
  },
  {
    slug: "kelam-akaid",
    name: "Akaid / Kelam",
    description: "İnanç esasları, akaid ve kelam konuları.",
  },
  {
    slug: "islam-inanc-esaslari",
    name: "İslam İnanç Esasları",
    description: "İman ve inanç esaslarına ilişkin konular.",
  },
  {
    slug: "islam-ahlaki",
    name: "İslam Ahlakı",
    description: "Ahlak ilkeleri ve dinî yaşantı.",
  },
  {
    slug: "mezhepler-tarihi",
    name: "Mezhepler Tarihi",
    description: "İslam mezhepleri ve tarihî gelişimleri.",
  },
  {
    slug: "siyer",
    name: "Siyer",
    description: "Hz. Muhammed'in hayatı ve siyer bilgisi.",
  },
  {
    slug: "islam-tarihi",
    name: "İslam Tarihi",
    description: "İslam tarihi, medeniyet ve önemli dönemler.",
  },
  {
    slug: "dinler-tarihi",
    name: "Dinler Tarihi",
    description: "Dinler, inanç sistemleri ve tarihî gelişimleri.",
  },
  {
    slug: "din-felsefesi",
    name: "Din Felsefesi",
    description: "Din felsefesinin temel problemleri ve yaklaşımları.",
  },
  {
    slug: "islam-felsefesi",
    name: "İslam Felsefesi",
    description: "İslam düşüncesi ve temel felsefî yaklaşımlar.",
  },
  {
    slug: "din-sosyolojisi",
    name: "Din Sosyolojisi",
    description: "Din, toplum ve sosyal yapı ilişkileri.",
  },
  {
    slug: "din-psikolojisi",
    name: "Din Psikolojisi",
    description: "Dinî yaşantı, davranış ve psikolojik süreçler.",
  },
  {
    slug: "din-egitimi",
    name: "Din Eğitimi",
    description: "Din eğitimi ve temel eğitim yaklaşımları.",
  },
  {
    slug: "dini-hitabet",
    name: "Dini Hitabet",
    description: "Hitabet, iletişim ve dinî anlatım becerileri.",
  },
];

function normalizeSelectedExam(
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

function mixedDistributionLabel(category: TestCategory) {
  if (
    category.selection_mode !== "mixed" ||
    category.easy_percentage === null ||
    category.medium_percentage === null ||
    category.hard_percentage === null
  ) {
    return null;
  }

  return `%${category.easy_percentage} kolay · %${category.medium_percentage} orta · %${category.hard_percentage} zor`;
}


function CategorySymbol({ slug }: { slug: string }) {
  const svgClass = "h-6 w-6";

  switch (slug) {
    case "dinler-tarihine-giris-ve-temel-kavramlar":
      return (
        <BookOpen
          size={23}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      );

    case "yahudilik":
      return (
        <svg
          viewBox="0 0 24 24"
          className={svgClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.55"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3.5 20 17.5H4L12 3.5Z" />
          <path d="M12 20.5 4 6.5h16L12 20.5Z" />
        </svg>
      );

    case "hristiyanlik":
      return (
        <svg
          viewBox="0 0 24 24"
          className={svgClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 3v18" />
          <path d="M7.5 8h9" />
        </svg>
      );

    case "hint-dinleri":
      return (
        <svg
          viewBox="0 0 24 24"
          className={svgClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 19c-3.8-1.8-5.7-4.4-5.7-7.1 2.6.1 4.6 1.1 5.7 3.1" />
          <path d="M12 19c3.8-1.8 5.7-4.4 5.7-7.1-2.6.1-4.6 1.1-5.7 3.1" />
          <path d="M12 19c-1.9-3.1-1.9-6.6 0-10 1.9 3.4 1.9 6.9 0 10Z" />
          <path d="M5 19h14" />
        </svg>
      );

    case "cin-ve-japon-dinleri":
      return (
        <svg
          viewBox="0 0 24 24"
          className={svgClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="9" cy="12" r="5.2" />
          <path d="M9 6.8c2 1 2 3.2 0 4.2s-2 3.2 0 6.2" />
          <circle cx="9" cy="9" r=".65" fill="currentColor" stroke="none" />
          <circle cx="9" cy="15" r=".65" fill="currentColor" stroke="none" />
          <path d="M16.2 7.5h5" />
          <path d="M17 9h3.4" />
          <path d="M17.5 9v8.5" />
          <path d="M19.9 9v8.5" />
        </svg>
      );

    case "iran-kokenli-dinler":
      return (
        <svg
          viewBox="0 0 24 24"
          className={svgClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.55"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12.2 3.5c1 3-1.8 4.6-.4 7 1.1-1 1.8-2.1 2-3.4 2.6 2.1 4 4.6 3.3 7.5-.6 2.8-2.7 5-5.6 5.4-3.8.5-7-2.3-7-6 0-2.8 1.7-5.4 4.8-7.5-.2 2 .4 3.5 1.5 4.5.1-2.2.4-4.6 1.4-7.5Z" />
        </svg>
      );

    case "sabiilik":
      return (
        <svg
          viewBox="0 0 24 24"
          className={svgClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2.5v19" />
          <path d="M5.5 7h13" />

          <path d="M6.8 7.2c1.5 1.6 3.2 2.4 5.2 2.4s3.7-.8 5.2-2.4" />
          <path d="M7.3 7.4v4.5c1.4.9 3 1.3 4.7 1.3s3.3-.4 4.7-1.3V7.4" />

          <path d="M7 6 6.2 4.7" />
          <path d="M8.7 5.9 8.1 4.2" />
          <path d="M10.5 5.8 10.1 3.9" />
          <path d="M13.5 5.8 13.9 3.9" />
          <path d="M15.3 5.9 15.9 4.2" />
          <path d="M17 6 17.8 4.7" />
        </svg>
      );

    case "geleneksel-yerli-dinler":
      return (
        <svg
          viewBox="0 0 24 24"
          className={svgClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="9" r="3" />
          <path d="M12 2.5v2" />
          <path d="M5.5 5.5 7 7" />
          <path d="m17 7 1.5-1.5" />
          <path d="M3.5 12h2" />
          <path d="M18.5 12h2" />
          <path d="M7 20c.8-3.1 2.5-5 5-5s4.2 1.9 5 5" />
          <path d="M4 21h16" />
        </svg>
      );

    case "yeni-dini-hareketler":
      return (
        <svg
          viewBox="0 0 24 24"
          className={svgClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="2.2" />
          <ellipse cx="12" cy="12" rx="8.5" ry="3.6" />
          <ellipse
            cx="12"
            cy="12"
            rx="8.5"
            ry="3.6"
            transform="rotate(60 12 12)"
          />
          <ellipse
            cx="12"
            cy="12"
            rx="8.5"
            ry="3.6"
            transform="rotate(120 12 12)"
          />
        </svg>
      );

    default:
      return (
        <BookOpen
          size={23}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      );
  }
}

export default function BranchTestsPage() {
  const params = useParams();
  const { user, profile, loading: authLoading } = useAuth();

  const examType = useMemo<ExamType>(
    () => normalizeSelectedExam(profile?.exam_type) ?? "DHBT",
    [profile?.exam_type]
  );

  const [categories, setCategories] = useState<TestCategory[]>([]);
  const [tests, setTests] = useState<ExamTest[]>([]);
  const [loading, setLoading] = useState(true);
  const userId = user?.id;
  const accessRevision = useCatalogAccessRefresh(userId);


  const [error, setError] = useState("");

  const slug = useMemo(() => {
    const value = params?.slug;

    if (Array.isArray(value)) {
      return value[0] || "";
    }

    return typeof value === "string" ? value : "";
  }, [params]);

  const branch = useMemo(
    () => BRANCHES.find(
      (item) => item.slug === slug &&
        examBranches(examType).some((allowed) => allowed.slug === item.slug)
    ),
    [slug, examType]
  );

  const loadCatalog = useCallback(async () => {
    if (!branch) return;

    setLoading(true);
    setError("");

    try {
      const {
        data: subjectData,
        error: subjectError,
      } = await getActiveSubjectBySlug(
        branch.slug
      );

      if (subjectError) {
        throw subjectError;
      }

      if (!subjectData) {
        throw new Error("Bu branş sistemde bulunamadı.");
      }

      const resolvedSubject = subjectData as SubjectRow;
      const [categoryResult, sharedTestsResult] = await Promise.all([
        getActiveCatalogCategories(
          "branch_test",
          resolvedSubject.id
        ),
        getSharedBranchTestIds(userId, examType),
      ]);

      if (categoryResult.error) {
        throw categoryResult.error;
      }

      if (sharedTestsResult.error) {
        throw sharedTestsResult.error;
      }

      const availableCategories = (categoryResult.data ?? []) as TestCategory[];
      const sharedTestIds = new Set(
        (sharedTestsResult.data ?? []).map(
          (row: { exam_test_id: string }) => String(row.exam_test_id)
        )
      );

      setCategories(availableCategories);

      if (availableCategories.length === 0 || sharedTestIds.size === 0) {
        setTests([]);
        return;
      }

      const categoryIds = availableCategories.map((category) => category.id);

      const { data: testData, error: testError } = await supabase
        .from("exam_tests")
        .select(
          "id, test_no, title, is_active, is_free, credit_cost, test_type, exam_type, subject_id, category_id"
        )
        .eq("test_type", "branch")
        .eq("is_active", true)
        .eq("subject_id", resolvedSubject.id)
        .in("category_id", categoryIds)
        .order("test_no", { ascending: true });

      if (testError) {
        throw testError;
      }

      const normalizedTests = (testData ?? [])
        .filter((test) => sharedTestIds.has(test.id))
        .map((test) => ({
          ...(test as ExamTest),
          is_unlocked: false,
        }));

      const testIds = normalizedTests.map((test) => test.id);

      if (userId && testIds.length > 0) {
        const { data: unlockRows, error: unlockError } = await supabase
          .from("current_catalog_test_unlocks")
          .select("exam_test_id")
          .eq("user_id", userId)
          .in("exam_test_id", testIds);

        if (unlockError) {
          throw unlockError;
        }

        const unlockedIds = new Set(
          (unlockRows ?? []).map((row) => String(row.exam_test_id))
        );

        for (const test of normalizedTests) {
          test.is_unlocked = unlockedIds.has(test.id);
        }
      }

      setTests(normalizedTests);
    } catch (err) {
      console.error("Branş testleri yüklenemedi:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Branş testleri yüklenirken beklenmeyen bir hata oluştu."
      );

      setTests([]);
    } finally {
      setLoading(false);
    }
  }, [branch, examType, userId]);

  useEffect(() => {
    if (authLoading || !branch || !slug) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void loadCatalog();
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [authLoading, branch, slug, accessRevision, loadCatalog]);

  const groupedTests = useMemo(() => {
    const map = new Map<string, ExamTest[]>();

    for (const category of categories) {
      map.set(category.id, []);
    }

    for (const test of tests) {
      if (!test.category_id || !map.has(test.category_id)) {
        continue;
      }

      map.get(test.category_id)?.push(test);
    }

    for (const items of map.values()) {
      items.sort((a, b) => a.test_no - b.test_no);
    }

    return map;
  }, [categories, tests]);

  const topLevelCategories = useMemo(
    () =>
      categories.filter(
        (category) => !category.parent_category_id
      ),
    [categories]
  );

  const childCategoriesByParent = useMemo(() => {
    const map = new Map<string, TestCategory[]>();

    for (const category of categories) {
      if (!category.parent_category_id) {
        continue;
      }

      const current =
        map.get(category.parent_category_id) ?? [];

      current.push(category);
      map.set(category.parent_category_id, current);
    }

    for (const items of map.values()) {
      items.sort(
        (a, b) =>
          a.sort_order - b.sort_order ||
          a.name.localeCompare(b.name, "tr")
      );
    }

    return map;
  }, [categories]);

  function renderCategoryCard(
    category: TestCategory
  ): React.ReactNode {
    const categoryTests =
      groupedTests.get(category.id) ?? [];

    const childCategories =
      childCategoriesByParent.get(category.id) ?? [];

    const distribution =
      mixedDistributionLabel(category);

    if (childCategories.length > 0) {
      return (
        <Link
          key={category.id}
          href={`/panel/brans-testleri/${slug}/${category.slug}`}
          aria-label={`${category.name} alt kategorilerini a\u00e7`}
          className="group flex min-h-[82px] w-full items-center gap-3 rounded-[18px] border border-slate-100/90 bg-white p-3.5 shadow-[0_3px_12px_-4px_rgba(15,23,42,0.07)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] border border-[#2464D8]/10 bg-[#EDF4FC] text-[#2464D8] dark:border-[#74A2F2]/10 dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
            <CategorySymbol slug={category.slug} />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="text-[14px] font-extrabold leading-[1.3] tracking-[-0.015em] text-[var(--ts-text)]">
              {category.name}
            </h3>

            <p className="mt-1 text-[11px] leading-4 text-[var(--ts-text-secondary)]">
              {childCategories.length} alt kategori
            </p>
          </div>

          <ChevronRight
            size={18}
            strokeWidth={1.9}
            className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
            aria-hidden="true"
          />
        </Link>
      );
    }

    return (
      <Link
        key={category.id}
        href={`/panel/brans-testleri/${encodeURIComponent(
          slug
        )}/${encodeURIComponent(
          category.slug
        )}`}
        aria-label={category.name}
        className="group flex min-h-[82px] w-full items-center gap-3 rounded-[18px] border border-slate-100/90 bg-white p-3.5 shadow-[0_3px_12px_-4px_rgba(15,23,42,0.07)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] border border-[#2464D8]/10 bg-[#EDF4FC] text-[#2464D8] dark:border-[#74A2F2]/10 dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
          <CategorySymbol
            slug={category.slug}
          />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-extrabold leading-[1.3] tracking-[-0.015em] text-[var(--ts-text)]">
            {category.name}
          </h3>
        </div>

        <ChevronRight
          size={18}
          strokeWidth={1.9}
          aria-hidden="true"
          className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
        />
      </Link>
    );
  }

  if (!branch) {
    return (
      <div className="mx-auto max-w-3xl pb-3">
        <Link
          href="/panel/brans-testleri"
          className="inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-[var(--ts-text-secondary)] transition-colors hover:text-[var(--ts-brand)]"
        >
          <ArrowLeft size={16} strokeWidth={1.9} aria-hidden="true" />
          Tüm branşlara dön
        </Link>

        <div className="mt-4 rounded-[16px] border border-slate-100/90 bg-white px-4 py-8 text-center shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
          <h1 className="text-[17px] font-bold text-[var(--ts-text)]">
            Branş bulunamadı
          </h1>

          <p className="mt-1.5 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
            Bu branş sistemde tanımlı değil veya bağlantı geçersiz.
          </p>
        </div>
      </div>
    );
  }

  const examName = examDisplayName(examType);

  return (
    <>
      <div className="mx-auto max-w-3xl pb-3">
        <Link
          href="/panel/brans-testleri"
          className="inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-[var(--ts-text-secondary)] transition-colors hover:text-[var(--ts-brand)]"
        >
          <ArrowLeft size={16} strokeWidth={1.9} aria-hidden="true" />
          Tüm branşlara dön
        </Link>

        <header className="mt-2">
          <span className="inline-flex rounded-md bg-[#EDF4FC] px-2 py-1 text-[10px] font-bold tracking-[0.08em] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
            {examName}
          </span>

          <h1 className="mt-2 text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
            {branch.name}
          </h1>

          <p className="mt-1.5 max-w-2xl text-[13px] leading-[1.5] text-[var(--ts-text-secondary)]">
            {branch.description}
          </p>
        </header>

        <section aria-labelledby="tests-title" className="mt-6">
          <div className="flex items-end justify-between gap-3 px-1">
            <div>
              <h2
                id="tests-title"
                className="text-[18px] font-extrabold tracking-[-0.025em] text-[var(--ts-text)]"
              >
                Testler
              </h2>

              <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
                Çalışma seviyene uygun testi seç.
              </p>
            </div>

          </div>

          {error ? (
            <div className="mt-3 rounded-[14px] border border-rose-200/80 bg-rose-50 px-3.5 py-3 text-[12px] font-medium leading-5 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="mt-3 flex min-h-[84px] items-center justify-center rounded-[16px] border border-slate-100/90 bg-white shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
              <div className="flex items-center gap-2.5 text-[12px] font-semibold text-[var(--ts-text-secondary)]">
                <Loader2 size={16} className="animate-spin text-[#2464D8]" />
                Branş testleri yükleniyor…
              </div>
            </div>
          ) : categories.length === 0 ? (
            <div className="mt-3 rounded-[16px] border border-slate-100/90 bg-white px-4 py-8 text-center shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8]">
                <BookOpen size={18} strokeWidth={1.8} aria-hidden="true" />
              </div>

              <h3 className="mt-3 text-[14px] font-bold text-[var(--ts-text)]">
                Henüz test yok
              </h3>

              <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
                Bu branş için yeni testler yayınlandığında burada görünecek.
              </p>
            </div>
          ) : (
            <div className="mt-2.5 space-y-2.5">
              {topLevelCategories.map((category) =>
                renderCategoryCard(category)
              )}
            </div>
          )}
        </section>
      </div>

    </>
  );
}
