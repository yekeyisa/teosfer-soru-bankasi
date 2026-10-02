"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Loader2,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";
import { useCatalogSnapshot } from "@/lib/useCatalogSnapshot";

type ExamType =
  | "DKAB"
  | "DHBT"
  | "MBSTS";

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
};

type ExamTest = {
  id: string;
  test_no: number;
  title: string;
  category_id: string | null;
};

type TestGroup = {
  index: number;
  start: number;
  end: number;
  tests: ExamTest[];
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

function readParam(
  value: string | string[] | undefined
) {
  const raw = Array.isArray(value)
    ? value[0] ?? ""
    : typeof value === "string"
      ? value
      : "";

  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function GroupCard({
  branchSlug,
  categorySlug,
  subcategorySlug,
  group,
}: {
  branchSlug: string;
  categorySlug: string;
  subcategorySlug: string;
  group: TestGroup;
}) {
  const groupRoute =
    `${group.start}-${group.end}`;

  return (
    <Link
      href={`/panel/brans-testleri/${encodeURIComponent(
        branchSlug
      )}/${encodeURIComponent(
        categorySlug
      )}/${encodeURIComponent(
        subcategorySlug
      )}/${groupRoute}`}
      className="group block rounded-[16px] border border-slate-100/90 bg-white px-4 py-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[13px] font-extrabold text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
          {group.start}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[var(--ts-text)]">
              {group.start}
              {"\u2013"}
              {group.end}
            </h2>

            <ChevronRight
              size={17}
              strokeWidth={1.9}
              aria-hidden="true"
              className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
            />
          </div>

          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="text-[12px] text-[var(--ts-text-secondary)]">
              {group.tests.length} test
            </p>

            <p className="text-[11px] font-semibold text-[var(--ts-text-secondary)]">
              {group.tests.length}/10 haz{"\u0131"}r
            </p>
          </div>

          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.07]"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-[#2464D8] transition-[width]"
              style={{
                width: `${Math.min(
                  100,
                  group.tests.length * 10
                )}%`,
              }}
            />
          </div>
        </div>
      </div>
    </Link>
  );
}

export default function BranchTestSubcategoryPage() {
  const params = useParams();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const userId = user?.id;

  const examType = useMemo(
    () =>
      normalizeExamType(
        profile?.exam_type
      ),
    [profile?.exam_type]
  );

  const branchSlug = useMemo(
    () => readParam(params?.slug),
    [params]
  );

  const categorySlug = useMemo(
    () => readParam(params?.category),
    [params]
  );

  const subcategorySlug = useMemo(
    () => readParam(params?.subcategory),
    [params]
  );

  const accessRevision =
    useCatalogAccessRefresh(userId);

  const catalogQuery = useCatalogSnapshot({
    userId,
    scope: "branch_test",
    examType,
    subjectSlug: branchSlug || null,
    accessRevision,
    enabled:
      !authLoading &&
      Boolean(branchSlug) &&
      Boolean(categorySlug) &&
      Boolean(subcategorySlug),
  });

  const allCategories = useMemo(
    () =>
      (catalogQuery.data?.categories ??
        []) as TestCategory[],
    [catalogQuery.data?.categories]
  );

  const parentCategory = useMemo(
    () =>
      allCategories.find(
        (item) =>
          !item.parent_category_id &&
          item.slug === categorySlug
      ) ?? null,
    [allCategories, categorySlug]
  );

  const subcategory = useMemo(
    () =>
      parentCategory
        ? allCategories.find(
            (item) =>
              item.parent_category_id ===
                parentCategory.id &&
              item.slug ===
                subcategorySlug
          ) ?? null
        : null,
    [
      allCategories,
      parentCategory,
      subcategorySlug,
    ]
  );

  const tests = useMemo<ExamTest[]>(
    () =>
      subcategory
        ? (
            catalogQuery.data?.tests ??
            []
          )
            .filter(
              (test) =>
                test.category_id ===
                subcategory.id
            )
            .map((test) => ({
              id: String(test.id),
              test_no:
                Number(test.test_no),
              title:
                test.title ??
                `Test ${test.test_no}`,
              category_id:
                test.category_id
                  ? String(
                      test.category_id
                    )
                  : null,
            }))
            .filter(
              (test) =>
                Number.isFinite(
                  test.test_no
                ) &&
                test.test_no > 0
            )
            .sort(
              (a, b) =>
                a.test_no -
                b.test_no
            )
        : [],
    [
      catalogQuery.data?.tests,
      subcategory,
    ]
  );

  const loading =
    !authLoading &&
    Boolean(userId) &&
    Boolean(branchSlug) &&
    Boolean(categorySlug) &&
    Boolean(subcategorySlug) &&
    catalogQuery.isPending;

  const error =
    catalogQuery.error instanceof Error
      ? catalogQuery.error.message
      : catalogQuery.error
        ? "Test grupları yüklenirken beklenmeyen bir hata oluştu."
        : catalogQuery.data &&
            !parentCategory
          ? "Ana kategori bulunamad?."
          : catalogQuery.data &&
              parentCategory &&
              !subcategory
            ? "Alt kategori bulunamad?."
            : "";

  const groups =
    useMemo(() => {
      const map =
        new Map<
          number,
          ExamTest[]
        >();

      const sortedTests =
        [...tests].sort(
          (a, b) =>
            a.test_no -
            b.test_no
        );

      for (
        const test of
          sortedTests
      ) {
        const index =
          Math.floor(
            (test.test_no - 1) /
              10
          );

        const existing =
          map.get(index) ?? [];

        existing.push(test);

        map.set(
          index,
          existing
        );
      }

      if (map.size === 0) {
        return [
          {
            index: 0,
            start: 1,
            end: 10,
            tests: [],
          },
        ] satisfies TestGroup[];
      }

      return Array.from(
        map.entries()
      )
        .sort(
          ([a], [b]) =>
            a - b
        )
        .map(
          ([
            index,
            groupTests,
          ]) => ({
            index,
            start:
              index * 10 + 1,
            end:
              index * 10 + 10,
            tests:
              groupTests,
          })
        );
    }, [tests]);

  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-6">
      <Link
        href={`/panel/brans-testleri/${encodeURIComponent(
          branchSlug
        )}/${encodeURIComponent(
          categorySlug
        )}`}
        className="inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-[var(--ts-text-secondary)] transition-colors hover:text-[var(--ts-brand)]"
      >
        <ArrowLeft
          size={16}
          strokeWidth={1.9}
          aria-hidden="true"
        />

        {"Alt kategorilere d\u00f6n"}
      </Link>

      <header className="mt-2">
        <span className="inline-flex rounded-md bg-[#EDF4FC] px-2 py-1 text-[10px] font-bold tracking-[0.08em] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
          {examType === "DKAB"
            ? "DKAB \u00d6ABT"
            : examType}
        </span>

        <h1 className="mt-2 text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
          {subcategory?.name ??
            "Kategori"}
        </h1>

        <p className="mt-1.5 text-[13px] leading-[1.5] text-[var(--ts-text-secondary)]">
          {parentCategory?.name
            ? `${parentCategory.name} \u00b7 Test grubunu se\u00e7.`
            : "Test grubunu se\u00e7."}
        </p>
      </header>

      {error ? (
        <div className="mt-5 rounded-[14px] border border-rose-200/80 bg-rose-50 px-3.5 py-3 text-[12px] font-medium leading-5 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="mt-6 flex min-h-[96px] items-center justify-center rounded-[16px] border border-slate-100/90 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
          <Loader2
            size={18}
            className="animate-spin text-[#2464D8]"
          />
        </div>
      ) : (
        <section
          aria-label="Bran\u015f testi gruplar\u0131"
          className="mt-6"
        >
          <div className="mb-3 flex items-center gap-2">
            <BookOpen
              size={18}
              className="text-[#2464D8]"
              aria-hidden="true"
            />

            <h2 className="text-[18px] font-extrabold tracking-[-0.025em] text-[var(--ts-text)]">
              {"Test Gruplar\u0131"}
            </h2>
          </div>

          <div className="space-y-2.5">
            {groups.map(
              (group) => (
                <GroupCard
                  key={
                    group.index
                  }
                  branchSlug={
                    branchSlug
                  }
                  categorySlug={
                    categorySlug
                  }
                  subcategorySlug={
                    subcategorySlug
                  }
                  group={group}
                />
              )
            )}
          </div>
        </section>
      )}
    </div>
  );
}
