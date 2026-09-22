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
  ChevronRight,
  CircleAlert,
  FileText,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

type ExamType =
  | "dkab"
  | "dhbt"
  | "mbsts";

type GeneralCategory = {
  id: string;
  name: string;
  slug: string;
  exam_type: string | null;
  sort_order: number;
};

type GeneralExamTest = {
  id: string;
  test_no: number;
  title: string;
  category_id: string | null;
  exam_type: ExamType;
};

type TestGroup = {
  index: number;
  start: number;
  end: number;
  label: string;
  tests: GeneralExamTest[];
  completedCount: number;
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

function LoadingSkeleton() {
  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-6">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-200/60 dark:bg-white/[0.06]" />

        <div className="flex-1">
          <div className="h-6 w-44 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]" />

          <div className="mt-2 h-4 w-56 max-w-full rounded-md bg-slate-200/50 dark:bg-white/[0.04]" />
        </div>
      </div>

      <div className="mt-6 space-y-2.5">
        {[0, 1, 2].map(
          (item) => (
            <div
              key={item}
              className="h-[82px] rounded-[16px] border border-slate-100/90 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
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
          Henüz deneme yok
        </h2>

        <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
          Bu kategoride yayınlanan denemeler burada görünecek.
        </p>
      </div>
    </div>
  );
}

function GroupCard({
  categoryKey,
  group,
}: {
  categoryKey: string;
  group: TestGroup;
}) {
  const total =
    group.tests.length;

  const completed =
    group.completedCount;

  const progress =
    total > 0
      ? Math.round(
          (completed / total) *
            100
        )
      : 0;

  const groupRoute =
    `${group.start}-${group.end}`;

  return (
    <Link
      href={`/panel/denemeler/genel/${encodeURIComponent(
        categoryKey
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
              {group.label}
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
              {total} deneme
            </p>

            <p className="text-[11px] font-semibold text-[var(--ts-text-secondary)]">
              {completed}/{total} tamamlandı
            </p>
          </div>

          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.07]"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-[#2464D8] transition-[width]"
              style={{
                width: `${progress}%`,
              }}
            />
          </div>
        </div>
      </div>
    </Link>
  );
}

export default function GeneralExamCategoryPage() {
  const params =
    useParams();

  const router =
    useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [category, setCategory] =
    useState<GeneralCategory | null>(
      null
    );

  const [tests, setTests] =
    useState<GeneralExamTest[]>([]);

  const [
    completedExamTestIds,
    setCompletedExamTestIds,
  ] = useState<Set<string>>(
    new Set()
  );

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

  const rawCategoryParam =
    useMemo(() => {
      const value =
        params?.category;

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

  const loadData =
    useCallback(async () => {
      if (
        !userId ||
        !rawCategoryParam
      ) {
        return;
      }

      setLoading(true);
      setError("");

      try {
        const {
          data: categoryRows,
          error: categoryError,
        } = await supabase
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
          );

        if (
          categoryError
        ) {
          throw categoryError;
        }

        let resolvedCategory:
          | GeneralCategory
          | null = null;

        for (
          const item of
            categoryRows ?? []
        ) {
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

          const id =
            String(
              item.id
            );

          const slug =
            String(
              item.slug ?? ""
            ).trim();

          if (
            rawCategoryParam !==
              id &&
            rawCategoryParam !==
              slug
          ) {
            continue;
          }

          resolvedCategory = {
            id,
            name:
              item.name ??
              "Kategori",
            slug,
            exam_type:
              item.exam_type ??
              null,
            sort_order:
              Number(
                item.sort_order ??
                  0
              ),
          };

          break;
        }

        if (
          rawCategoryParam ===
          "legacy"
        ) {
          resolvedCategory = {
            id:
              "__legacy__",
            name:
              "Diğer",
            slug:
              "legacy",
            exam_type:
              activeExam,
            sort_order:
              9999,
          };
        }

        if (
          !resolvedCategory
        ) {
          throw new Error(
            "Deneme kategorisi bulunamadı."
          );
        }

        let testsQuery =
          supabase
            .from(
              "exam_tests"
            )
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
            );

        if (
          resolvedCategory.id ===
          "__legacy__"
        ) {
          testsQuery =
            testsQuery.is(
              "category_id",
              null
            );
        } else {
          testsQuery =
            testsQuery.eq(
              "category_id",
              resolvedCategory.id
            );
        }

        const testsResult =
          await testsQuery;

        if (
          testsResult.error
        ) {
          throw testsResult.error;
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
            examType !==
              activeExam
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
            title:
              item.title ??
              `Deneme ${testNo}`,
            category_id:
              item.category_id ??
              null,
            exam_type:
              examType,
          });
        }

        /*
         * Genel deneme kataloglarında aynı blueprint birden fazla exam_tests
         * kaydında kullanılabilir. Bu nedenle blueprint_id ile tamamlanma
         * takibi yapmak, bir denemeyi çözünce aynı blueprint'e bağlı başka
         * katalog denemelerini de yanlışlıkla tamamlanmış gösterebilir.
         *
         * generate_exam_test_session() oturuma exam_test_id yazdığı için
         * tamamlanma takibi doğrudan exam_tests.id üzerinden yapılır.
         */
        const examTestIds =
          normalizedTests.map(
            (test) =>
              test.id
          );

        const completedIds =
          new Set<string>();

        if (
          examTestIds.length >
          0
        ) {
          const {
            data: historyRows,
            error: historyError,
          } = await supabase
            .from(
              "test_sessions"
            )
            .select(
              "exam_test_id, status, session_type"
            )
            .eq(
              "user_id",
              userId
            )
            .eq(
              "session_type",
              "exam"
            )
            .eq(
              "status",
              "completed"
            )
            .in(
              "exam_test_id",
              examTestIds
            );

          if (
            historyError
          ) {
            throw historyError;
          }

          for (
            const item of
              historyRows ?? []
          ) {
            if (
              item.status !==
                "completed" ||
              item.session_type !==
                "exam" ||
              !item.exam_test_id
            ) {
              continue;
            }

            completedIds.add(
              String(
                item.exam_test_id
              )
            );
          }
        }

        setCategory(
          resolvedCategory
        );

        setTests(
          normalizedTests
        );

        setCompletedExamTestIds(
          completedIds
        );
      } catch (err) {
        console.error(
          "Genel deneme kategorisi yüklenemedi:",
          err
        );

        setCategory(
          null
        );

        setTests([]);

        setCompletedExamTestIds(
          new Set()
        );

        setError(
          err instanceof Error
            ? err.message
            : "Denemeler yüklenirken bir hata oluştu."
        );
      } finally {
        setLoading(false);
      }
    }, [
      activeExam,
      rawCategoryParam,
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

  const groups =
    useMemo(() => {
      const map =
        new Map<
          number,
          GeneralExamTest[]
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
            (test.test_no -
              1) /
              10
          );

        const existing =
          map.get(index) ??
          [];

        existing.push(test);

        map.set(
          index,
          existing
        );
      }

      const indexes =
        Array.from(
          map.keys()
        ).sort(
          (a, b) =>
            a - b
        );

      const result: TestGroup[] =
        [];

      indexes.forEach(
        (index) => {
          const groupTests =
            map.get(
              index
            ) ?? [];

          const start =
            index * 10 +
            1;

          /*
           * Katalog grupları her zaman sabit 10'luk aralıklarla gösterilir:
           * 1–10, 11–20, 21–30...
           *
           * Grupta henüz yalnız 1 deneme olsa bile başlık 1–1'e daralmaz.
           * Gerçek yayın sayısı kartın "1 deneme" bilgisinde ayrıca gösterilir.
           */
          const end =
            start + 9;

          const completedCount =
            groupTests.filter(
              (test) =>
                completedExamTestIds.has(
                  test.id
                )
            ).length;

          result.push({
            index,
            start,
            end,
            label:
              `${start}–${end}`,
            tests:
              groupTests,
            completedCount,
          });
        }
      );

      return result;
    }, [
      completedExamTestIds,
      tests,
    ]);

  const handleBack =
    () => {
      router.push(
        "/panel/denemeler/genel"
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

  const categoryRouteKey =
    category?.slug.trim() ||
    (
      category?.id ===
      "__legacy__"
        ? "legacy"
        : category?.id
    ) ||
    rawCategoryParam;

  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-6">
      <header>
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={
              handleBack
            }
            aria-label="Genel Denemelere dön"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </button>

          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ts-text-secondary)]">
              Genel Denemeler
            </p>

            <h1 className="mt-1 text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              {category?.name ??
                "Deneme Türü"}
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {formatExamDisplayName(
                activeExam
              )}{" "}
              · Çözmek istediğin deneme grubunu seç.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 px-1">
          <h2 className="text-[14px] font-bold tracking-[-0.01em] text-[#40566F] dark:text-slate-300">
            Deneme grupları
          </h2>

          <span className="text-[11px] font-medium text-[var(--ts-text-secondary)]">
            {tests.length} deneme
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

      {groups.length ===
      0 ? (
        <EmptyState />
      ) : (
        <section
          aria-label="Genel deneme grupları"
          className="mt-2.5"
        >
          <div className="space-y-2.5">
            {groups.map(
              (group) => (
                <GroupCard
                  key={
                    group.index
                  }
                  categoryKey={
                    categoryRouteKey
                  }
                  group={
                    group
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