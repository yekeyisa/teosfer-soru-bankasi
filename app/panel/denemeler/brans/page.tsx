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
  BookMarked,
  BookOpen,
  Brain,
  ChevronRight,
  CircleAlert,
  Compass,
  Globe2,
  GraduationCap,
  Landmark,
  Layers3,
  LibraryBig,
  Lightbulb,
  Network,
  Route,
  Scale,
  ScrollText,
  Shield,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import {
  examBranchDisplayName,
  examBranches,
} from "@/lib/exams";

type ExamType =
  | "DKAB"
  | "DHBT"
  | "MBSTS";

type BranchExamTest = {
  id: string;
  subject_id: string;
  category_id: string | null;
};

type SubjectRow = {
  id: string;
  name: string;
};

type BranchCardData = {
  slug: string;
  name: string;
  testCount: number;
  categoryCount: number;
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

function getBranchIcon(
  branch: Pick<
    BranchCardData,
    "slug" | "name"
  >
): LucideIcon {
  const key = `${branch.slug} ${branch.name}`
    .trim()
    .toLocaleLowerCase("tr-TR");

  if (
    key.includes("fıkıh") ||
    key.includes("fikih") ||
    key.includes("islam-hukuku") ||
    key.includes("islam hukuku")
  ) {
    return Scale;
  }

  if (key.includes("hadis")) {
    return ScrollText;
  }

  if (
    key.includes("tefsir")
  ) {
    return BookOpen;
  }

  if (
    key.includes("kur'an") ||
    key.includes("kuran") ||
    key.includes("tecvid")
  ) {
    return BookMarked;
  }

  if (
    key.includes("kelam") ||
    key.includes("akaid")
  ) {
    return Shield;
  }

  if (
    key.includes("mezhep")
  ) {
    return Network;
  }

  if (
    key.includes("siyer")
  ) {
    return Route;
  }

  if (
    key.includes("din eğitimi") ||
    key.includes("din-egitimi") ||
    key.includes("din egitimi")
  ) {
    return GraduationCap;
  }

  if (
    key.includes("din psikolojisi") ||
    key.includes("din-psikolojisi")
  ) {
    return Brain;
  }

  if (
    key.includes("din sosyolojisi") ||
    key.includes("din-sosyolojisi")
  ) {
    return Users;
  }

  if (
    key.includes("dinler tarihi") ||
    key.includes("dinler-tarihi")
  ) {
    return Globe2;
  }

  if (
    key.includes("islam tarihi") ||
    key.includes("islam-tarihi") ||
    key.includes("kültür medeniyet") ||
    key.includes("kultur-medeniyet")
  ) {
    return Landmark;
  }

  if (
    key.includes("din felsefesi") ||
    key.includes("din-felsefesi")
  ) {
    return Compass;
  }

  if (
    key.includes("islam felsefesi") ||
    key.includes("islam-felsefesi")
  ) {
    return Lightbulb;
  }

  return LibraryBig;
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

      <div className="mt-6 space-y-2.5 sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0">
        {Array.from({
          length: 8,
        }).map((_, index) => (
          <div
            key={index}
            className="h-[76px] rounded-[16px] border border-slate-100/90 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
          />
        ))}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="mt-5 flex min-h-[96px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-4 py-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
        <Layers3
          size={19}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0">
        <h2 className="text-[14px] font-bold text-[var(--ts-text)]">
          Branş bulunamadı
        </h2>

        <p className="mt-1 text-[12px] leading-5 text-[var(--ts-text-secondary)]">
          Bu sınav için tanımlanan branşlar burada görünecek.
        </p>
      </div>
    </div>
  );
}

function BranchCard({
  branch,
}: {
  branch: BranchCardData;
}) {
  const hasTests =
    branch.testCount > 0;

  const BranchIcon =
    getBranchIcon(branch);

  const content = (
    <>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
        <BranchIcon
          size={19}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
          {branch.name}
        </h2>

        <p className="mt-1 text-[12px] leading-[1.4] text-[var(--ts-text-secondary)]">
          {hasTests
            ? `${branch.testCount} deneme · ${branch.categoryCount} tür`
            : "Henüz deneme eklenmedi"}
        </p>
      </div>

      {hasTests ? (
        <ChevronRight
          size={17}
          strokeWidth={1.9}
          aria-hidden="true"
          className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5 dark:text-slate-500"
        />
      ) : (
        <span className="shrink-0 rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-500 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-400">
          Yakında
        </span>
      )}
    </>
  );

  if (!hasTests) {
    return (
      <div
        aria-disabled="true"
        className="flex min-h-[76px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-3 opacity-70 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
      >
        {content}
      </div>
    );
  }

  return (
    <Link
      href={`/panel/denemeler/brans/${encodeURIComponent(
        branch.slug
      )}`}
      className="group flex min-h-[76px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)] dark:hover:bg-[var(--ts-surface-soft)]"
    >
      {content}
    </Link>
  );
}

export default function BranchExamsPage() {
  const router =
    useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [tests, setTests] =
    useState<BranchExamTest[]>([]);

  const [subjects, setSubjects] =
    useState<SubjectRow[]>([]);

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
              "id, subject_id, category_id, exam_type, test_type, is_active"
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
              "exam_type",
              activeExam.toLowerCase()
            ),

          supabase
            .from("test_categories")
            .select(
              "id, scope, exam_type, is_active"
            )
            .eq(
              "scope",
              "branch_exam"
            )
            .eq(
              "is_active",
              true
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

        /*
         * exam_tests.test_type = "branch" değeri hem Branş Denemeleri
         * hem de Branş Testleri tarafından kullanılabilir.
         *
         * Bu ekran yalnız branch_exam kategorilerine ait denemeleri
         * göstermelidir; ayrım test_categories.scope üzerinden yapılır.
         */
        const branchExamCategoryIds =
          new Set<string>();

        for (
          const category of
            categoriesResult.data ?? []
        ) {
          const scope =
            String(
              category.scope ?? ""
            ).trim();

          if (
            scope !==
            "branch_exam"
          ) {
            continue;
          }

          const categoryExam =
            normalizeExamType(
              category.exam_type
            );

          if (
            category.exam_type &&
            categoryExam !==
              activeExam
          ) {
            continue;
          }

          branchExamCategoryIds.add(
            String(
              category.id
            )
          );
        }

        const normalizedTests: BranchExamTest[] =
          [];

        for (
          const item of
            testsResult.data ?? []
        ) {
          if (
            !item.subject_id ||
            !item.category_id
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

          normalizedTests.push({
            id: String(
              item.id
            ),
            subject_id:
              String(
                item.subject_id
              ),
            category_id:
              categoryId,
          });
        }

        const subjectIds =
          Array.from(
            new Set(
              normalizedTests.map(
                (test) =>
                  test.subject_id
              )
            )
          );

        const normalizedSubjects: SubjectRow[] =
          [];

        if (
          subjectIds.length > 0
        ) {
          const subjectsResult =
            await supabase
              .from("subjects")
              .select(
                "id, name"
              )
              .in(
                "id",
                subjectIds
              );

          if (
            subjectsResult.error
          ) {
            throw subjectsResult.error;
          }

          for (
            const subject of
              subjectsResult.data ??
              []
          ) {
            normalizedSubjects.push({
              id: String(
                subject.id
              ),
              name:
                subject.name ??
                "Branş",
            });
          }
        }

        setTests(
          normalizedTests
        );

        setSubjects(
          normalizedSubjects
        );
      } catch (err) {
        console.error(
          "Branş denemeleri yüklenemedi:",
          err
        );

        setTests([]);
        setSubjects([]);

        setError(
          err instanceof Error
            ? err.message
            : "Branş denemeleri yüklenirken bir hata oluştu."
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

  const branchCards =
    useMemo(() => {
      const configuredBranches =
        examBranches(
          activeExam
        );

      return configuredBranches.map(
        (branch) => {
          const matchingSubjectIds =
            subjects
              .filter(
                (subject) =>
                  examBranchDisplayName(
                    activeExam,
                    subject.name,
                    ""
                  ) ===
                  branch.name
              )
              .map(
                (subject) =>
                  subject.id
              );

          const branchTests =
            tests.filter(
              (test) =>
                matchingSubjectIds.includes(
                  test.subject_id
                )
            );

          const categoryCount =
            new Set(
              branchTests
                .map(
                  (test) =>
                    test.category_id
                )
                .filter(
                  (
                    id
                  ): id is string =>
                    Boolean(id)
                )
            ).size;

          return {
            slug:
              branch.slug,
            name:
              branch.name,
            testCount:
              branchTests.length,
            categoryCount,
          };
        }
      );
    }, [
      activeExam,
      subjects,
      tests,
    ]);

  const totalTestCount =
    tests.length;

  const handleBack =
    () => {
      router.push(
        "/panel/kesfet"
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
              Branş Denemeleri
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {examDisplayName(
                activeExam
              )}{" "}
              · Çalışmak istediğin branşı seç.
            </p>
          </div>

          <div className="hidden min-w-0 flex-1 items-center pt-0.5 md:flex">
            <p className="text-[13px] font-medium leading-5 text-[var(--ts-text-secondary)]">
              {examDisplayName(
                activeExam
              )}{" "}
              · Çalışmak istediğin branşı seç.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 px-1">
          <h2 className="text-[14px] font-bold tracking-[-0.01em] text-[#40566F] dark:text-slate-300">
            Branşlar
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

      {branchCards.length ===
      0 ? (
        <EmptyState />
      ) : (
        <section
          aria-label="Branş denemeleri"
          className="mt-2.5"
        >
          <div className="space-y-2.5 sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0">
            {branchCards.map(
              (branch) => (
                <BranchCard
                  key={
                    branch.slug
                  }
                  branch={
                    branch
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