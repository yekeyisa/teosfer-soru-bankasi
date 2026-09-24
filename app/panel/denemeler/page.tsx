"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Clock3,
  FileText,
  Loader2,
  Target,
  Trophy,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";
import { canonicalSubjectDisplayName, examBranches } from "@/lib/exams";

type ExamType = "dkab" | "dhbt" | "mbsts";

type TestType = "blueprint" | "branch";

type CategoryScope =
  | "general_exam"
  | "branch_exam"
  | "branch_test";

type TestCategory = {
  id: string;
  name: string;
  slug: string;
  scope: CategoryScope;
  exam_type: string | null;
  is_active: boolean;
  sort_order: number;
};

type ExamTest = {
  id: string;
  blueprint_id: string | null;
  test_no: number;
  title: string;
  is_active: boolean;
  is_free: boolean;
  credit_cost: number;
  is_unlocked: boolean;
  test_type: TestType;
  exam_type: ExamType;
  subject_id: string | null;
  category_id: string | null;
};

type TestSession = {
  id: string;
  exam_test_id: string | null;
  blueprint_id: string | null;
  exam_type: ExamType;
  session_type: string;
  subject_id: string | null;
  session_date: string;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  correct_count: number | null;
  wrong_count: number | null;
  empty_count: number | null;
  net_score: number | null;
  score: number | null;
  time_spent_seconds: number | null;
};

function normalizeHistoryRows(rows: TestSession[]): TestSession[] {
  return rows
    .map((item) => {
      const examType = normalizeExamType(item.exam_type);
      if (!examType) return null;
      return {
        id: item.id,
        exam_test_id: item.exam_test_id ?? null,
        blueprint_id: item.blueprint_id ?? null,
        exam_type: examType,
        session_type: item.session_type,
        subject_id: item.subject_id ?? null,
        session_date: item.session_date,
        status: item.status,
        started_at: item.started_at ?? null,
        completed_at: item.completed_at ?? null,
        correct_count: item.correct_count ?? null,
        wrong_count: item.wrong_count ?? null,
        empty_count: item.empty_count ?? null,
        net_score: item.net_score ?? null,
        score: item.score ?? null,
        time_spent_seconds: item.time_spent_seconds ?? null,
      };
    })
    .filter((item): item is TestSession => item !== null);
}

type AccentStyle = {
  icon: string;
  badge: string;
  button: string;
};

const EXAM_ORDER: ExamType[] = ["dkab", "dhbt", "mbsts"];
const HISTORY_PAGE_SIZE = 8;

const EXAM_META: Record<
  ExamType,
  {
    label: string;
    subtitle: string;
    description: string;
    icon: React.ElementType;
    accent: keyof typeof ACCENT_CLASSES;
  }
> = {
  dkab: {
    label: "DKAB",
    subtitle: "ÖABT",
    description:
      "Tam kapsamlı genel denemeler ve branş denemeleriyle sınav hazırlığını sistemli biçimde ilerlet.",
    icon: Target,
    accent: "amber",
  },
  dhbt: {
    label: "DHBT",
    subtitle: "DHBT",
    description:
      "Genel denemeler ve alan bazlı branş denemeleriyle DHBT hazırlığını ölç.",
    icon: FileText,
    accent: "violet",
  },
  mbsts: {
    label: "MBSTS",
    subtitle: "MBSTS",
    description:
      "Genel ve branş odaklı denemelerle seviyeni ölç ve sınav performansını takip et.",
    icon: Trophy,
    accent: "blue",
  },
};

const ACCENT_CLASSES: Record<string, AccentStyle> = {
  amber: {
    icon: "border border-slate-200/70 bg-slate-100/90 text-slate-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300",
    badge: "bg-[#1657C8]/10 text-[#123E82] dark:text-[#8EB4FF]",
    button: "bg-[#1657C8] text-white hover:bg-[#1048AA]",
  },
  violet: {
    icon: "border border-slate-200/70 bg-slate-100/90 text-slate-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300",
    badge: "bg-[#1657C8]/10 text-[#123E82] dark:text-[#8EB4FF]",
    button: "bg-[#1657C8] text-white hover:bg-[#1048AA]",
  },
  blue: {
    icon: "border border-slate-200/70 bg-slate-100/90 text-slate-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300",
    badge: "bg-[#1657C8]/10 text-[#123E82] dark:text-[#8EB4FF]",
    button: "bg-[#1657C8] text-white hover:bg-[#1048AA]",
  },
};

function normalizeExamType(
  value: string | null | undefined
): ExamType | null {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();

  if (normalized === "dkab") return "dkab";
  if (normalized === "dhbt") return "dhbt";
  if (normalized === "mbsts") return "mbsts";

  return null;
}

function normalizeTestType(
  value: string | null | undefined
): TestType | null {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();

  if (normalized === "blueprint") return "blueprint";
  if (normalized === "branch") return "branch";

  return null;
}

function formatExamLabel(examType: ExamType) {
  return EXAM_META[examType]?.label ?? examType.toUpperCase();
}



function formatExamDisplayName(examType: ExamType) {
  return examType === "dkab" ? "DKAB ÖABT" : formatExamLabel(examType);
}

function safeTimestamp(value: string | null | undefined) {
  if (!value) return null;

  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function getSessionDurationSeconds(session: TestSession) {
  if (
    typeof session.time_spent_seconds === "number" &&
    session.time_spent_seconds > 0
  ) {
    return Math.floor(session.time_spent_seconds);
  }

  const startedAt = safeTimestamp(session.started_at);
  const completedAt = safeTimestamp(session.completed_at);

  if (startedAt === null || completedAt === null || completedAt < startedAt) {
    return null;
  }

  return Math.floor((completedAt - startedAt) / 1000);
}

function formatDuration(seconds: number | null) {
  if (seconds === null || seconds < 0) return "—";

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(
    remainingSeconds
  ).padStart(2, "0")}`;
}

export default function DenemelerPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuth();

  const [examTests, setExamTests] = useState<ExamTest[]>([]);
  const [categories, setCategories] =
    useState<TestCategory[]>([]);
  const [subjectNames, setSubjectNames] =
    useState<Record<string, string>>({});
  const [subjectSlugs, setSubjectSlugs] =
    useState<Record<string, string>>({});
  const [history, setHistory] =
    useState<TestSession[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyOffset, setHistoryOffset] = useState(0);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyLoadError, setHistoryLoadError] = useState("");
  const [completedTestIds, setCompletedTestIds] = useState<Set<string>>(
    () => new Set()
  );
  const [sessionCounts, setSessionCounts] = useState({
    completed: 0,
    inProgress: 0,
  });
  const [loading, setLoading] = useState(true);
  const accessRevision = useCatalogAccessRefresh(user?.id);
  const [startingTestId, setStartingTestId] =
    useState<string | null>(null);
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);

  const activeExam =
    normalizeExamType(profile?.exam_type) ?? "dhbt";

  const userId = user?.id ?? null;


  const loadData = useCallback(async () => {
    if (!userId) return;

    setLoading(true);
    setError("");

    try {
      const [
        testsResult,
        categoriesResult,
        sharedBranchResult,
        historyResult,
        completedCountResult,
        inProgressCountResult,
      ] = await Promise.all([
          supabase
            .from("exam_tests")
            .select(
              "id, blueprint_id, test_no, title, is_active, is_free, credit_cost, test_type, exam_type, subject_id, category_id, created_at"
            )
            .eq("is_active", true)
            .in("test_type", [
              "blueprint",
              "branch",
            ])
            .order("exam_type", {
              ascending: true,
            })
            .order("test_type", {
              ascending: true,
            })
            .order("test_no", {
              ascending: true,
            })
            .order("created_at", {
              ascending: false,
            }),

          supabase
            .from("test_categories")
            .select(
              "id, name, slug, scope, exam_type, is_active, sort_order"
            )
            .order("sort_order", {
              ascending: true,
            })
            .order("name", {
              ascending: true,
            }),

          supabase.rpc("shared_branch_test_ids", {
            p_exam_type: activeExam,
          }),

          supabase
            .from("test_sessions")
            .select(
              "id, exam_test_id, blueprint_id, exam_type, session_type, subject_id, session_date, status, started_at, completed_at, correct_count, wrong_count, empty_count, net_score, score, time_spent_seconds",
              { count: "exact" }
            )
            .eq("user_id", userId)
            .ilike("exam_type", activeExam)
            .in("session_type", [
              "exam",
              "branch_exam",
            ])
            .order("created_at", {
              ascending: false,
            })
            .range(0, HISTORY_PAGE_SIZE - 1),

          supabase
            .from("test_sessions")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .ilike("exam_type", activeExam)
            .in("session_type", ["exam", "branch_exam"])
            .eq("status", "completed"),

          supabase
            .from("test_sessions")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .ilike("exam_type", activeExam)
            .in("session_type", ["exam", "branch_exam"])
            .eq("status", "in_progress"),
        ]);

      if (testsResult.error) {
        throw testsResult.error;
      }

      if (categoriesResult.error) {
        throw categoriesResult.error;
      }

      if (sharedBranchResult.error) {
        throw sharedBranchResult.error;
      }

      if (historyResult.error) {
        throw historyResult.error;
      }

      if (completedCountResult.error) {
        throw completedCountResult.error;
      }

      if (inProgressCountResult.error) {
        throw inProgressCountResult.error;
      }

      const normalizedCategories: TestCategory[] =
        (categoriesResult.data ?? [])
          .map((item) => {
            const scope = String(
              item.scope ?? ""
            ).trim() as CategoryScope;

            if (
              scope !== "general_exam" &&
              scope !== "branch_exam" &&
              scope !== "branch_test"
            ) {
              return null;
            }

            return {
              id: item.id,
              name: item.name ?? "Kategori",
              slug: item.slug ?? "",
              scope,
              exam_type:
                item.exam_type ?? null,
              is_active:
                Boolean(item.is_active),
              sort_order:
                Number(item.sort_order ?? 0),
            };
          })
          .filter(
            (
              item
            ): item is TestCategory =>
              item !== null
          );

      const availableBranchIds = new Set(
        (sharedBranchResult.data ?? []).map((row: { exam_test_id: string }) => String(row.exam_test_id))
      );
      const normalizedTests: ExamTest[] = (
        testsResult.data ?? []
      )
        .map((item) => {
          const examType = normalizeExamType(
            item.exam_type
          );

          const testType = normalizeTestType(
            item.test_type
          );

          if (!examType || !testType) {
            return null;
          }
          if (testType === "branch" && !availableBranchIds.has(item.id)) {
            return null;
          }
          if (testType === "blueprint" && examType !== activeExam) {
            return null;
          }

          return {
            id: item.id,
            blueprint_id:
              item.blueprint_id ?? null,
            test_no: Number(
              item.test_no ?? 0
            ),
            title:
              item.title ?? "Deneme",
            is_active:
              Boolean(item.is_active),
            is_free:
              Boolean(item.is_free),
            credit_cost:
              Number(
                item.credit_cost ?? 0
              ),
            is_unlocked: false,
            test_type: testType,
            exam_type: testType === "branch" ? activeExam : examType,
            subject_id:
              item.subject_id ?? null,
            category_id:
              item.category_id ?? null,
          };
        })
        .filter(
          (
            item
          ): item is ExamTest =>
            item !== null
        );

      const testIds = normalizedTests.map((test) => test.id);
      let unlockedIds = new Set<string>();

      if (testIds.length > 0) {
        const { data: unlockRows, error: unlockError } = await supabase
          .from("current_catalog_test_unlocks")
          .select("exam_test_id")
          .eq("user_id", userId)
          .in("exam_test_id", testIds);

        if (unlockError) {
          throw unlockError; // Erişim okunamadığında yanlış ücretli kart gösterme.
        } else {
          unlockedIds = new Set(
            (unlockRows ?? []).map((row) => String(row.exam_test_id))
          );
        }
      }

      const testsWithAccess = normalizedTests.map((test) => ({
        ...test,
        is_unlocked: unlockedIds.has(test.id),
      }));

      const completedIds = new Set<string>();
      // Sayfalama, Supabase'in satır sınırından eski çözümlerin düşmesini önler.
      for (let offset = 0; ; offset += 500) {
        const { data, error: completedIdsError } = await supabase
          .from("test_sessions")
          .select("exam_test_id")
          .eq("user_id", userId)
          .ilike("exam_type", activeExam)
          .in("session_type", ["exam", "branch_exam"])
          .eq("status", "completed")
          .order("created_at", { ascending: false })
          .range(offset, offset + 499);

        if (completedIdsError) {
          throw completedIdsError;
        }

        for (const row of data ?? []) {
          if (row.exam_test_id) completedIds.add(String(row.exam_test_id));
        }

        if (!data || data.length < 500) break;
      }

      const normalizedHistory = normalizeHistoryRows(
        (historyResult.data ?? []) as unknown as TestSession[]
      );

      const subjectIds = Array.from(
        new Set([
          ...normalizedTests
            .filter(
              (test) =>
                test.test_type === "branch" && Boolean(test.subject_id)
            )
            .map((test) => test.subject_id as string),
          ...normalizedHistory
            .map((item) => item.subject_id)
            .filter((id): id is string => Boolean(id)),
        ])
      );

      const names: Record<string, string> =
        {};
      const slugs: Record<string, string> = {};

      if (subjectIds.length > 0) {
        const {
          data: subjects,
          error: subjectsError,
        } = await supabase
          .from("subjects")
          .select("id, name, slug")
          .in("id", subjectIds);

        if (subjectsError) {
          throw subjectsError;
        }

        for (const subject of subjects ?? []) {
          names[subject.id] =
            subject.name;
          slugs[subject.id] = typeof subject.slug === "string" ? subject.slug : "";
        }
      }

      setSubjectNames(names);
      setSubjectSlugs(slugs);
      setCategories(normalizedCategories);
      setExamTests(testsWithAccess);
      setHistory(normalizedHistory);
      setHistoryTotal(historyResult.count ?? 0);
      setHistoryOffset(historyResult.data?.length ?? 0);
      setHistoryLoadError("");
      setCompletedTestIds(completedIds);
      setSessionCounts({
        completed: completedCountResult.count ?? 0,
        inProgress: inProgressCountResult.count ?? 0,
      });
    } catch (err) {
      console.error(
        "Denemeler yüklenemedi:",
        err
      );

      setExamTests([]); // Hatalı yüklemede eski erişim kartlarını kullanma.
      setHistory([]);
      setHistoryTotal(0);
      setHistoryOffset(0);
      setHistoryLoadError("");
      setCompletedTestIds(new Set());
      setSessionCounts({ completed: 0, inProgress: 0 });
      setError(
        err instanceof Error
          ? err.message
          : "Denemeler yüklenirken bir hata oluştu."
      );
    } finally {
      setLoading(false);
    }
  }, [userId, activeExam]);

  const loadMoreHistory = async () => {
    if (!userId || historyLoadingMore || historyOffset >= historyTotal) {
      return;
    }

    setHistoryLoadingMore(true);
    setHistoryLoadError("");
    try {
      const { data, error: historyError } = await supabase
        .from("test_sessions")
        .select(
          "id, exam_test_id, blueprint_id, exam_type, session_type, subject_id, session_date, status, started_at, completed_at, correct_count, wrong_count, empty_count, net_score, score, time_spent_seconds"
        )
        .eq("user_id", userId)
        .ilike("exam_type", activeExam)
        .in("session_type", ["exam", "branch_exam"])
        .order("created_at", { ascending: false })
        .range(historyOffset, historyOffset + HISTORY_PAGE_SIZE - 1);

      if (historyError) throw historyError;

      const older = normalizeHistoryRows(
        (data ?? []) as unknown as TestSession[]
      );

      const missingSubjectIds = Array.from(
        new Set(
          older
            .map((item) => item.subject_id)
            .filter((id): id is string => id !== null && !subjectNames[id])
        )
      );
      if (missingSubjectIds.length > 0) {
        const { data: subjects, error: subjectsError } = await supabase
          .from("subjects")
          .select("id, name")
          .in("id", missingSubjectIds);
        if (subjectsError) throw subjectsError;
        setSubjectNames((current) => ({
          ...current,
          ...Object.fromEntries(
            (subjects ?? []).map((subject) => [subject.id, subject.name])
          ),
        }));
      }

      setHistory((current) => {
        const known = new Set(current.map((item) => item.id));
        return [...current, ...older.filter((item) => !known.has(item.id))];
      });
      setHistoryOffset((current) => current + (data?.length ?? 0));
    } catch (error: unknown) {
      setHistoryLoadError(
        error instanceof Error ? error.message : "Eski sonuçlar yüklenemedi."
      );
    } finally {
      setHistoryLoadingMore(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;

    if (!userId) {
      router.push("/sign-in");
      return;
    }

    void loadData();
  }, [authLoading, userId, router, accessRevision, loadData]);

  useEffect(() => {
    if (authLoading || loading || typeof window === "undefined") {
      return;
    }

    const targetId = window.location.hash.replace(/^#/, "");

    const isKnownTarget =
      targetId === `${activeExam}-genel-denemeler` ||
      targetId === `${activeExam}-brans-denemeleri`;

    if (!isKnownTarget) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(targetId);

      target?.scrollIntoView({
        behavior: "auto",
        block: "start",
      });
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [activeExam, authLoading, loading]);

  const startExam = async (
    examTest: ExamTest
  ) => {
    if (!user) {
      router.push("/sign-in");
      return;
    }

    setStartingTestId(examTest.id);
    setError("");

    try {
      const {
        data: sessionData,
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) {
        throw sessionError;
      }

      const accessToken =
        sessionData.session?.access_token;

      if (!accessToken) {
        throw new Error(
          "Oturumunuz sona ermiş. Lütfen tekrar giriş yapın."
        );
      }

      const endpoint =
        "/api/exam-tests/start";

      const body = {
        exam_test_id: examTest.id,
      };

      const response = await fetch(
        endpoint,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
            Authorization:
              `Bearer ${accessToken}`,
          },
          body: JSON.stringify(body),
        }
      );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error ??
            "Deneme başlatılamadı."
        );
      }

      if (!result?.session_id) {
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
      setStartingTestId(null);
    }
  };

  const categoryMap = useMemo(() => {
    const map = new Map<
      string,
      TestCategory
    >();

    for (const category of categories) {
      map.set(category.id, category);
    }

    return map;
  }, [categories]);

  const groupedTests = useMemo(() => {
    type CategoryGroup = {
      category: TestCategory | null;
      tests: ExamTest[];
    };

    type BranchGroup = {
      subjectId: string;
      subjectName: string;
      categories: CategoryGroup[];
    };

    const grouped: Record<
      ExamType,
      {
        general: CategoryGroup[];
        branch: BranchGroup[];
      }
    > = {
      dkab: {
        general: [],
        branch: [],
      },
      dhbt: {
        general: [],
        branch: [],
      },
      mbsts: {
        general: [],
        branch: [],
      },
    };

    for (const exam of EXAM_ORDER) {
      const allowedBranchSlugs = new Set(
        examBranches(exam).map((branch) => branch.slug)
      );
      const testsForExam =
        examTests.filter(
          (test) =>
            test.exam_type === exam
        );

      const generalTests =
        testsForExam.filter(
          (test) => {
            if (
              test.test_type !==
              "blueprint"
            ) {
              return false;
            }

            if (!test.category_id) {
              return true;
            }

            return (
              categoryMap.get(
                test.category_id
              )?.scope ===
              "general_exam"
            );
          }
        );

      const generalCategoryIds =
        Array.from(
          new Set(
            generalTests.map(
              (test) =>
                test.category_id ??
                "__legacy__"
            )
          )
        );

      grouped[exam].general =
        generalCategoryIds
          .map((categoryId) => {
            const category =
              categoryId ===
              "__legacy__"
                ? null
                : categoryMap.get(
                    categoryId
                  ) ?? null;

            const tests =
              generalTests
                .filter(
                  (test) =>
                    (
                      test.category_id ??
                      "__legacy__"
                    ) === categoryId
                )
                .sort(
                  (a, b) =>
                    a.test_no -
                    b.test_no
                );

            return {
              category,
              tests,
            };
          })
          .sort((a, b) => {
            const aOrder =
              a.category?.sort_order ??
              9999;
            const bOrder =
              b.category?.sort_order ??
              9999;

            return (
              aOrder - bOrder ||
              (
                a.category?.name ??
                "Diğer"
              ).localeCompare(
                b.category?.name ??
                  "Diğer",
                "tr"
              )
            );
          });

      const branchTests =
        testsForExam.filter(
          (test) => {
            if (
              test.test_type !==
              "branch"
            ) {
              return false;
            }

            if (
              !test.subject_id ||
              !allowedBranchSlugs.has(subjectSlugs[test.subject_id])
            ) {
              return false;
            }

            if (!test.category_id) {
              return true;
            }

            return (
              categoryMap.get(
                test.category_id
              )?.scope ===
              "branch_exam"
            );
          }
        );

      const subjectIds =
        Array.from(
          new Set(
            branchTests
              .map(
                (test) =>
                  test.subject_id
              )
              .filter(
                (
                  id
                ): id is string =>
                  Boolean(id)
              )
          )
        );

      grouped[exam].branch =
        subjectIds
          .map((subjectId) => {
            const subjectTests =
              branchTests.filter(
                (test) =>
                  test.subject_id ===
                  subjectId
              );

            const categoryIds =
              Array.from(
                new Set(
                  subjectTests.map(
                    (test) =>
                      test.category_id ??
                      "__legacy__"
                  )
                )
              );

            const categoryGroups =
              categoryIds
                .map(
                  (categoryId) => {
                    const category =
                      categoryId ===
                      "__legacy__"
                        ? null
                        : categoryMap.get(
                            categoryId
                          ) ?? null;

                    const tests =
                      subjectTests
                        .filter(
                          (test) =>
                            (
                              test.category_id ??
                              "__legacy__"
                            ) ===
                            categoryId
                        )
                        .sort(
                          (a, b) =>
                            a.test_no -
                            b.test_no
                        );

                    return {
                      category,
                      tests,
                    };
                  }
                )
                .sort((a, b) => {
                  const aOrder =
                    a.category
                      ?.sort_order ??
                    9999;
                  const bOrder =
                    b.category
                      ?.sort_order ??
                    9999;

                  return (
                    aOrder -
                      bOrder ||
                    (
                      a.category
                        ?.name ??
                      "Diğer"
                    ).localeCompare(
                      b.category
                        ?.name ??
                        "Diğer",
                      "tr"
                    )
                  );
                });

            return {
              subjectId,
              subjectName:
                subjectNames[
                  subjectId
                ] ?? "Branş",
              categories:
                categoryGroups,
            };
          })
          .sort((a, b) =>
            a.subjectName.localeCompare(
              b.subjectName,
              "tr"
            )
          );
    }

    return grouped;
  }, [
    examTests,
    categoryMap,
    subjectNames,
    subjectSlugs,
  ]);

  if (authLoading || loading) {
    return <DenemelerLoadingSkeleton />;
  }

  if (!user) {
    return null;
  }

  const generalGroups = groupedTests[activeExam].general;
  const branchGroups = groupedTests[activeExam].branch;

  const generalCount = generalGroups.reduce(
    (sum, group) => sum + group.tests.length,
    0
  );

  const branchCount = branchGroups.reduce(
    (sum, subject) =>
      sum +
      subject.categories.reduce(
        (categorySum, category) => categorySum + category.tests.length,
        0
      ),
    0
  );

  const activeStyles = ACCENT_CLASSES[EXAM_META[activeExam].accent];

  const handleBack = () => {
    if (
      typeof window !== "undefined" &&
      window.history.length > 1
    ) {
      router.back();
      return;
    }

    router.push("/panel/kesfet");
  };

  return (
    <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
      <div className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6 sm:pb-10 lg:px-8">
        <header>
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Geri"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-sm transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
            >
              <ArrowLeft
                size={18}
                strokeWidth={1.9}
              />
            </button>

            <div className="min-w-0 pt-0.5">
              <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
                Denemeler
              </h1>

              <p className="mt-1 text-[13px] font-medium text-[var(--ts-text-secondary)]">
                {formatExamDisplayName(activeExam)} · Genel ve branş denemeleri
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <span className="inline-flex h-8 items-center rounded-full bg-[#EBF3FA] px-3 text-[11px] font-semibold text-[#063A70] dark:bg-[#1657C8]/15 dark:text-[#8EB4FF]">
              {sessionCounts.completed} tamamlanan oturum
            </span>

            <span className="inline-flex h-8 items-center rounded-full bg-[#EBF3FA] px-3 text-[11px] font-semibold text-[#063A70] dark:bg-[#1657C8]/15 dark:text-[#8EB4FF]">
              {sessionCounts.inProgress} devam eden oturum
            </span>
          </div>

          {error ? (
            <div className="mt-4 rounded-xl border border-red-200/80 bg-red-50 px-3.5 py-3 text-[12px] font-medium text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </div>
          ) : null}
        </header>

        <section
          id={`${activeExam}-genel-denemeler`}
          className="mt-6 scroll-mt-24"
        >
          <SectionHeading
            title="Genel Denemeler"
            description="Tam kapsamlı sınav provanı seç."
            count={generalCount}
          />

          {generalCount === 0 ? (
            <CompactEmptyState message="Henüz yayınlanmış genel deneme bulunmuyor." />
          ) : (
            <div className="mt-3 space-y-5">
              {generalGroups.map((group) => {
                const categoryName = group.category?.name ?? "Diğer";

                return (
                  <div
                    key={group.category?.id ?? "legacy-general"}
                    className="space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3 px-0.5">
                      <h3 className="text-[13px] font-bold text-slate-700 dark:text-slate-200">
                        {categoryName}
                      </h3>

                      <span className="text-[11px] font-medium text-slate-400">
                        {group.tests.length} deneme
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {group.tests.map((test) => (
                        <TestCard
                          key={test.id}
                          test={test}
                          branch={false}
                          styles={activeStyles}
                          starting={startingTestId === test.id}
                          previouslyCompleted={completedTestIds.has(test.id)}
                          subjectName=""
                          contextLabel={`Deneme ${test.test_no}`}
                          onStart={startExam}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section
          id={`${activeExam}-brans-denemeleri`}
          className="mt-7 scroll-mt-24"
        >
          <SectionHeading
            title="Branş Denemeleri"
            description="Branşını ve çalışma seviyeni seç."
            count={branchCount}
          />

          {branchCount === 0 ? (
            <CompactEmptyState message="Henüz yayınlanmış branş denemesi bulunmuyor." />
          ) : (
            <div className="mt-3 space-y-6">
              {branchGroups.map((subjectGroup) => {
                const subjectDisplayName = canonicalSubjectDisplayName(
                  subjectGroup.subjectName
                );

                const subjectTotal = subjectGroup.categories.reduce(
                  (sum, category) => sum + category.tests.length,
                  0
                );

                const singleCategory =
                  subjectGroup.categories.length === 1
                    ? subjectGroup.categories[0]
                    : null;

                const singleCategoryName =
                  singleCategory?.category?.name ?? "Diğer";

                return (
                  <section
                    key={subjectGroup.subjectId}
                    className="space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3 px-0.5">
                      <h3 className="min-w-0 truncate text-[14px] font-bold text-slate-800 dark:text-slate-100">
                        {subjectDisplayName}
                      </h3>

                      <span className="shrink-0 rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-500 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300">
                        {singleCategory
                          ? `${singleCategoryName} · ${subjectTotal} deneme`
                          : `${subjectTotal} deneme`}
                      </span>
                    </div>

                    <div className="space-y-4">
                      {subjectGroup.categories.map((categoryGroup) => {
                        const categoryName =
                          categoryGroup.category?.name ?? "Diğer";

                        return (
                          <div
                            key={
                              categoryGroup.category?.id ??
                              `${subjectGroup.subjectId}-legacy`
                            }
                            className="space-y-2.5"
                          >
                            {!singleCategory ? (
                              <div className="flex items-center justify-between gap-3 px-0.5">
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {categoryName}
                                </span>

                                <span className="text-[10px] font-medium text-slate-400">
                                  {categoryGroup.tests.length} deneme
                                </span>
                              </div>
                            ) : null}

                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                              {categoryGroup.tests.map((test) => (
                                <TestCard
                                  key={test.id}
                                  test={test}
                                  branch
                                  styles={activeStyles}
                                  starting={startingTestId === test.id}
                                  previouslyCompleted={completedTestIds.has(test.id)}
                                  subjectName={subjectDisplayName}
                                  contextLabel={categoryName}
                                  onStart={startExam}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1657C8] dark:text-[#8EB4FF]">
            Performansın
          </p>

          {history.length === 0 ? (
            <div className="mt-2">
              <CompactEmptyState message="Henüz deneme çözmedin. İlk denemeni yukarıdan seçebilirsin." />
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setHistoryOpen((open) => !open)}
                aria-expanded={historyOpen}
                aria-controls="recent-exams-list"
                className="mt-2 flex w-full items-center justify-between gap-4 rounded-2xl border border-slate-100/90 bg-white px-4 py-3.5 text-left shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:border-[#1657C8]/20 hover:bg-slate-50/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1657C8]/20 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-white/[0.03]"
              >
                <div className="min-w-0">
                  <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-[var(--ts-text)]">
                    Son denemelerin
                  </h2>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                    {history.length} / {historyTotal} sonuç gösteriliyor
                  </p>
                </div>

                <ChevronDown
                  size={18}
                  strokeWidth={1.9}
                  className={[
                    "shrink-0 text-slate-400 transition-transform duration-200",
                    historyOpen ? "rotate-180" : "rotate-0",
                  ].join(" ")}
                />
              </button>

              {historyOpen ? (
                <div
                  id="recent-exams-list"
                  className="mt-2 overflow-hidden rounded-2xl border border-slate-100/90 bg-white shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
                >
                  <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {history.map((item) => {
                      const completed = item.status === "completed";
                      const rawNet = Number(item.net_score ?? 0);
                      const displayNet = Math.max(
                        0,
                        Number.isFinite(rawNet) ? rawNet : 0
                      ).toFixed(2);
                      const needsReview =
                        completed && Number.isFinite(rawNet) && rawNet < 0;
                      const isBranch = item.session_type === "branch_exam";
                      const duration = formatDuration(
                        getSessionDurationSeconds(item)
                      );
                      const branchSubject =
                        isBranch && item.subject_id
                          ? canonicalSubjectDisplayName(subjectNames[item.subject_id] ?? "")
                          : "";

                      return (
                        <div
                          key={item.id}
                          className="px-4 py-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.02] sm:px-5"
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF3FA] text-[#1657C8] dark:bg-[#1657C8]/15 dark:text-[#8EB4FF]">
                              {isBranch ? (
                                <Target size={18} strokeWidth={1.75} />
                              ) : (
                                <FileText size={18} strokeWidth={1.75} />
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="min-w-0 truncate text-[13px] font-bold text-[var(--ts-text)]">
                                  {formatExamDisplayName(item.exam_type)} {isBranch ? "Branş Denemesi" : "Genel Deneme"}
                                </h3>

                                <span
                                  className={[
                                    "rounded-full px-2 py-0.5 text-[9px] font-semibold",
                                    completed
                                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                                      : "bg-slate-100 text-slate-600 dark:bg-white/[0.05] dark:text-slate-300",
                                  ].join(" ")}
                                >
                                  {completed ? "Tamamlandı" : "Devam ediyor"}
                                </span>
                              </div>

                              {branchSubject ? (
                                <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                  {branchSubject}
                                </p>
                              ) : null}

                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                                <span className="inline-flex items-center gap-1.5">
                                  <CalendarDays size={12} />
                                  {item.session_date
                                    ? new Date(item.session_date).toLocaleDateString(
                                        "tr-TR"
                                      )
                                    : "—"}
                                </span>

                                <span className="inline-flex items-center gap-1.5 tabular-nums">
                                  <Clock3 size={12} />
                                  {duration}
                                </span>

                                {completed ? (
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                                    Net: {displayNet}
                                    {needsReview ? (
                                      <span className="rounded-full border border-[#1657C8]/20 bg-[#1657C8]/8 px-1.5 py-0.5 text-[9px] font-bold text-[#123E82] dark:text-[#8EB4FF]">
                                        İncele
                                      </span>
                                    ) : null}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-3 pl-12">
                            {completed ? (
                              <div className="flex items-center gap-2 text-[10px] font-semibold">
                                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                                  {item.correct_count ?? 0} D
                                </span>

                                <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-1 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                                  {item.wrong_count ?? 0} Y
                                </span>
                              </div>
                            ) : (
                              <span />
                            )}

                            <Link
                              href={`/panel/denemeler/${item.id}`}
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 text-[11px] font-semibold text-[#063A70] transition-colors hover:border-[#1657C8]/35 hover:text-[#1657C8] dark:border-white/[0.08] dark:bg-slate-950 dark:text-[#8EB4FF]"
                            >
                              {completed ? "Sonucu Gör" : "Devam Et"}
                              <ArrowRight size={13} />
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {historyOffset < historyTotal ? (
                    <div className="border-t border-slate-100 px-4 py-3 dark:border-white/[0.06] sm:px-5">
                      <button
                        type="button"
                        onClick={() => void loadMoreHistory()}
                        disabled={historyLoadingMore}
                        className="w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-[11px] font-semibold text-[#063A70] transition-colors hover:border-[#1657C8]/35 hover:text-[#1657C8] disabled:opacity-50 dark:border-white/[0.08] dark:bg-slate-950 dark:text-[#8EB4FF]"
                      >
                        {historyLoadingMore ? "Yükleniyor…" : "Daha eski sonuçları göster"}
                      </button>
                    </div>
                  ) : null}
                  {historyLoadError ? (
                    <p role="alert" className="px-4 py-2 text-[11px] text-rose-600 dark:text-rose-400">
                      {historyLoadError}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function DenemelerLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--ts-bg)] px-4 pb-28 pt-5 sm:px-6 sm:pb-10 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="h-7 w-28 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]" />
        <div className="mt-2 h-4 w-60 rounded-md bg-slate-200/50 dark:bg-white/[0.04]" />

        <div className="mt-3 flex gap-2">
          <div className="h-8 w-28 rounded-full bg-slate-200/55 dark:bg-white/[0.05]" />
          <div className="h-8 w-32 rounded-full bg-slate-200/55 dark:bg-white/[0.05]" />
        </div>

        <div className="mt-7 h-5 w-36 rounded-md bg-slate-200/60 dark:bg-white/[0.05]" />
        <div className="mt-3 h-20 rounded-2xl border border-slate-100 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]" />

        <div className="mt-7 h-5 w-40 rounded-md bg-slate-200/60 dark:bg-white/[0.05]" />
        <div className="mt-3 space-y-3">
          {[0, 1].map((item) => (
            <div
              key={item}
              className="h-32 rounded-2xl border border-slate-100 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function SectionHeading({
  title,
  description,
  count,
}: {
  title: string;
  description: string;
  count: number;
}) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-[18px] font-extrabold tracking-[-0.025em] text-[var(--ts-text)]">
          {title}
        </h2>

        <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
          {description}
        </p>
      </div>

      <span className="shrink-0 rounded-full bg-[#EBF3FA] px-2.5 py-1 text-[10px] font-semibold text-[#063A70] dark:bg-[#1657C8]/15 dark:text-[#8EB4FF]">
        {count} deneme
      </span>
    </div>
  );
}

function CompactEmptyState({ message }: { message: string }) {
  return (
    <div className="mt-3 flex min-h-20 items-center gap-3 rounded-2xl border border-slate-100/90 bg-white px-4 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EBF3FA] text-[#1657C8] dark:bg-[#1657C8]/15 dark:text-[#8EB4FF]">
        <FileText size={17} strokeWidth={1.7} />
      </div>

      <p className="text-[13px] font-medium leading-5 text-[var(--ts-text-secondary)]">
        {message}
      </p>
    </div>
  );
}

function AccessBadge({ test }: { test: ExamTest }) {
  if (test.is_free) {
    return (
      <span className="rounded-lg border border-emerald-200/80 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
        Ücretsiz
      </span>
    );
  }

  if (test.is_unlocked) {
    return (
      <span className="rounded-lg border border-sky-200/80 bg-sky-50 px-2 py-1 text-[10px] font-semibold text-sky-700 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-300">
        Açıldı
      </span>
    );
  }

  return (
    <span className="rounded-lg border border-amber-200/80 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
      {test.credit_cost} Kredi
    </span>
  );
}

function TestCard({
  test,
  branch,
  styles,
  starting,
  previouslyCompleted,
  subjectName,
  contextLabel,
  onStart,
}: {
  test: ExamTest;
  branch: boolean;
  styles: AccentStyle;
  starting: boolean;
  previouslyCompleted: boolean;
  subjectName: string;
  contextLabel: string;
  onStart: (test: ExamTest) => void;
}) {
  const buttonLabel = previouslyCompleted ? "Tekrar Çöz" : "Başla";

  return (
    <article className="rounded-2xl border border-slate-100/90 bg-white p-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={[
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              branch
                ? "bg-[#EBF3FA] text-[#1657C8] dark:bg-[#1657C8]/15 dark:text-[#8EB4FF]"
                : styles.icon,
            ].join(" ")}
          >
            {branch ? (
              <Target size={17} strokeWidth={1.75} />
            ) : (
              <FileText size={17} strokeWidth={1.75} />
            )}
          </div>

          <h3 className="line-clamp-1 min-w-0 text-[14px] font-bold leading-5 text-[var(--ts-text)]">
            {test.title}
          </h3>
        </div>

        <span className="max-w-[42%] shrink-0 truncate rounded-lg bg-slate-100 px-2 py-1 text-[9px] font-semibold text-slate-500 dark:bg-white/[0.05] dark:text-slate-300">
          {contextLabel}
        </span>
      </div>

      <p className="mt-1.5 line-clamp-1 pl-[46px] text-[11px] leading-4 text-[var(--ts-text-secondary)]">
        {branch
          ? `${subjectName} odaklı branş denemesi.`
          : "Tam kapsamlı sınav simülasyonu."}
      </p>

      <div className="mt-2 flex items-center justify-between gap-3 pl-[46px]">
        <AccessBadge test={test} />

        <button
          type="button"
          disabled={starting}
          onClick={() => onStart(test)}
          className={[
            "inline-flex h-9 min-w-[104px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-[11px] font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
            styles.button,
          ].join(" ")}
        >
          {starting ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              Hazırlanıyor
            </>
          ) : (
            <>
              {buttonLabel}
              <ArrowRight size={13} />
            </>
          )}
        </button>
      </div>
    </article>
  );
}
