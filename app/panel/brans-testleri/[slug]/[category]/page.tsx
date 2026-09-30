"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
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

type ExamType = "DKAB" | "DHBT" | "MBSTS";

type TestCategory = {
  id: string;
  name: string;
  slug: string;
  scope: "branch_test";
  exam_type: string | null;
  subject_id: string | null;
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

function normalizeExamType(
  value: string | null | undefined
): ExamType {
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

  return "DHBT";
}

function SubcategorySymbol({
  slug,
}: {
  slug: string;
}) {
  const common =
    "h-6 w-6";

  if (slug === "hinduizm") {
    return (
      <span
        className="flex h-7 w-7 items-center justify-center text-[25px] font-semibold leading-none"
        style={{
          fontFamily:
            '"Nirmala UI", "Noto Sans Devanagari", "Mangal", sans-serif',
        }}
        aria-hidden="true"
        title="Om"
      >
        {"\u0950"}
      </span>
    );
  }

  if (slug === "budizm") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="2.2" />
        <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />
      </svg>
    );
  }

  if (slug === "caynizm") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M7 12V8.5a1.4 1.4 0 0 1 2.8 0V11" />
        <path d="M9.8 11V6.8a1.4 1.4 0 0 1 2.8 0V11" />
        <path d="M12.6 11V7.5a1.4 1.4 0 0 1 2.8 0V12" />
        <path d="M15.4 12v-2a1.4 1.4 0 0 1 2.8 0v4.4c0 4-2.5 6.1-6.1 6.1-4.2 0-6.3-2.6-6.3-6.1V12" />
        <circle cx="12" cy="15" r="1.2" />
      </svg>
    );
  }

  if (slug === "sihizm") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v18M9.5 3.5 12 7l2.5-3.5M6 6l12 12M18 6 6 18" />
      </svg>
    );
  }

  if (slug === "taoizm") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5c4.7 0 4.7 8.5 0 8.5s-4.7 8.5 0 8.5" />
        <circle cx="12" cy="7.8" r=".8" fill="currentColor" stroke="none" />
        <circle cx="12" cy="16.2" r=".8" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  if (slug === "sintoizm") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 6h16M6 4.5h12M7.5 8h9M8.5 8v11M15.5 8v11M6 19h12" />
      </svg>
    );
  }

  if (slug === "konfucyanizm") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 19h14M7 16h10M8 16V9h8v7M6 9h12L12 4 6 9Z" />
        <path d="M10 11.5h4" />
      </svg>
    );
  }

  if (slug === "zerdustluk") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="5.1" r="1.35" />
        <path d="M12 6.5v1.6" />
        <path d="M10.5 8.4 8.8 7" />
        <path d="M13.5 8.4 15.2 7" />

        <circle cx="12" cy="11" r="2.55" />

        <path d="M9.5 9.8C7.7 8.8 5.5 8.2 2.7 8.5c1.3 1.1 2.7 1.9 4.3 2.3" />
        <path d="M9.5 10.8c-2.1-.1-4.1.3-6 1.2 1.7.7 3.5 1 5.4.8" />
        <path d="M9.8 11.8c-1.7.5-3.2 1.3-4.5 2.4 1.8.2 3.5-.1 5-.8" />

        <path d="M14.5 9.8c1.8-1 4-1.6 6.8-1.3-1.3 1.1-2.7 1.9-4.3 2.3" />
        <path d="M14.5 10.8c2.1-.1 4.1.3 6 1.2-1.7.7-3.5 1-5.4.8" />
        <path d="M14.2 11.8c1.7.5 3.2 1.3 4.5 2.4-1.8.2-3.5-.1-5-.8" />

        <path d="M10.5 13.1 9.3 17l2.7-1.7" />
        <path d="M13.5 13.1 14.7 17 12 15.3" />
        <path d="M12 13.6v4.2" />

        <path d="M8.8 12.2 7.3 15.2" />
        <path d="M15.2 12.2 16.7 15.2" />
      </svg>
    );
  }

  if (slug === "maniheizm") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="8" cy="12" r="4" />
        <path d="M8 5V3M8 21v-2M1 12h2M13 12h2M3 7l1.5 1.5M3 17l1.5-1.5" />
        <path d="M18.5 6.5a5.5 5.5 0 1 0 0 11 4.3 4.3 0 0 1 0-11Z" />
      </svg>
    );
  }

  if (slug === "sabiilik") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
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
  }

  if (slug === "bahailik") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m12 2.8 1.8 5.6 4.8-3.4-1.8 5.6h5.9l-4.8 3.4 4.8 3.4h-5.9l1.8 5.6-4.8-3.4L12 22l-1.8-2.4L5.4 23l1.8-5.6H1.3L6.1 14l-4.8-3.4h5.9L5.4 5l4.8 3.4L12 2.8Z" />
      </svg>
    );
  }

  if (slug === "satanizm") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="m12 5 2 5.2h5.5l-4.4 3.3 1.7 5.3-4.8-3.1-4.8 3.1 1.7-5.3-4.4-3.3H10L12 5Z" />
      </svg>
    );
  }

  if (
    slug === "hare-krishna" ||
    slug === "sahaja-yoga"
  ) {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20c-2.4-2.7-3.5-5.5 0-9 3.5 3.5 2.4 6.3 0 9Z" />
        <path d="M12 20c-4.1-.5-6.5-2.3-7-6.2 3.9-.1 6.2 1.7 7 6.2Z" />
        <path d="M12 20c4.1-.5 6.5-2.3 7-6.2-3.9-.1-6.2 1.7-7 6.2Z" />
        <path d="M5 20h14" />
      </svg>
    );
  }

  if (
    slug === "transandantal-meditasyon" ||
    slug === "new-age-yeni-cag-hareketi"
  ) {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M4 9c2-2 4-2 6 0s4 2 6 0 4-2 4-2" />
        <path d="M4 13c2-2 4-2 6 0s4 2 6 0 4-2 4-2" />
        <path d="M4 17c2-2 4-2 6 0s4 2 6 0 4-2 4-2" />
      </svg>
    );
  }

  if (slug === "teosofi") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3 20 17H4L12 3Z" />
        <path d="M12 21 4 7h16L12 21Z" />
        <circle cx="12" cy="12" r="7.5" />
      </svg>
    );
  }

  if (slug === "mormonluk") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 20h14M7 20V10h10v10M9 10V7h6v3M12 3v4M10.5 4.5h3" />
      </svg>
    );
  }

  if (slug === "yehova-sahitleri") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 6.5c3-1.2 5.7-.9 8 1.1v11c-2.3-2-5-2.3-8-1.1v-11Z" />
        <path d="M20 6.5c-3-1.2-5.7-.9-8 1.1v11c2.3-2 5-2.3 8-1.1v-11Z" />
        <path d="M12 3v2M17 3.8l-1 1.7M7 3.8l1 1.7" />
      </svg>
    );
  }

  if (
    slug === "moonculuk" ||
    slug === "scientology-sayentoloji" ||
    slug === "osho-rajneesh-hareketi" ||
    slug === "yeni-dini-hareketler-genel"
  ) {
    return (
      <svg
        viewBox="0 0 24 24"
        className={common}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="3" />
        <circle cx="12" cy="12" r="8" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" />
      </svg>
    );
  }

  return (
    <BookOpen
      size={22}
      strokeWidth={1.8}
      aria-hidden="true"
    />
  );
}

export default function BranchTestCategoryPage() {
  const params = useParams();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const userId = user?.id;

  const examType = useMemo(
    () => normalizeExamType(profile?.exam_type),
    [profile?.exam_type]
  );

  const accessRevision =
    useCatalogAccessRefresh(userId);

  const [parentCategory, setParentCategory] =
    useState<TestCategory | null>(null);

  const [childCategories, setChildCategories] =
    useState<TestCategory[]>([]);

  const [tests, setTests] =
    useState<ExamTest[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");





  const branchSlug = useMemo(() => {
    const value = params?.slug;

    return Array.isArray(value)
      ? value[0] || ""
      : typeof value === "string"
        ? value
        : "";
  }, [params]);

  const categorySlug = useMemo(() => {
    const value = params?.category;

    return Array.isArray(value)
      ? value[0] || ""
      : typeof value === "string"
        ? value
        : "";
  }, [params]);

  const loadCatalog = useCallback(async () => {
    if (!branchSlug || !categorySlug) {
      return;
    }

    setLoading(true);
    setError("");

    try {
      const subjectResult =
        await getActiveSubjectBySlug(branchSlug);

      if (subjectResult.error) {
        throw subjectResult.error;
      }

      if (!subjectResult.data) {
        throw new Error(
          "Bran\u015f bulunamad\u0131."
        );
      }

      const categoryResult =
        await getActiveCatalogCategories(
          "branch_test",
          subjectResult.data.id
        );

      if (categoryResult.error) {
        throw categoryResult.error;
      }

      const allCategories =
        (categoryResult.data ?? []) as TestCategory[];

      const parent = allCategories.find(
        (category) =>
          !category.parent_category_id &&
          category.slug === categorySlug
      );

      if (!parent) {
        throw new Error(
          "Kategori bulunamad\u0131."
        );
      }

      const children = allCategories
        .filter(
          (category) =>
            category.parent_category_id ===
            parent.id
        )
        .sort(
          (a, b) =>
            a.sort_order - b.sort_order ||
            a.name.localeCompare(
              b.name,
              "tr-TR"
            )
        );

      setParentCategory(parent);
      setChildCategories(children);

      const sharedResult =
        await getSharedBranchTestIds(
          userId,
          examType
        );

      if (sharedResult.error) {
        throw sharedResult.error;
      }

      const sharedIds = new Set(
        (sharedResult.data ?? []).map(
          (row: { exam_test_id: string }) =>
            String(row.exam_test_id)
        )
      );

      if (sharedIds.size === 0) {
        setTests([]);
        return;
      }

      const targetCategoryIds =
        (
          children.length > 0
            ? children
            : [parent]
        ).map(
          (category) => category.id
        );

      const {
        data: testData,
        error: testError,
      } = await supabase
        .from("exam_tests")
        .select(
          "id, test_no, title, is_active, is_free, credit_cost, test_type, exam_type, subject_id, category_id"
        )
        .eq("test_type", "branch")
        .eq("is_active", true)
        .eq(
          "subject_id",
          subjectResult.data.id
        )
        .in("category_id", targetCategoryIds)
        .order("test_no", {
          ascending: true,
        });

      if (testError) {
        throw testError;
      }

      const normalizedTests =
        (testData ?? [])
          .filter((test) =>
            sharedIds.has(test.id)
          )
          .map((test) => ({
            ...(test as ExamTest),
            is_unlocked: false,
          }));

      const testIds =
        normalizedTests.map(
          (test) => test.id
        );

      if (
        userId &&
        testIds.length > 0
      ) {
        const {
          data: unlockRows,
          error: unlockError,
        } = await supabase
          .from(
            "current_catalog_test_unlocks"
          )
          .select("exam_test_id")
          .eq("user_id", userId)
          .in("exam_test_id", testIds);

        if (unlockError) {
          throw unlockError;
        }

        const unlockedIds =
          new Set(
            (unlockRows ?? []).map(
              (row) =>
                String(row.exam_test_id)
            )
          );

        for (
          const test of normalizedTests
        ) {
          test.is_unlocked =
            unlockedIds.has(test.id);
        }
      }

      setTests(normalizedTests);
    } catch (err) {
      console.error(
        "Alt kategoriler yuklenemedi:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Alt kategoriler y\u00fcklenirken beklenmeyen bir hata olu\u015ftu."
      );

      setParentCategory(null);
      setChildCategories([]);
      setTests([]);
    } finally {
      setLoading(false);
    }
  }, [
    branchSlug,
    categorySlug,
    examType,
    userId,
  ]);

  useEffect(() => {
    if (
      authLoading ||
      !branchSlug ||
      !categorySlug
    ) {
      return;
    }

    const timeoutId =
      window.setTimeout(() => {
        void loadCatalog();
      }, 0);

    return () =>
      window.clearTimeout(timeoutId);
  }, [
    authLoading,
    branchSlug,
    categorySlug,
    accessRevision,
    loadCatalog,
  ]);

  const groupedTests = useMemo(() => {
    const map =
      new Map<string, ExamTest[]>();

    const categoriesForGrouping =
      childCategories.length > 0
        ? childCategories
        : parentCategory
          ? [parentCategory]
          : [];

    for (
      const category of categoriesForGrouping
    ) {
      map.set(category.id, []);
    }

    for (const test of tests) {
      if (
        !test.category_id ||
        !map.has(test.category_id)
      ) {
        continue;
      }

      map.get(test.category_id)?.push(
        test
      );
    }

    for (
      const items of map.values()
    ) {
      items.sort(
        (a, b) =>
          a.test_no - b.test_no
      );
    }

    return map;
  }, [childCategories, parentCategory, tests]);

  const leafGroups = useMemo(() => {
    if (
      childCategories.length > 0 ||
      !parentCategory
    ) {
      return [];
    }

    const categoryTests =
      groupedTests.get(
        parentCategory.id
      ) ?? [];

    const map =
      new Map<
        number,
        ExamTest[]
      >();

    for (
      const test of categoryTests
    ) {
      const index =
        Math.floor(
          (Number(test.test_no) - 1) /
            10
        );

      const current =
        map.get(index) ?? [];

      current.push(test);

      map.set(
        index,
        current
      );
    }

    if (map.size === 0) {
      return [
        {
          index: 0,
          start: 1,
          end: 10,
          tests: [] as ExamTest[],
        },
      ];
    }

    return Array.from(
      map.entries()
    )
      .sort(
        ([a], [b]) => a - b
      )
      .map(
        ([index, groupTests]) => ({
          index,
          start:
            index * 10 + 1,
          end:
            index * 10 + 10,
          tests:
            groupTests.sort(
              (a, b) =>
                a.test_no -
                b.test_no
            ),
        })
      );
  }, [
    childCategories.length,
    groupedTests,
    parentCategory,
  ]);

  return (
    <>
      <div className="mx-auto max-w-3xl pb-3">
        <Link
          href={`/panel/brans-testleri/${branchSlug}`}
          className="inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-[var(--ts-text-secondary)] transition-colors hover:text-[var(--ts-brand)]"
        >
          <ArrowLeft
            size={16}
            strokeWidth={1.9}
            aria-hidden="true"
          />
          {"Kategorilere d\u00f6n"}
        </Link>

        <header className="mt-2">
          <span className="inline-flex rounded-md bg-[#EDF4FC] px-2 py-1 text-[10px] font-bold tracking-[0.08em] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
            {examType === "DKAB"
              ? "DKAB \u00d6ABT"
              : examType}
          </span>

          <h1 className="mt-2 text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
            {parentCategory?.name ??
              "Kategori"}
          </h1>

          <p className="mt-1.5 max-w-2xl text-[13px] leading-[1.5] text-[var(--ts-text-secondary)]">
            {childCategories.length === 0
              ? "Test grubunu se\u00e7."
              : "\u00c7al\u0131\u015fmak istedi\u011fin alt ba\u015fl\u0131\u011f\u0131 se\u00e7."}
          </p>
        </header>

        <section
          aria-labelledby="subcategory-title"
          className="mt-6"
        >
          <h2
            id="subcategory-title"
            className="text-[18px] font-extrabold tracking-[-0.025em] text-[var(--ts-text)]"
          >
            {childCategories.length === 0
              ? "Test Gruplar\u0131"
              : "Alt Kategoriler"}
          </h2>

          {error ? (
            <div className="mt-3 rounded-[14px] border border-rose-200/80 bg-rose-50 px-3.5 py-3 text-[12px] font-medium leading-5 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="mt-3 flex min-h-[84px] items-center justify-center rounded-[16px] border border-slate-100/90 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
              <Loader2
                size={17}
                className="animate-spin text-[#2464D8]"
              />
            </div>
          ) : childCategories.length === 0 ? (
            <div className="mt-3 space-y-2.5">
              {leafGroups.map(
                (group) => (
                  <Link
                    key={group.index}
                    href={`/panel/brans-testleri/${encodeURIComponent(
                      branchSlug
                    )}/${encodeURIComponent(
                      categorySlug
                    )}/grup/${group.start}-${group.end}`}
                    className="group flex min-h-[76px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-4 py-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[13px] font-extrabold text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
                      {group.start}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="text-[15px] font-bold tracking-[-0.015em] text-[var(--ts-text)]">
                        {group.start}
                        {"\u2013"}
                        {group.end}
                      </h3>

                      <p className="mt-1 text-[11px] text-[var(--ts-text-secondary)]">
                        {group.tests.length}
                        {" test"}
                      </p>
                    </div>

                    <span className="shrink-0 text-[10px] font-bold tabular-nums text-[var(--ts-text-secondary)]">
                      {group.tests.length}/10
                    </span>

                    <ChevronRight
                      size={17}
                      strokeWidth={1.9}
                      aria-hidden="true"
                      className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
                    />
                  </Link>
                )
              )}
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {childCategories.map(
                (category) => {
                  const categoryTests =
                    groupedTests.get(
                      category.id
                    ) ?? [];

                  return (
                    <Link
                      key={category.id}
                      href={`/panel/brans-testleri/${encodeURIComponent(
                        branchSlug
                      )}/${encodeURIComponent(
                        categorySlug
                      )}/${encodeURIComponent(
                        category.slug
                      )}`}
                      className="group flex min-h-[82px] items-center gap-3 rounded-[18px] border border-slate-100/90 bg-white px-4 py-3.5 shadow-[0_3px_12px_-4px_rgba(15,23,42,0.07)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] border border-[#2464D8]/10 bg-[#EDF4FC] text-[#2464D8] dark:border-[#74A2F2]/10 dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
                        <SubcategorySymbol
                          slug={
                            category.slug
                          }
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="text-[14px] font-extrabold leading-[1.3] tracking-[-0.015em] text-[var(--ts-text)]">
                          {
                            category.name
                          }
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
              )}
            </div>
          )}
        </section>
      </div>

    </>
  );
}
