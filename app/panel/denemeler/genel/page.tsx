"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  CircleAlert,
  FileText,
  BookOpen,
  ClipboardList,
  BrainCircuit,
  GraduationCap,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

type ExamType =
  | "dkab"
  | "dhbt"
  | "mbsts";

type TestCategory = {
  id: string;
  name: string;
  slug: string;
  scope: "general_exam";
  exam_type: string | null;
  is_active: boolean;
  sort_order: number;
};

type GeneralExamTest = {
  id: string;
  test_no: number;
  title: string;
  category_id: string | null;
  exam_type: ExamType;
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
    .toLowerCase();

  if (normalized === "dkab") {
    return "dkab";
  }

  if (normalized === "dhbt") {
    return "dhbt";
  }

  if (normalized === "mbsts") {
    return "mbsts";
  }

  return null;
}

function formatExamDisplayName(
  examType: ExamType
) {
  if (examType === "dkab") {
    return "DKAB ÖABT";
  }

  return examType.toUpperCase();
}

function getGroupCount(
  tests: GeneralExamTest[]
) {
  const groups = new Set<number>();

  for (const test of tests) {
    const testNo = Math.max(
      1,
      Number(test.test_no) || 1
    );

    const groupIndex = Math.floor(
      (testNo - 1) / 10
    );

    groups.add(groupIndex);
  }

  return groups.size;
}

function GeneralExamsLoading() {
  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-6">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-200/60 dark:bg-white/[0.06]" />

        <div className="flex-1">
          <div className="h-6 w-40 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]" />

          <div className="mt-2 h-4 w-60 max-w-full rounded-md bg-slate-200/50 dark:bg-white/[0.04]" />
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
    <div className="mt-5 flex min-h-[92px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-4 py-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
        <FileText
          size={19}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0">
        <h2 className="text-[14px] font-bold text-[var(--ts-text)]">
          Henüz genel deneme yok
        </h2>

        <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
          Bu sınav için yayınlanan genel denemeler burada görünecek.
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
  const label = item.name.toLocaleLowerCase("tr-TR");
  const Icon = label.includes("kolay")
    ? BookOpen
    : label.includes("orta")
      ? ClipboardList
      : label.includes("zor")
        ? BrainCircuit
        : GraduationCap;
  const iconClass = label.includes("kolay")
    ? "bg-[#E2F6F1] text-[#16877E] dark:bg-[#173740] dark:text-[#66D8D1]"
    : label.includes("orta")
      ? "bg-[#E9F0FF] text-[#3673C5] dark:bg-[#1B3154] dark:text-[#88B5FF]"
      : label.includes("zor")
        ? "bg-[#E3F3FA] text-[#207AA5] dark:bg-[#20405B] dark:text-[#90D6F2]"
        : "bg-[#E4EFFA] text-[#2775A8] dark:bg-[#1B3955] dark:text-[#80C7F1]";

  const content = (
    <>
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${iconClass}`}>
        <Icon
          size={19}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)] dark:text-[#F3F7FD]">
          {item.name}
        </h2>

        <p className="mt-1 text-[12px] leading-[1.4] text-[var(--ts-text-secondary)] dark:text-[#B6C6D8]">
          {item.testCount > 0
            ? `${item.testCount} deneme · ${item.groupCount} grup`
            : "Henüz deneme eklenmedi"}
        </p>
      </div>

      {item.href ? (
        <ChevronRight
          size={17}
          strokeWidth={1.9}
          aria-hidden="true"
          className="shrink-0 text-[#547996] transition-transform group-hover:translate-x-0.5 dark:text-[#86A9C9]"
        />
      ) : (
        <span className="shrink-0 rounded-lg border border-[#B9CADA] bg-[#EDF4F9] px-2 py-1 text-[10px] font-semibold text-[#48637E] dark:border-[#355270] dark:bg-[#20354B] dark:text-[#B5D5F0]">
          Yakında
        </span>
      )}
    </>
  );

  if (!item.href) {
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

export default function GeneralExamsPage() {
  const router = useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [categories, setCategories] =
    useState<TestCategory[]>([]);

  const [tests, setTests] =
    useState<GeneralExamTest[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const activeExam =
    normalizeExamType(
      profile?.exam_type
    ) ?? "dhbt";

  const userId =
    user?.id ?? null;

  const loadData =
    useCallback(async () => {
      if (!userId) {
        return;
      }

      setLoading(true);
      setError("");

      try {
        const [
          testsResult,
          categoriesResult,
        ] = await Promise.all([
          supabase
            .from("exam_tests")
            .select(
              "id, test_no, title, category_id, exam_type, test_type, is_active"
            )
            .eq(
              "is_active",
              true
            )
            .eq(
              "test_type",
              "blueprint"
            )
            .eq(
              "exam_type",
              activeExam
            )
            .order(
              "test_no",
              {
                ascending: true,
              }
            ),

          supabase
            .from(
              "test_categories"
            )
            .select(
              "id, name, slug, scope, exam_type, is_active, sort_order"
            )
            .eq(
              "scope",
              "general_exam"
            )
            .eq(
              "is_active",
              true
            )
            .order(
              "sort_order",
              {
                ascending: true,
              }
            )
            .order(
              "name",
              {
                ascending: true,
              }
            ),
        ]);

        if (
          testsResult.error
        ) {
          throw testsResult.error;
        }

        if (
          categoriesResult.error
        ) {
          throw categoriesResult.error;
        }

        const normalizedTests: GeneralExamTest[] =
          [];

        for (
          const item of
            testsResult.data ?? []
        ) {
          const examType =
            normalizeExamType(
              item.exam_type
            );

          if (
            !examType ||
            examType !== activeExam
          ) {
            continue;
          }

          normalizedTests.push({
            id: String(
              item.id
            ),
            test_no:
              Number(
                item.test_no ??
                  0
              ),
            title:
              item.title ??
              "Genel Deneme",
            category_id:
              item.category_id ??
              null,
            exam_type:
              examType,
          });
        }

        const normalizedCategories: TestCategory[] =
          [];

        for (
          const item of
            categoriesResult.data ?? []
        ) {
          const scope =
            String(
              item.scope ?? ""
            ).trim();

          if (
            scope !==
            "general_exam"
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
            id: String(
              item.id
            ),
            name:
              item.name ??
              "Kategori",
            slug:
              item.slug ??
              "",
            scope:
              "general_exam",
            exam_type:
              item.exam_type ??
              null,
            is_active:
              Boolean(
                item.is_active
              ),
            sort_order:
              Number(
                item.sort_order ??
                  0
              ),
          });
        }

        setTests(
          normalizedTests
        );

        setCategories(
          normalizedCategories
        );
      } catch (err) {
        console.error(
          "Genel denemeler yüklenemedi:",
          err
        );

        setTests([]);
        setCategories([]);

        setError(
          err instanceof Error
            ? err.message
            : "Genel denemeler yüklenirken bir hata oluştu."
        );
      } finally {
        setLoading(false);
      }
    }, [
      activeExam,
      userId,
    ]);

  useEffect(() => {
    if (authLoading) {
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
              ? `/panel/denemeler/genel/${encodeURIComponent(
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

      const legacyTests =
        tests
          .filter(
            (test) =>
              !test.category_id
          )
          .sort(
            (a, b) =>
              a.test_no -
              b.test_no
          );

      if (
        legacyTests.length > 0
      ) {
        result.push({
          key:
            "__legacy__",
          name:
            "Diğer",
          href:
            "/panel/denemeler/genel/legacy",
          testCount:
            legacyTests.length,
          groupCount:
            getGroupCount(
              legacyTests
            ),
          sortOrder:
            9999,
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
      categories,
      tests,
    ]);

  const totalTestCount =
    tests.length;

  const handleBack = () => {
    router.push(
      "/panel/kesfet"
    );
  };

  if (
    authLoading ||
    loading
  ) {
    return (
      <GeneralExamsLoading />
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
            aria-label="Keşfet'e dön"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </button>

          <div className="min-w-0 flex-1 pt-0.5 md:hidden">
            <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              Genel Denemeler
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {formatExamDisplayName(
                activeExam
              )}{" "}
              · Çalışmak istediğin deneme türünü seç.
            </p>
          </div>

          <div className="hidden min-w-0 flex-1 items-center pt-0.5 md:flex">
            <p className="text-[13px] font-medium leading-5 text-[var(--ts-text-secondary)]">
              {formatExamDisplayName(
                activeExam
              )}{" "}
              · Çalışmak istediğin deneme türünü seç.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 px-1">
          <h2 className="text-[14px] font-bold tracking-[-0.01em] text-[#40566F] dark:text-slate-300">
            Deneme türü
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
          aria-label="Genel deneme türleri"
          className="mt-2.5"
        >
          <div className="space-y-2.5 sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0">
            {categoryCards.map(
              (item) => (
                <CategoryCard
                  key={item.key}
                  item={item}
                />
              )
            )}
          </div>
        </section>
      )}
    </div>
  );
}
