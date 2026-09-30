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
  Coins,
  Loader2,
  X,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { getSharedBranchTestIds } from "@/lib/catalogUserCache";
import {
  getActiveCatalogCategories,
  getActiveSubjectBySlug,
} from "@/lib/catalogStaticCache";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";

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
  is_free: boolean;
  credit_cost: number;
  category_id: string | null;
  is_unlocked: boolean;
};

type GroupRange = {
  start: number;
  end: number;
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

function parseGroupRange(
  value: string
): GroupRange | null {
  const match =
    value.match(/^(\d+)-(\d+)$/);

  if (!match) {
    return null;
  }

  const start = Number(match[1]);
  const end = Number(match[2]);

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 1 ||
    end !== start + 9 ||
    (start - 1) % 10 !== 0
  ) {
    return null;
  }

  return {
    start,
    end,
  };
}

export default function BranchTestGroupPage() {
  const params = useParams();
  const router = useRouter();

  const {
    user,
    session,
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

  const accessRevision =
    useCatalogAccessRefresh(userId);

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

  const rawGroup = useMemo(
    () => readParam(params?.group),
    [params]
  );

  const groupRange = useMemo(
    () => parseGroupRange(rawGroup),
    [rawGroup]
  );

  const [
    parentCategory,
    setParentCategory,
  ] = useState<TestCategory | null>(
    null
  );

  const [
    subcategory,
    setSubcategory,
  ] = useState<TestCategory | null>(
    null
  );

  const [tests, setTests] =
    useState<ExamTest[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [
    startingTestId,
    setStartingTestId,
  ] = useState<string | null>(
    null
  );

  const [
    pendingPaidTest,
    setPendingPaidTest,
  ] = useState<ExamTest | null>(
    null
  );

  const loadCatalog =
    useCallback(async () => {
      if (
        !userId ||
        !branchSlug ||
        !categorySlug ||
        !subcategorySlug ||
        !groupRange
      ) {
        setLoading(false);

        if (
          rawGroup &&
          !groupRange
        ) {
          setError(
            "Test grubu ge\u00e7erli de\u011fil."
          );
        }

        return;
      }

      setLoading(true);
      setError("");

      try {
        const subjectResult =
          await getActiveSubjectBySlug(
            branchSlug
          );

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
          (categoryResult.data ??
            []) as TestCategory[];

        const parent =
          allCategories.find(
            (item) =>
              !item.parent_category_id &&
              item.slug ===
                categorySlug
          );

        if (!parent) {
          throw new Error(
            "Ana kategori bulunamad\u0131."
          );
        }

        const directChildren =
          allCategories.filter(
            (item) =>
              item.parent_category_id ===
                parent.id
          );

        const child =
          directChildren.find(
            (item) =>
              item.slug ===
                subcategorySlug
          );

        const isDirectLeafGroup =
          subcategorySlug === "grup" &&
          directChildren.length === 0;

        const targetCategory =
          isDirectLeafGroup
            ? parent
            : child;

        if (!targetCategory) {
          throw new Error(
            "Alt kategori bulunamad\u0131."
          );
        }

        setParentCategory(parent);
        setSubcategory(
          targetCategory
        );

        const sharedResult =
          await getSharedBranchTestIds(
            userId,
            examType
          );

        if (sharedResult.error) {
          throw sharedResult.error;
        }

        const sharedIds =
          new Set(
            (
              sharedResult.data ?? []
            ).map(
              (row: {
                exam_test_id: string;
              }) =>
                String(
                  row.exam_test_id
                )
            )
          );

        if (sharedIds.size === 0) {
          setTests([]);
          return;
        }

        const {
          data: testData,
          error: testError,
        } = await supabase
          .from("exam_tests")
          .select(
            "id, test_no, title, is_free, credit_cost, category_id"
          )
          .eq(
            "test_type",
            "branch"
          )
          .eq(
            "is_active",
            true
          )
          .eq(
            "subject_id",
            subjectResult.data.id
          )
          .eq(
            "category_id",
            targetCategory.id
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
              ascending: true,
            }
          );

        if (testError) {
          throw testError;
        }

        const normalizedTests:
          ExamTest[] = [];

        for (
          const item of
            testData ?? []
        ) {
          if (
            !sharedIds.has(
              String(item.id)
            )
          ) {
            continue;
          }

          const testNo =
            Number(
              item.test_no ?? 0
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
            id: String(item.id),
            test_no: testNo,
            title:
              item.title ??
              `Test ${testNo}`,
            is_free:
              Boolean(
                item.is_free
              ),
            credit_cost:
              Number(
                item.credit_cost ??
                  0
              ),
            category_id:
              item.category_id
                ? String(
                    item.category_id
                  )
                : null,
            is_unlocked: false,
          });
        }

        const testIds =
          normalizedTests.map(
            (test) => test.id
          );

        if (
          testIds.length > 0
        ) {
          const {
            data: unlockRows,
            error: unlockError,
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

          if (unlockError) {
            throw unlockError;
          }

          const unlockedIds =
            new Set(
              (
                unlockRows ?? []
              ).map(
                (row) =>
                  String(
                    row.exam_test_id
                  )
              )
            );

          for (
            const test of
              normalizedTests
          ) {
            test.is_unlocked =
              unlockedIds.has(
                test.id
              );
          }
        }

        setTests(
          normalizedTests
        );
      } catch (err) {
        console.error(
          "Brans testi grubu yuklenemedi:",
          err
        );

        setParentCategory(null);
        setSubcategory(null);
        setTests([]);

        setError(
          err instanceof Error
            ? err.message
            : "Testler y\u00fcklenirken beklenmeyen bir hata olu\u015ftu."
        );
      } finally {
        setLoading(false);
      }
    }, [
      userId,
      branchSlug,
      categorySlug,
      subcategorySlug,
      groupRange,
      rawGroup,
      examType,
    ]);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    void loadCatalog();
  }, [
    authLoading,
    accessRevision,
    loadCatalog,
  ]);

  useEffect(() => {
    if (!pendingPaidTest) {
      return;
    }

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow =
      "hidden";

    const handleKeyDown = (
      event: KeyboardEvent
    ) => {
      if (
        event.key === "Escape" &&
        !startingTestId
      ) {
        setPendingPaidTest(null);
      }
    };

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleKeyDown
      );

      document.body.style.overflow =
        previousOverflow;
    };
  }, [
    pendingPaidTest,
    startingTestId,
  ]);

  const startBranchTest = async (
    test: ExamTest
  ) => {
    setError("");

    if (authLoading) {
      setError(
        "Oturum bilgisi y\u00fckleniyor. L\u00fctfen tekrar deneyin."
      );
      return;
    }

    if (!session?.access_token) {
      setError(
        "Test ba\u015flatmak i\u00e7in giri\u015f yapman\u0131z gerekiyor."
      );
      return;
    }

    setStartingTestId(test.id);

    try {
      const response =
        await fetch(
          "/api/exam-tests/start",
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
              Authorization:
                `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              exam_test_id:
                test.id,
            }),
          }
        );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error ||
            "Test ba\u015flat\u0131l\u0131rken bir hata olu\u015ftu."
        );
      }

      if (!result?.session_id) {
        throw new Error(
          "Test oturumu olu\u015fturulamad\u0131."
        );
      }

      router.push(
        `/panel/denemeler/${result.session_id}`
      );
    } catch (err) {
      console.error(
        "Brans testi baslatilamadi:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Test ba\u015flat\u0131l\u0131rken beklenmeyen bir hata olu\u015ftu."
      );
    } finally {
      setStartingTestId(null);
    }
  };

  const requestStart = (
    test: ExamTest
  ) => {
    if (
      startingTestId ||
      authLoading
    ) {
      return;
    }

    if (
      !test.is_free &&
      !test.is_unlocked &&
      test.credit_cost > 0
    ) {
      setPendingPaidTest(test);
      return;
    }

    void startBranchTest(test);
  };

  const confirmPaidStart = () => {
    if (
      !pendingPaidTest ||
      startingTestId
    ) {
      return;
    }

    const test =
      pendingPaidTest;

    setPendingPaidTest(null);

    void startBranchTest(test);
  };

  return (
    <>
      <div className="mx-auto max-w-3xl pb-28 md:pb-6">
        <Link
          href={
            subcategory?.id ===
            parentCategory?.id
              ? `/panel/brans-testleri/${encodeURIComponent(
                  branchSlug
                )}/${encodeURIComponent(
                  categorySlug
                )}`
              : `/panel/brans-testleri/${encodeURIComponent(
                  branchSlug
                )}/${encodeURIComponent(
                  categorySlug
                )}/${encodeURIComponent(
                  subcategorySlug
                )}`
          }
          className="inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-[var(--ts-text-secondary)] transition-colors hover:text-[var(--ts-brand)]"
        >
          <ArrowLeft
            size={16}
            strokeWidth={1.9}
            aria-hidden="true"
          />

          {"Test gruplar\u0131na d\u00f6n"}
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
              ? `${parentCategory.name} \u00b7 Test ${groupRange?.start ?? ""}\u2013${groupRange?.end ?? ""}`
              : `Test ${groupRange?.start ?? ""}\u2013${groupRange?.end ?? ""}`}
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
        ) : tests.length === 0 ? (
          <div className="mt-6 rounded-[16px] border border-slate-100/90 bg-white px-4 py-8 text-center dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            <p className="text-[13px] font-semibold text-[var(--ts-text-secondary)]">
              {"Bu test aral\u0131\u011f\u0131nda hen\u00fcz test yok."}
            </p>
          </div>
        ) : (
          <section
            aria-label="Bran\u015f testleri"
            className="mt-6 space-y-2.5"
          >
            {tests.map(
              (test) => {
                const starting =
                  startingTestId ===
                  test.id;

                const lockedPaid =
                  !test.is_free &&
                  !test.is_unlocked &&
                  test.credit_cost >
                    0;

                const statusLabel =
                  test.is_free
                    ? "\u00dccretsiz"
                    : test.is_unlocked
                      ? "A\u00e7\u0131ld\u0131"
                      : `${test.credit_cost} kredi`;

                const actionLabel =
                  test.is_unlocked
                    ? "Tekrar \u00e7\u00f6z"
                    : lockedPaid
                      ? "A\u00e7"
                      : "Ba\u015fla";

                return (
                  <button
                    key={test.id}
                    type="button"
                    onClick={() =>
                      requestStart(
                        test
                      )
                    }
                    disabled={
                      startingTestId !==
                        null ||
                      authLoading
                    }
                    aria-label={`${
                      test.title ||
                      `Test ${test.test_no}`
                    }. ${statusLabel}. ${actionLabel}.`}
                    className="flex min-h-[78px] w-full items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-4 py-3 text-left shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] disabled:opacity-60 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[13px] font-extrabold text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
                      {test.test_no}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-[14px] font-bold text-[var(--ts-text)]">
                        {test.title ||
                          `Test ${test.test_no}`}
                      </h2>

                      <p className="mt-1 truncate text-[11px] text-[var(--ts-text-secondary)]">
                        Test{" "}
                        {test.test_no}
                        {" \u00b7 "}
                        {subcategory?.name}
                      </p>
                    </div>

                    <span className="shrink-0 text-[10px] font-bold text-[var(--ts-text-secondary)]">
                      {statusLabel}
                    </span>

                    {starting ? (
                      <Loader2
                        size={16}
                        className="animate-spin text-[#2464D8]"
                      />
                    ) : (
                      <ChevronRight
                        size={17}
                        className="shrink-0 text-[#8090A3]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              }
            )}
          </section>
        )}
      </div>

      {pendingPaidTest ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/35 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center sm:py-6">
          <button
            type="button"
            aria-label="Kapat"
            className="absolute inset-0"
            onClick={() => {
              if (!startingTestId) {
                setPendingPaidTest(
                  null
                );
              }
            }}
          />

          <section className="relative w-full max-w-md rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-xl dark:border-white/[0.08] dark:bg-[#111923]">
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                <Coins
                  size={20}
                  aria-hidden="true"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  setPendingPaidTest(
                    null
                  )
                }
                disabled={
                  Boolean(
                    startingTestId
                  )
                }
                aria-label="Kapat"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-white/[0.06]"
              >
                <X
                  size={18}
                  aria-hidden="true"
                />
              </button>
            </div>

            <h2 className="mt-4 text-[18px] font-extrabold text-[var(--ts-text)]">
              {"Testi a\u00e7"}
            </h2>

            <p className="mt-2 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {pendingPaidTest.credit_cost}
              {" kredi ile testi a\u00e7mak istiyor musun?"}
            </p>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setPendingPaidTest(
                    null
                  )
                }
                disabled={
                  Boolean(
                    startingTestId
                  )
                }
                className="h-11 flex-1 rounded-xl border border-slate-200/90 bg-white text-[13px] font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-200"
              >
                {"Vazge\u00e7"}
              </button>

              <button
                type="button"
                onClick={
                  confirmPaidStart
                }
                disabled={
                  Boolean(
                    startingTestId
                  )
                }
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1657C8] px-4 text-[13px] font-bold text-white transition hover:bg-[#1048AA] disabled:opacity-50"
              >
                {startingTestId ? (
                  <Loader2
                    size={15}
                    className="animate-spin"
                  />
                ) : null}

                {"A\u00e7 ve Ba\u015fla"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
