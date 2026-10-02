"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  useParams,
  useRouter,
} from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  FileText,
  Loader2,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";
import { useCatalogSnapshot } from "@/lib/useCatalogSnapshot";
import { startExamTestSession } from "@/lib/startExamTestSession";
import { examBranches } from "@/lib/exams";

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
};

type BranchExamTest = {
  id: string;
  test_no: number;
  title: string;

  subject_id: string;
  category_id: string;

  is_free: boolean;
  credit_cost: number;
  is_unlocked: boolean;

  exam_type: ExamType;
};

type GroupRange = {
  start: number;
  end: number;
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

function parseGroupRange(
  value: string
): GroupRange | null {
  const match =
    value.match(
      /^(\d+)-(\d+)$/
    );

  if (!match) {
    return null;
  }

  const start =
    Number(match[1]);

  const end =
    Number(match[2]);

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 1 ||
    end < start
  ) {
    return null;
  }

  if (
    (start - 1) % 10 !== 0 ||
    end > start + 9
  ) {
    return null;
  }

  return {
    start,
    end,
  };
}

function LoadingSkeleton() {
  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-6">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-200/60 dark:bg-[var(--ts-surface-soft)]" />

        <div className="flex-1">
          <div className="h-6 w-40 rounded-lg bg-slate-200/70 dark:bg-[var(--ts-surface-soft)]" />

          <div className="mt-2 h-4 w-64 max-w-full rounded-md bg-slate-200/50 dark:bg-[var(--ts-surface)]" />
        </div>
      </div>

      <div className="mt-6 space-y-2.5">
        {[0, 1, 2, 3].map(
          (item) => (
            <div
              key={item}
              className="h-[110px] rounded-[16px] border border-slate-100/90 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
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
          Bu grupta deneme yok
        </h2>

        <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
          Yayınlanan branş denemeleri burada görünecek.
        </p>
      </div>
    </div>
  );
}

function AccessBadge({
  test,
  completed,
}: {
  test: BranchExamTest;
  completed: boolean;
}) {
  if (completed) {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300">
        <Check
          size={11}
          strokeWidth={2}
          aria-hidden="true"
          className="text-[#2464D8]"
        />

        Tamamlandı
      </span>
    );
  }

  if (test.is_free) {
    return (
      <span className="rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300">
        Ücretsiz
      </span>
    );
  }

  if (test.is_unlocked) {
    return (
      <span className="rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300">
        Açıldı
      </span>
    );
  }

  return (
    <span className="rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300">
      {test.credit_cost} Kredi
    </span>
  );
}

function TestCard({
  test,
  branchName,
  completed,
  starting,
  onStart,
}: {
  test: BranchExamTest;
  branchName: string;
  completed: boolean;
  starting: boolean;
  onStart: (
    test: BranchExamTest
  ) => void;
}) {
  const buttonLabel =
    completed
      ? "Tekrar Çöz"
      : "Başla";

  return (
    <article className="rounded-[16px] border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[13px] font-extrabold text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
          {test.test_no}
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 text-[14px] font-bold leading-5 tracking-[-0.01em] text-[var(--ts-text)]">
            {test.title}
          </h2>

          <p className="mt-1 truncate text-[11px] leading-4 text-[var(--ts-text-secondary)]">
            {branchName} · Deneme {test.test_no}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 pl-[52px]">
        <AccessBadge
          test={test}
          completed={
            completed
          }
        />

        <button
          type="button"
          disabled={starting}
          onClick={() =>
            onStart(test)
          }
          className="inline-flex h-9 min-w-[104px] items-center justify-center gap-1.5 rounded-xl bg-[#1657C8] px-3.5 text-[11px] font-bold text-white transition hover:bg-[#1048AA] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {starting ? (
            <>
              <Loader2
                size={14}
                aria-hidden="true"
                className="animate-spin"
              />

              Hazırlanıyor
            </>
          ) : (
            <>
              {buttonLabel}

              <ArrowRight
                size={13}
                strokeWidth={1.9}
                aria-hidden="true"
              />
            </>
          )}
        </button>
      </div>
    </article>
  );
}

export default function BranchExamGroupPage() {
  const params =
    useParams();

  const router =
    useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [
    startingTestId,
    setStartingTestId,
  ] = useState<string | null>(
    null
  );

  const [error, setError] =
    useState("");

  const activeExam =
    normalizeExamType(
      profile?.exam_type
    ) ?? "DHBT";

  const userId =
    user?.id;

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

  const categoryParam =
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

  const rawGroupParam =
    useMemo(() => {
      const value =
        params?.group;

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

  const groupRange =
    useMemo(
      () =>
        parseGroupRange(
          rawGroupParam
        ),
      [
        rawGroupParam,
      ]
    );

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

  const accessRevision =
    useCatalogAccessRefresh(userId);

  const catalogQuery =
    useCatalogSnapshot({
      userId,
      scope: "branch_exam",
      examType: activeExam,
      subjectSlug:
        branch?.slug ?? null,
      accessRevision,
      enabled:
        !authLoading &&
        Boolean(branch) &&
        Boolean(categoryParam) &&
        Boolean(groupRange),
    });

  const subject =
    useMemo<SubjectRow | null>(
      () => {
        const item =
          catalogQuery.data?.subject;

        if (!item) {
          return null;
        }

        return {
          id: String(item.id),
          name:
            item.name ??
            branch?.name ??
            "Branş",
          slug:
            item.slug ??
            branch?.slug ??
            "",
        };
      },
      [
        branch,
        catalogQuery.data?.subject,
      ]
    );

  const category =
    useMemo<BranchExamCategory | null>(
      () => {
        const item =
          (
            catalogQuery.data?.categories ??
            []
          ).find(
            (value) =>
              categoryParam ===
                String(value.id) ||
              categoryParam ===
                String(
                  value.slug ?? ""
                ).trim()
          );

        if (!item) {
          return null;
        }

        return {
          id:
            String(item.id),
          name:
            item.name ??
            "Kategori",
          slug:
            item.slug ?? "",
          exam_type:
            item.exam_type ??
            null,
        };
      },
      [
        catalogQuery.data?.categories,
        categoryParam,
      ]
    );

  const tests =
    useMemo<BranchExamTest[]>(
      () => {
        if (
          !category ||
          !groupRange
        ) {
          return [];
        }

        return (
          catalogQuery.data?.tests ??
          []
        )
          .filter((item) => {
            const testNo =
              Number(
                item.test_no
              );

            return (
              item.category_id ===
                category.id &&
              Boolean(
                item.subject_id
              ) &&
              Number.isFinite(
                testNo
              ) &&
              testNo >=
                groupRange.start &&
              testNo <=
                groupRange.end
            );
          })
          .map((item) => ({
            id:
              String(item.id),
            test_no:
              Number(
                item.test_no
              ),
            title:
              item.title ??
              `Deneme ${item.test_no}`,
            subject_id:
              String(
                item.subject_id
              ),
            category_id:
              String(
                item.category_id
              ),
            is_free:
              Boolean(
                item.is_free
              ),
            credit_cost:
              Number(
                item.credit_cost ??
                0
              ),
            is_unlocked:
              Boolean(
                item.is_unlocked
              ),
            exam_type:
              activeExam,
          }));
      },
      [
        activeExam,
        catalogQuery.data?.tests,
        category,
        groupRange,
      ]
    );

  const completedExamTestIds =
    useMemo(
      () =>
        new Set(
          (
            catalogQuery.data?.tests ??
            []
          )
            .filter(
              (item) =>
                item.is_completed
            )
            .map(
              (item) =>
                String(item.id)
            )
        ),
      [
        catalogQuery.data?.tests,
      ]
    );

  const loading =
    !authLoading &&
    Boolean(userId) &&
    Boolean(branch) &&
    Boolean(categoryParam) &&
    Boolean(groupRange) &&
    catalogQuery.isPending;

  const catalogError =
    rawGroupParam &&
    !groupRange
      ? "Deneme grubu ge?erli de?il."
      : !branch &&
          branchSlug
        ? "Bu sınav için geçerli bir branş bulunamadı."
        : catalogQuery.error instanceof Error
          ? catalogQuery.error.message
          : catalogQuery.error
            ? "Branş denemeleri yüklenirken bir hata oluştu."
            : catalogQuery.data &&
                !category
              ? "Deneme t?r? bulunamad?."
              : "";

  const displayError =
    error ||
    catalogError;

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!userId) {
      router.push(
        "/sign-in"
      );
    }
  }, [
    authLoading,
    router,
    userId,
  ]);

  const sortedTests =
    useMemo(
      () =>
        [...tests].sort(
          (a, b) =>
            a.test_no -
            b.test_no
        ),
      [
        tests,
      ]
    );

  const completedCount =
    useMemo(
      () =>
        sortedTests.filter(
          (test) =>
            completedExamTestIds.has(
              test.id
            )
        ).length,
      [
        completedExamTestIds,
        sortedTests,
      ]
    );

  const startExam =
    async (
      examTest:
        BranchExamTest
    ) => {
      if (!user) {
        router.push(
          "/sign-in"
        );
        return;
      }

      setStartingTestId(
        examTest.id
      );

      setError("");

      try {
        const sessionId =
          await startExamTestSession(
            user.id,
            examTest.id
          );

        router.push(
          `/panel/denemeler/${sessionId}`
        );
      } catch (err) {
        console.error(
          "Branş denemesi başlatılamadı:",
          err
        );

        setError(
          err instanceof Error
            ? err.message
            : "Deneme başlatılırken bir hata oluştu."
        );
      } finally {
        setStartingTestId(
          null
        );
      }
    };

  const handleBack =
    () => {
      router.push(
        `/panel/denemeler/brans/${encodeURIComponent(
          branchSlug
        )}/${encodeURIComponent(
          categoryParam
        )}`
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

  const branchName =
    branch?.name ??
    subject?.name ??
    "Branş";

  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-6">
      <header>
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={
              handleBack
            }
            aria-label="Deneme gruplarına dön"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </button>

          <div className="min-w-0 flex-1 pt-0.5">
            <p className="truncate text-[11px] font-semibold text-[var(--ts-text-secondary)]">
              {branchName}
              {" · "}
              {category?.name ??
                "Deneme Türü"}
            </p>

            <h1 className="mt-1 text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              {groupRange
                ? `${groupRange.start}–${groupRange.end}`
                : "Denemeler"}
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {examDisplayName(
                activeExam
              )}{" "}
              · Çözmek istediğin denemeyi seç.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 px-1">
          <h2 className="text-[14px] font-bold tracking-[-0.01em] text-[#40566F] dark:text-slate-300">
            Denemeler
          </h2>

          <span className="text-[11px] font-medium text-[var(--ts-text-secondary)]">
            {completedCount}/
            {sortedTests.length} tamamlandı
          </span>
        </div>

        {displayError ? (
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
              {displayError}
            </span>
          </div>
        ) : null}
      </header>

      {sortedTests.length ===
      0 ? (
        <EmptyState />
      ) : (
        <section
          aria-label="Branş denemeleri"
          className="mt-2.5"
        >
          <div className="space-y-2.5">
            {sortedTests.map(
              (test) => {
                const completed =
                  completedExamTestIds.has(
                    test.id
                  );

                return (
                  <TestCard
                    key={
                      test.id
                    }
                    test={
                      test
                    }
                    branchName={
                      branchName
                    }
                    completed={
                      completed
                    }
                    starting={
                      startingTestId ===
                      test.id
                    }
                    onStart={
                      startExam
                    }
                  />
                );
              }
            )}
          </div>
        </section>
      )}
    </div>
  );
}