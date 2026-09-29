"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import {
  useParams,
  useRouter,
} from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  BrainCircuit,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  FileText,
  GraduationCap,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { getSharedBranchTestIds } from "@/lib/catalogUserCache";
import {
  getActiveCatalogCategories,
  getActiveSubjectBySlug,
} from "@/lib/catalogStaticCache";
import {
  examBranches,
} from "@/lib/exams";

type ExamType =
  | "DKAB"
  | "DHBT"
  | "MBSTS";

type SubjectRow = {
  id: string;
  name: string;
  slug: string;
};

type BranchExamCategory = {
  id: string;
  name: string;
  slug: string;
  exam_type: string | null;
  sort_order: number;
};

type BranchExamTest = {
  id: string;
  test_no: number;
  category_id: string;
  subject_id: string;
};

type CategoryCardData = {
  key: string;
  name: string;
  href: string | null;
  testCount: number;
  groupCount: number;
  sortOrder: number;
};

function normalizeExamType(
  value: string | null | undefined
): ExamType | null {
  const normalized = String(
    value ?? ""
  )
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

function examDisplayName(
  examType: ExamType
) {
  return examType === "DKAB"
    ? "DKAB ÖABT"
    : examType;
}

function safeDecode(
  value: string
) {
  try {
    return decodeURIComponent(
      value
    );
  } catch {
    return value;
  }
}

function getGroupCount(
  tests: BranchExamTest[]
) {
  const groups =
    new Set<number>();

  for (const test of tests) {
    const testNo =
      Math.max(
        1,
        Number(
          test.test_no
        ) || 1
      );

    groups.add(
      Math.floor(
        (testNo - 1) /
          10
      )
    );
  }

  return groups.size;
}

function LoadingSkeleton() {
  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-6">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-200/60 dark:bg-[var(--ts-surface-soft)]" />

        <div className="flex-1">
          <div className="h-6 w-44 rounded-lg bg-slate-200/70 dark:bg-[var(--ts-surface-soft)]" />

          <div className="mt-2 h-4 w-56 max-w-full rounded-md bg-slate-200/50 dark:bg-[var(--ts-surface)]" />
        </div>
      </div>

      <div className="mt-6 space-y-2.5 sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0">
        {[0, 1, 2, 3].map(
          (item) => (
            <div
              key={item}
              className="h-[76px] rounded-[16px] border border-slate-100/90 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
            />
          )
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="mt-5 flex min-h-[96px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-4 py-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
        <FileText
          size={19}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0">
        <h2 className="text-[14px] font-bold text-[var(--ts-text)]">
          Henüz deneme türü yok
        </h2>

        <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
          Bu branş için yayınlanan deneme türleri burada görünecek.
        </p>
      </div>
    </div>
  );
}

function CategoryCard({
  item,
}: {
  item: CategoryCardData;
}) {
  const hasTests =
    item.testCount > 0;
  const categoryName = item.name.toLocaleLowerCase("tr-TR");
  const style = categoryName.includes("kolay")
    ? { Icon: BookOpen, colors: "bg-[#E2F6F1] text-[#16877E] dark:bg-[#173740] dark:text-[#66D8D1]" }
    : categoryName.includes("orta")
      ? { Icon: ClipboardList, colors: "bg-[#E9F0FF] text-[#3673C5] dark:bg-[#1B3154] dark:text-[#88B5FF]" }
      : categoryName.includes("zor")
        ? { Icon: BrainCircuit, colors: "bg-[#E3F3FA] text-[#207AA5] dark:bg-[#20405B] dark:text-[#90D6F2]" }
        : { Icon: GraduationCap, colors: "bg-[#E4EFFA] text-[#2775A8] dark:bg-[#1B3955] dark:text-[#80C7F1]" };
  const { Icon, colors } = style;

  const content = (
    <>
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${colors}`}>
        <Icon
          size={19}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-slate-900 dark:text-[#F3F7FD]">
          {item.name}
        </h2>

        <p className="mt-1 text-[12px] leading-[1.4] text-slate-600 dark:text-[#B6C6D8]">
          {hasTests
            ? `${item.testCount} deneme · ${item.groupCount} grup`
            : "Henüz deneme eklenmedi"}
        </p>
      </div>

      {hasTests ? (
        <ChevronRight
          size={17}
          strokeWidth={1.9}
          aria-hidden="true"
          className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-[#86A9C9]"
        />
      ) : (
        <span className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:border-[#355270] dark:bg-[#20354B] dark:text-[#B5D5F0]">
          Yakında
        </span>
      )}
    </>
  );

  if (
    !hasTests ||
    !item.href
  ) {
    return (
      <div
        aria-disabled="true"
        className="flex min-h-[76px] items-center gap-3 rounded-[16px] border border-slate-200 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-[#2D3D51] dark:bg-[#152131]"
      >
        {content}
      </div>
    );
  }

  return (
    <Link
      href={item.href}
      className="group flex min-h-[76px] items-center gap-3 rounded-[16px] border border-slate-200 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-[#2D3D51] dark:bg-[#152131] dark:hover:bg-[#1B2B40]"
    >
      {content}
    </Link>
  );
}

export default function BranchExamCategoryPage() {
  const params =
    useParams();

  const router =
    useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [subject, setSubject] =
    useState<SubjectRow | null>(
      null
    );

  const [categories, setCategories] =
    useState<
      BranchExamCategory[]
    >([]);

  const [tests, setTests] =
    useState<
      BranchExamTest[]
    >([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const activeExam =
    normalizeExamType(
      profile?.exam_type
    ) ?? "DHBT";

  const userId =
    user?.id ?? null;

  const branchSlug =
    useMemo(() => {
      const value =
        params?.branch;

      if (
        Array.isArray(value)
      ) {
        return safeDecode(
          value[0] ?? ""
        );
      }

      return safeDecode(
        typeof value ===
          "string"
          ? value
          : ""
      );
    }, [
      params,
    ]);

  const branch =
    useMemo(() => {
      return (
        examBranches(
          activeExam
        ).find(
          (item) =>
            item.slug ===
            branchSlug
        ) ?? null
      );
    }, [
      activeExam,
      branchSlug,
    ]);

  const loadData =
    useCallback(async () => {
      if (
        !userId ||
        !branchSlug
      ) {
        return;
      }

      if (!branch) {
        setSubject(
          null
        );

        setCategories(
          []
        );

        setTests(
          []
        );

        setError(
          "Bu sınav için geçerli bir branş bulunamadı."
        );

        setLoading(
          false
        );

        return;
      }

      setLoading(true);
      setError("");

      try {

        const sharedBranchPromise =
          Promise.resolve(
            getSharedBranchTestIds(userId, activeExam)
          );

        const {
          data: subjectData,
          error: subjectError,
        } = await getActiveSubjectBySlug(
          branch.slug
        );

        if (
          subjectError
        ) {
          throw subjectError;
        }

        if (
          !subjectData
        ) {
          throw new Error(
            "Bu branş sistemde bulunamadı."
          );
        }

        const resolvedSubject: SubjectRow =
          {
            id: String(
              subjectData.id
            ),

            name:
              subjectData.name ??
              branch.name,

            slug:
              subjectData.slug ??
              branch.slug,
          };

        const [
          categoriesResult,
          testsResult,
        ] = await Promise.all([
          getActiveCatalogCategories(
            "branch_exam"
          ),

          supabase
            .from(
              "exam_tests"
            )
            .select(
              "id, test_no, category_id, subject_id, exam_type, test_type, is_active"
            )
            .eq(
              "is_active",
              true
            )
            .eq(
              "test_type",
              "branch"
            )
            .eq(
              "subject_id",
              resolvedSubject.id
            )
            .order(
              "test_no",
              {
                ascending:
                  true,
              }
            ),
        ]);

        if (
          categoriesResult.error
        ) {
          throw categoriesResult.error;
        }

        if (
          testsResult.error
        ) {
          throw testsResult.error;
        }

        const normalizedCategories: BranchExamCategory[] =
          [];

        for (
          const item of
            categoriesResult.data ??
            []
        ) {
          const scope =
            String(
              item.scope ?? ""
            ).trim();

          if (
            scope !==
            "branch_exam"
          ) {
            continue;
          }

          const categoryExam =
            normalizeExamType(
              item.exam_type
            );

          if (
            item.exam_type &&
            categoryExam !==
              activeExam
          ) {
            continue;
          }

          normalizedCategories.push({
            id:
              String(
                item.id
              ),

            name:
              item.name ??
              "Kategori",

            slug:
              item.slug ??
              "",

            exam_type:
              item.exam_type ??
              null,

            sort_order:
              Number(
                item.sort_order ??
                  0
              ),
          });
        }

        /*
         * exam_tests.test_type = "branch" değeri hem Branş Denemeleri
         * hem de Branş Testleri için kullanılabildiğinden, bu ekranda
         * yalnız branch_exam scope'una ait kategori ID'leri kabul edilir.
         */
        const branchExamCategoryIds =
          new Set(
            normalizedCategories.map(
              (category) =>
                category.id
            )
          );

        const sharedBranchResult =
          await sharedBranchPromise;

        if (
          sharedBranchResult.error
        ) {
          throw sharedBranchResult.error;
        }

        const sharedBranchTestIds =
          new Set<string>(
            (
              sharedBranchResult.data ??
              []
            ).map(
              (
                row: {
                  exam_test_id:
                    string;
                }
              ) =>
                String(
                  row.exam_test_id
                )
            )
          );

        const normalizedTests: BranchExamTest[] =
          [];

        for (
          const item of
            testsResult.data ??
            []
        ) {
          if (
            !sharedBranchTestIds.has(
              String(item.id)
            )
          ) {
            continue;
          }

          if (
            !item.category_id ||
            !item.subject_id
          ) {
            continue;
          }

          const categoryId =
            String(
              item.category_id
            );

          if (
            !branchExamCategoryIds.has(
              categoryId
            )
          ) {
            continue;
          }

          const testNo =
            Number(
              item.test_no ??
                0
            );

          if (
            !Number.isFinite(
              testNo
            ) ||
            testNo <= 0
          ) {
            continue;
          }

          normalizedTests.push({
            id:
              String(
                item.id
              ),

            test_no:
              testNo,

            category_id:
              categoryId,

            subject_id:
              String(
                item.subject_id
              ),
          });
        }

        setSubject(
          resolvedSubject
        );

        setCategories(
          normalizedCategories
        );

        setTests(
          normalizedTests
        );
      } catch (err) {
        console.error(
          "Branş deneme türleri yüklenemedi:",
          err
        );

        setSubject(
          null
        );

        setCategories(
          []
        );

        setTests(
          []
        );

        setError(
          err instanceof Error
            ? err.message
            : "Branş denemeleri yüklenirken bir hata oluştu."
        );
      } finally {
        setLoading(
          false
        );
      }
    }, [
      activeExam,
      branch,
      branchSlug,
      userId,
    ]);

  useEffect(() => {
    if (
      authLoading
    ) {
      return;
    }

    if (!userId) {
      router.push(
        "/sign-in"
      );

      return;
    }

    void loadData();
  }, [
    authLoading,
    loadData,
    router,
    userId,
  ]);

  const categoryCards =
    useMemo(() => {
      const result: CategoryCardData[] =
        [];

      for (
        const category of
          categories
      ) {
        const categoryTests =
          tests
            .filter(
              (test) =>
                test.category_id ===
                category.id
            )
            .sort(
              (a, b) =>
                a.test_no -
                b.test_no
            );

        const routeKey =
          category.slug.trim() ||
          category.id;

        result.push({
          key:
            category.id,

          name:
            category.name,

          href:
            categoryTests.length >
            0
              ? `/panel/denemeler/brans/${encodeURIComponent(
                  branchSlug
                )}/${encodeURIComponent(
                  routeKey
                )}`
              : null,

          testCount:
            categoryTests.length,

          groupCount:
            getGroupCount(
              categoryTests
            ),

          sortOrder:
            category.sort_order,
        });
      }

      return result.sort(
        (a, b) =>
          a.sortOrder -
            b.sortOrder ||
          a.name.localeCompare(
            b.name,
            "tr"
          )
      );
    }, [
      branchSlug,
      categories,
      tests,
    ]);

  const totalTestCount =
    tests.length;

  const handleBack =
    () => {
      router.push(
        "/panel/denemeler/brans"
      );
    };

  if (
    authLoading ||
    loading
  ) {
    return (
      <LoadingSkeleton />
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-6">
      <header>
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={
              handleBack
            }
            aria-label="Branş Denemelerine dön"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </button>

          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[11px] font-semibold text-[var(--ts-text-secondary)]">
              Branş Denemeleri
            </p>

            <h1 className="mt-1 text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              {branch?.name ??
                subject?.name ??
                "Branş"}
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {examDisplayName(
                activeExam
              )}{" "}
              · Deneme türünü seç.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 px-1">
          <h2 className="text-[14px] font-bold tracking-[-0.01em] text-[#40566F] dark:text-slate-300">
            Deneme türleri
          </h2>

          <span className="text-[11px] font-medium text-[var(--ts-text-secondary)]">
            {totalTestCount} deneme
          </span>
        </div>

        {error ? (
          <div
            role="status"
            className="mt-3 flex items-start gap-2.5 rounded-[14px] border border-slate-200/80 bg-white px-3.5 py-3 text-[12px] leading-5 text-[var(--ts-text-secondary)] dark:border-white/[0.08] dark:bg-[var(--ts-surface)]"
          >
            <CircleAlert
              size={17}
              strokeWidth={1.8}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-rose-500"
            />

            <span>
              {error}
            </span>
          </div>
        ) : null}
      </header>

      {categoryCards.length ===
      0 ? (
        <EmptyState />
      ) : (
        <section
          aria-label={`${branch?.name ?? "Branş"} deneme türleri`}
          className="mt-2.5"
        >
          <div className="space-y-2.5 sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0">
            {categoryCards.map(
              (item) => (
                <CategoryCard
                  key={
                    item.key
                  }
                  item={
                    item
                  }
                />
              )
            )}
          </div>
        </section>
      )}
    </div>
  );
}
