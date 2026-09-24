"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Coins,
  Loader2,
  X,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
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

export default function BranchTestsPage() {
  const params = useParams();
  const router = useRouter();
  const { user, session, profile, loading: authLoading } = useAuth();

  const examType = useMemo<ExamType>(
    () => normalizeSelectedExam(profile?.exam_type) ?? "DHBT",
    [profile?.exam_type]
  );

  const [categories, setCategories] = useState<TestCategory[]>([]);
  const [tests, setTests] = useState<ExamTest[]>([]);
  const [loading, setLoading] = useState(true);
  const userId = user?.id;
  const accessRevision = useCatalogAccessRefresh(userId);
  const [startingTestId, setStartingTestId] = useState<string | null>(null);
  const [pendingPaidTest, setPendingPaidTest] = useState<ExamTest | null>(null);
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
      const { data: subjectData, error: subjectError } = await supabase
        .from("subjects")
        .select("id, name, slug")
        .eq("slug", branch.slug)
        .eq("is_active", true)
        .maybeSingle();

      if (subjectError) {
        throw subjectError;
      }

      if (!subjectData) {
        throw new Error("Bu branş sistemde bulunamadı.");
      }

      const resolvedSubject = subjectData as SubjectRow;
      const [categoryResult, sharedTestsResult] = await Promise.all([
        supabase
          .from("test_categories")
          .select(
            "id, name, slug, scope, exam_type, is_active, sort_order, selection_mode, difficulty, required_tags, easy_percentage, medium_percentage, hard_percentage"
          )
          .eq("scope", "branch_test")
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .order("name", { ascending: true }),
        supabase.rpc("shared_branch_test_ids", { p_exam_type: examType }),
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

  useEffect(() => {
    if (!pendingPaidTest) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !startingTestId) {
        setPendingPaidTest(null);
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [pendingPaidTest, startingTestId]);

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

  const publishedCategories = useMemo(
    () =>
      categories.filter(
        (category) => (groupedTests.get(category.id)?.length ?? 0) > 0
      ),
    [categories, groupedTests]
  );

  const startBranchTest = async (test: ExamTest) => {
    setError("");

    if (authLoading) {
      setError("Oturum bilgisi yükleniyor. Lütfen tekrar deneyin.");
      return;
    }

    if (!session?.access_token) {
      setError("Test başlatmak için giriş yapmanız gerekiyor.");
      return;
    }

    setStartingTestId(test.id);

    try {
      const response = await fetch("/api/exam-tests/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          exam_test_id: test.id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error || "Test başlatılırken bir hata oluştu."
        );
      }

      if (!result?.session_id) {
        throw new Error("Test oturumu oluşturulamadı.");
      }

      router.push(`/panel/denemeler/${result.session_id}`);
    } catch (err) {
      console.error("Branş testi başlatılamadı:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Test başlatılırken beklenmeyen bir hata oluştu."
      );
    } finally {
      setStartingTestId(null);
    }
  };

  const requestStart = (test: ExamTest) => {
    if (startingTestId || authLoading) {
      return;
    }

    if (!test.is_free && !test.is_unlocked && test.credit_cost > 0) {
      setPendingPaidTest(test);
      return;
    }

    void startBranchTest(test);
  };

  const confirmPaidStart = () => {
    if (!pendingPaidTest || startingTestId) {
      return;
    }

    const test = pendingPaidTest;
    setPendingPaidTest(null);
    void startBranchTest(test);
  };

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
          ) : publishedCategories.length === 0 ? (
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
            <div className="mt-5 space-y-5">
              {publishedCategories.map((category) => {
                const categoryTests = groupedTests.get(category.id) ?? [];
                const distribution = mixedDistributionLabel(category);

                return (
                  <section key={category.id} aria-labelledby={`category-${category.id}`}>
                    <div className="flex items-start justify-between gap-3 px-1">
                      <div className="min-w-0">
                        <h3
                          id={`category-${category.id}`}
                          className="truncate text-[14px] font-bold tracking-[-0.01em] text-[#40566F] dark:text-slate-300"
                        >
                          {category.name}
                        </h3>

                        {distribution ? (
                          <p className="mt-1 truncate text-[11px] leading-4 text-[var(--ts-text-secondary)]">
                            {distribution}
                          </p>
                        ) : null}
                      </div>

                      <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[var(--ts-text-secondary)]">
                        {categoryTests.length} test
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-2.5">
                      {categoryTests.map((test) => {
                        const starting = startingTestId === test.id;
                        const lockedPaid =
                          !test.is_free &&
                          !test.is_unlocked &&
                          test.credit_cost > 0;

                        const statusLabel = test.is_free
                          ? "Ücretsiz"
                          : test.is_unlocked
                            ? "Açıldı"
                            : `${test.credit_cost} kredi`;

                        const actionLabel = test.is_unlocked
                          ? "Tekrar çöz"
                          : lockedPaid
                            ? "Aç"
                            : "Başla";

                        const statusClass = test.is_free
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                          : test.is_unlocked
                            ? "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300"
                            : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300";

                        return (
                          <button
                            key={test.id}
                            type="button"
                            onClick={() => requestStart(test)}
                            disabled={startingTestId !== null || authLoading}
                            aria-label={`${test.title || `Test ${test.test_no}`}. ${statusLabel}. ${actionLabel}.`}
                            className="group flex min-h-[78px] w-full items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-2.5 text-left shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
                          >
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[11px] font-extrabold tabular-nums text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
                              {String(test.test_no).padStart(2, "0")}
                            </div>

                            <div className="min-w-0 flex-1">
                              <h4 className="truncate text-[14px] font-bold leading-tight tracking-[-0.012em] text-[var(--ts-text)]">
                                {test.title || `Test ${test.test_no}`}
                              </h4>

                              <p className="mt-1 truncate text-[11px] leading-[1.35] text-[var(--ts-text-secondary)]">
                                Test {test.test_no} · {category.name}
                              </p>
                            </div>

                            <div className="shrink-0 text-right">
                              <span
                                className={[
                                  "inline-flex rounded-md px-2 py-1 text-[10px] font-bold leading-none",
                                  statusClass,
                                ].join(" ")}
                              >
                                {statusLabel}
                              </span>

                            </div>

                            {starting ? (
                              <Loader2
                                size={16}
                                className="shrink-0 animate-spin text-[#2464D8]"
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronRight
                                size={17}
                                strokeWidth={1.9}
                                className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {pendingPaidTest ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/35 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center sm:py-6">
          <button
            type="button"
            aria-label="Kapat"
            className="absolute inset-0"
            onClick={() => {
              if (!startingTestId) {
                setPendingPaidTest(null);
              }
            }}
          />

          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="paid-test-title"
            className="relative w-full max-w-md rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-[0_24px_70px_-30px_rgba(15,23,42,0.45)] dark:border-white/[0.08] dark:bg-[#111923]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                <Coins size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>

              <button
                type="button"
                onClick={() => setPendingPaidTest(null)}
                disabled={startingTestId !== null}
                aria-label="Kapat"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--ts-text-secondary)] transition-colors hover:bg-[var(--ts-surface-soft)] disabled:opacity-50"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <h2
              id="paid-test-title"
              className="mt-4 text-[18px] font-extrabold tracking-[-0.025em] text-[var(--ts-text)]"
            >
              {pendingPaidTest.credit_cost} kredi ile testi aç?
            </h2>

            <p className="mt-2 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              Bu test henüz hesabında açık değil. Onayladığında sunucu kredi bakiyeni kontrol eder ve erişimi güvenli şekilde açar.
            </p>

            <div className="mt-4 rounded-xl bg-[#F7F9FC] px-3 py-2.5 text-[12px] font-semibold text-[var(--ts-text-secondary)] dark:bg-white/[0.04]">
              Test: <span className="font-bold text-[var(--ts-text)]">{pendingPaidTest.title || `Test ${pendingPaidTest.test_no}`}</span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingPaidTest(null)}
                disabled={startingTestId !== null}
                className="h-11 rounded-xl border border-slate-200 bg-white text-[13px] font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-200"
              >
                Vazgeç
              </button>

              <button
                type="button"
                onClick={confirmPaidStart}
                disabled={startingTestId !== null}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0B5A86] px-3 text-[13px] font-bold text-white transition-colors hover:bg-[#084C72] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {startingTestId ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : null}
                {pendingPaidTest.credit_cost} kredi ile aç
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
