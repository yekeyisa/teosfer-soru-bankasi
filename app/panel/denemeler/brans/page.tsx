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
  MessageSquareQuote,
  Network,
  Route,
  Scale,
  ScrollText,
  Shield,
  Users,
} from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { getSharedBranchTestIds } from "@/lib/catalogUserCache";
import { getActiveCatalogCategories } from "@/lib/catalogStaticCache";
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

function BranchIcon({
  branch,
}: {
  branch: Pick<
    BranchCardData,
    "slug" | "name"
  >;
}) {
  const key = `${branch.slug} ${branch.name}`
    .trim()
    .toLocaleLowerCase("tr-TR");

  const iconProps = {
    size: 19,
    strokeWidth: 1.75,
    "aria-hidden": true as const,
  };

  if (
    key.includes("fıkıh") ||
    key.includes("fikih") ||
    key.includes("islam-hukuku") ||
    key.includes("islam hukuku")
  ) {
    return <Scale {...iconProps} />;
  }

  if (key.includes("hadis")) {
    return <ScrollText {...iconProps} />;
  }

  if (key.includes("tefsir")) {
    return <BookOpen {...iconProps} />;
  }

  if (
    key.includes("kur'an") ||
    key.includes("kuran") ||
    key.includes("tecvid")
  ) {
    return <BookMarked {...iconProps} />;
  }

  if (
    key.includes("kelam") ||
    key.includes("akaid")
  ) {
    return <Shield {...iconProps} />;
  }

  if (key.includes("mezhep")) {
    return <Network {...iconProps} />;
  }

  if (key.includes("siyer")) {
    return <Route {...iconProps} />;
  }

  if (key.includes("hitabet")) {
    return <MessageSquareQuote {...iconProps} />;
  }

  if (
    key.includes("din eğitimi") ||
    key.includes("din-egitimi") ||
    key.includes("din egitimi")
  ) {
    return <GraduationCap {...iconProps} />;
  }

  if (
    key.includes("din psikolojisi") ||
    key.includes("din-psikolojisi")
  ) {
    return <Brain {...iconProps} />;
  }

  if (
    key.includes("din sosyolojisi") ||
    key.includes("din-sosyolojisi")
  ) {
    return <Users {...iconProps} />;
  }

  if (
    key.includes("dinler tarihi") ||
    key.includes("dinler-tarihi")
  ) {
    return <Globe2 {...iconProps} />;
  }

  if (
    key.includes("islam tarihi") ||
    key.includes("islam-tarihi") ||
    key.includes("kültür medeniyet") ||
    key.includes("kultur-medeniyet")
  ) {
    return <Landmark {...iconProps} />;
  }

  if (
    key.includes("din felsefesi") ||
    key.includes("din-felsefesi")
  ) {
    return <Compass {...iconProps} />;
  }

  if (
    key.includes("islam felsefesi") ||
    key.includes("islam-felsefesi")
  ) {
    return <Lightbulb {...iconProps} />;
  }

  return <LibraryBig {...iconProps} />;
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
  const slug = branch.slug.toLocaleLowerCase("tr-TR");
  const iconTone =
    /tefsir|fikih|hitabet|siyer|din-sosyolojisi/.test(slug)
      ? "bg-[#E4F6F3] text-[#188C87] dark:bg-[#173C42] dark:text-[#72DCD2]"
      : /hadis|mezhep|dinler-tarihi|din-psikolojisi/.test(slug)
        ? "bg-[#E4F3FB] text-[#277DA8] dark:bg-[#1C425C] dark:text-[#91D7F1]"
        : "bg-[#E8F1FF] text-[#316EBD] dark:bg-[#1B3557] dark:text-[#8EBBFF]";

  const content = (
    <>
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${iconTone}`}>
        <BranchIcon branch={branch} />
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)] dark:text-[#F3F7FD]">
          {branch.name}
        </h2>

        <p className="mt-1 text-[12px] leading-[1.4] text-[var(--ts-text-secondary)] dark:text-[#B6C6D8]">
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
          className="shrink-0 text-[#547996] transition-transform group-hover:translate-x-0.5 dark:text-[#86A9C9]"
        />
      ) : (
        <span className="shrink-0 rounded-lg border border-[#B9CADA] bg-[#EDF4F9] px-2 py-1 text-[10px] font-semibold text-[#48637E] dark:border-[#355270] dark:bg-[#20354B] dark:text-[#B5D5F0]">
          Yakında
        </span>
      )}
    </>
  );

  if (!hasTests) {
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
      href={`/panel/denemeler/brans/${encodeURIComponent(
        branch.slug
      )}`}
      className="group flex min-h-[76px] items-center gap-3 rounded-[16px] border border-slate-200 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-[#2D3D51] dark:bg-[#152131] dark:hover:bg-[#1B2B40]"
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

        const sharedBranchPromise =
          Promise.resolve(
            getSharedBranchTestIds(userId, activeExam)
          );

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
            ),

          getActiveCatalogCategories(
            "branch_exam"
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
            testsResult.data ?? []
        ) {
          if (
            !sharedBranchTestIds.has(
              String(item.id)
            )
          ) {
            continue;
          }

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
