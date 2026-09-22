"use client";

import {
  useCallback,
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
};

type GeneralExamTest = {
  id: string;
  test_no: number;
  title: string;
  category_id: string | null;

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

  /*
   * Gruplar yalnızca:
   * 1-10, 11-20, 21-30...
   * veya son eksik grup:
   * 21-24 gibi olabilir.
   */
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
        <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-200/60 dark:bg-white/[0.06]" />

        <div className="flex-1">
          <div className="h-6 w-36 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]" />

          <div className="mt-2 h-4 w-56 max-w-full rounded-md bg-slate-200/50 dark:bg-white/[0.04]" />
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
          Yayınlanan denemeler bu alanda görünecek.
        </p>
      </div>
    </div>
  );
}

function AccessBadge({
  test,
  completed,
}: {
  test: GeneralExamTest;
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
  completed,
  starting,
  onStart,
}: {
  test: GeneralExamTest;
  completed: boolean;
  starting: boolean;
  onStart: (
    test: GeneralExamTest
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

          <p className="mt-1 text-[11px] leading-4 text-[var(--ts-text-secondary)]">
            Genel Deneme {test.test_no}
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

export default function GeneralExamGroupPage() {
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

  const [
    startingTestId,
    setStartingTestId,
  ] = useState<string | null>(
    null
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

  const loadData =
    useCallback(async () => {
      if (
        !userId ||
        !rawCategoryParam ||
        !groupRange
      ) {
        setLoading(false);

        if (
          rawGroupParam &&
          !groupRange
        ) {
          setError(
            "Deneme grubu geçerli değil."
          );
        }

        return;
      }

      setLoading(true);
      setError("");

      try {
        const {
          data: categoryRows,
          error:
            categoryError,
        } = await supabase
          .from(
            "test_categories"
          )
          .select(
            "id, name, slug, scope, exam_type, is_active"
          )
          .eq(
            "scope",
            "general_exam"
          )
          .eq(
            "is_active",
            true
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
              "id, test_no, title, category_id, is_free, credit_cost, exam_type, test_type, is_active"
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
            .gte(
              "test_no",
              groupRange.start
            )
            .lte(
              "test_no",
              groupRange.end
            )
            .order(
              "test_no",
              {
                ascending:
                  true,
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
            testsResult.data ??
            []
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
            testNo <
              groupRange.start ||
            testNo >
              groupRange.end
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
              false,

            exam_type:
              examType,
          });
        }

        const testIds =
          normalizedTests.map(
            (test) =>
              test.id
          );

        let unlockedIds =
          new Set<string>();

        if (
          testIds.length >
          0
        ) {
          const {
            data:
              unlockRows,
            error:
              unlockError,
          } = await supabase
            .from(
              "current_catalog_test_unlocks"
            )
            .select(
              "exam_test_id"
            )
            .eq(
              "user_id",
              userId
            )
            .in(
              "exam_test_id",
              testIds
            );

          if (
            unlockError
          ) {
            throw unlockError;
          }

          unlockedIds =
            new Set(
              (
                unlockRows ??
                []
              ).map(
                (row) =>
                  String(
                    row.exam_test_id
                  )
              )
            );
        }

        const testsWithAccess =
          normalizedTests.map(
            (test) => ({
              ...test,
              is_unlocked:
                unlockedIds.has(
                  test.id
                ),
            })
          );

        /*
         * Genel denemelerde aynı blueprint birden fazla katalog denemesinde
         * kullanılabilir. Bu nedenle tamamlanma durumu blueprint_id üzerinden
         * izlenirse bir deneme çözülünce aynı blueprint'e bağlı başka katalog
         * denemeleri de yanlışlıkla tamamlanmış görünebilir.
         *
         * test_sessions.exam_test_id doğrudan çözülen exam_tests kaydını
         * gösterdiği için tamamlanma takibi test.id üzerinden yapılır.
         */
        const completedIds =
          new Set<string>();

        if (
          testIds.length >
          0
        ) {
          const {
            data:
              historyRows,
            error:
              historyError,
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
              testIds
            );

          if (
            historyError
          ) {
            throw historyError;
          }

          for (
            const item of
              historyRows ??
              []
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
          testsWithAccess
        );

        setCompletedExamTestIds(
          completedIds
        );
      } catch (err) {
        console.error(
          "Genel deneme grubu yüklenemedi:",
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
      groupRange,
      rawCategoryParam,
      rawGroupParam,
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
        GeneralExamTest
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
        const {
          data:
            sessionData,
          error:
            sessionError,
        } =
          await supabase.auth.getSession();

        if (
          sessionError
        ) {
          throw sessionError;
        }

        const accessToken =
          sessionData.session
            ?.access_token;

        if (
          !accessToken
        ) {
          throw new Error(
            "Oturumunuz sona ermiş. Lütfen tekrar giriş yapın."
          );
        }

        const response =
          await fetch(
            "/api/exam-tests/start",
            {
              method:
                "POST",

              headers: {
                "Content-Type":
                  "application/json",

                Authorization:
                  `Bearer ${accessToken}`,
              },

              body:
                JSON.stringify({
                  exam_test_id:
                    examTest.id,
                }),
            }
          );

        const result =
          await response
            .json()
            .catch(
              () => null
            );

        if (
          !response.ok
        ) {
          throw new Error(
            result?.error ??
              "Deneme başlatılamadı."
          );
        }

        if (
          !result?.session_id
        ) {
          throw new Error(
            "Deneme oturumu oluşturulamadı."
          );
        }

        router.push(
          `/panel/denemeler/${result.session_id}`
        );
      } catch (err) {
        console.error(
          "Deneme başlatılamadı:",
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
        `/panel/denemeler/genel/${encodeURIComponent(
          rawCategoryParam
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
            <p className="text-[11px] font-semibold text-[var(--ts-text-secondary)]">
              Genel Denemeler ·{" "}
              {category?.name ??
                "Deneme Türü"}
            </p>

            <h1 className="mt-1 text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              {groupRange
                ? `${groupRange.start}–${groupRange.end}`
                : "Denemeler"}
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {formatExamDisplayName(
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

      {sortedTests.length ===
      0 ? (
        <EmptyState />
      ) : (
        <section
          aria-label="Genel denemeler"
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