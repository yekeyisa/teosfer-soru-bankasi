"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  FileCheck2,
  PlayCircle,
  UserRound,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import GuidedTopicStudyWorkspace from "@/components/konu-ogren/GuidedTopicStudyWorkspace";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import type { CatalogCategory, CatalogTest } from "@/lib/catalogSnapshotQuery";
import {
  fetchCompletedBranchTestIds,
  fetchGuidedTopicDetail,
  saveTopicInstructorPreference,
  type GuidedTopicDetail,
  type GuidedTopicInstructor,
  type TopicLearningProgress,
} from "@/lib/guided-topic-learning";
import { examBranchName } from "@/lib/exams";
import { supabase } from "@/lib/supabaseClient";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";
import { useCatalogSnapshot } from "@/lib/useCatalogSnapshot";

type TopicProgressRow = TopicLearningProgress & {
  category_id: string;
};

interface GuidedTopicLearningProps {
  subjectSlug: string;
  categoryId: string | null;
  instructorId: string | null;
  initialStep: "oku" | "izle" | "coz";
  focusedContentId: string | null;
}

function getSubtreeIds(
  rootId: string,
  categories: CatalogCategory[]
): Set<string> {
  const ids = new Set([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const category of categories) {
      if (
        category.parent_category_id &&
        ids.has(category.parent_category_id) &&
        !ids.has(category.id)
      ) {
        ids.add(category.id);
        changed = true;
      }
    }
  }
  return ids;
}

function topicStatus(
  progress: TopicProgressRow | undefined,
  tests: CatalogTest[],
  completedTestIds: Set<string>
) {
  const completedTests = tests.filter(
    (test) => test.is_completed || completedTestIds.has(test.id)
  ).length;
  const completedSteps = [
    Boolean(progress?.reading_completed_at),
    Boolean(progress?.video_completed_at),
    tests.length > 0 && completedTests === tests.length,
  ].filter(Boolean).length;

  return {
    completedTests,
    completedSteps,
    complete: completedSteps === 3,
    started: completedSteps > 0 || tests.some((test) => test.is_completed),
  };
}

export default function GuidedTopicLearning({
  subjectSlug,
  categoryId,
  instructorId,
  initialStep,
  focusedContentId,
}: GuidedTopicLearningProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { selectedExam, examReady } = useExam();
  const { toast } = useAppFeedback();
  const userId = user?.id;

  const [detail, setDetail] = useState<GuidedTopicDetail | null>(null);
  const [topicProgress, setTopicProgress] = useState<TopicProgressRow | null>(
    null
  );
  const [progressByCategory, setProgressByCategory] = useState<
    Map<string, TopicProgressRow>
  >(() => new Map());
  const [completedTestState, setCompletedTestState] = useState<{
    scope: string;
    ids: Set<string>;
  }>({ scope: "", ids: new Set() });
  const [detailError, setDetailError] = useState<{
    categoryId: string;
    message: string;
  } | null>(null);
  const [choosingInstructor, setChoosingInstructor] = useState(false);
  const [selectedInstructorId, setSelectedInstructorId] = useState<
    string | null
  >(instructorId);
  const [savingInstructorId, setSavingInstructorId] = useState<string | null>(
    null
  );

  const accessRevision = useCatalogAccessRefresh(userId);
  const catalogQuery = useCatalogSnapshot({
    userId,
    scope: "branch_test",
    examType: selectedExam.toLowerCase(),
    subjectSlug,
    accessRevision,
    enabled: !authLoading && examReady && Boolean(userId && subjectSlug),
  });

  const categories = useMemo(
    () => catalogQuery.data?.categories ?? [],
    [catalogQuery.data?.categories]
  );
  const tests = useMemo(
    () => catalogQuery.data?.tests ?? [],
    [catalogQuery.data?.tests]
  );
  const testProgressScope = `${userId ?? ""}:${selectedExam}:${subjectSlug}`;
  const completedTestIds = useMemo(
    () =>
      completedTestState.scope === testProgressScope
        ? completedTestState.ids
        : new Set<string>(),
    [completedTestState, testProgressScope]
  );
  const subjectTitle =
    catalogQuery.data?.subject?.name ||
    examBranchName(selectedExam, subjectSlug) ||
    subjectSlug;

  useEffect(() => {
    if (!userId || !examReady) return;
    let cancelled = false;
    void fetchCompletedBranchTestIds({
      userId,
      examType: selectedExam,
      testIds: tests.map((test) => test.id),
    })
      .then((ids) => {
        if (!cancelled) {
          setCompletedTestState({ scope: testProgressScope, ids });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast({
            message:
              error instanceof Error
                ? `Test ilerlemesi yüklenemedi: ${error.message}`
                : "Test ilerlemesi yüklenemedi.",
            variant: "error",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    examReady,
    selectedExam,
    subjectSlug,
    testProgressScope,
    tests,
    toast,
    userId,
  ]);

  const topicGroups = useMemo(() => {
    const roots = categories.filter((category) => !category.parent_category_id);
    return roots.map((root) => {
      const children = categories.filter(
        (category) => category.parent_category_id === root.id
      );
      return {
        root,
        topics: children.length > 0 ? children : [root],
      };
    });
  }, [categories]);

  const navigateSelection = useCallback(
    (nextCategoryId: string | null, nextInstructorId: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (nextCategoryId) params.set("konu", nextCategoryId);
      else params.delete("konu");
      if (nextInstructorId) params.set("hoca", nextInstructorId);
      else params.delete("hoca");
      if (nextCategoryId && !nextInstructorId) params.set("adim", "oku");
      if (nextInstructorId) params.delete("icerik");
      if (!nextCategoryId) {
        params.delete("adim");
        params.delete("icerik");
      }
      const query = params.toString();
      router.push(
        `/panel/konu-ogren/${encodeURIComponent(subjectSlug)}${
          query ? `?${query}` : ""
        }`
      );
    },
    [router, searchParams, subjectSlug]
  );

  useEffect(() => {
    if (authLoading || !examReady || !userId || !selectedExam) return;
    let cancelled = false;

    async function loadProgress() {
      if (categories.length === 0) {
        setProgressByCategory(new Map());
        return;
      }
      const { data, error } = await supabase
        .from("topic_learning_progress")
        .select(
          "category_id, selected_instructor_id, reading_completed_at, video_completed_at"
        )
        .eq("user_id", userId)
        .eq("exam_type", selectedExam)
        .in(
          "category_id",
          categories.map((category) => category.id)
        );
      if (cancelled) return;
      if (error) {
        toast({
          message: "Konu ilerlemesi yüklenemedi. Lütfen tekrar deneyin.",
          variant: "error",
        });
        return;
      }
      const next = new Map<string, TopicProgressRow>();
      for (const row of data ?? []) {
        next.set(String(row.category_id), {
          category_id: String(row.category_id),
          selected_instructor_id:
            typeof row.selected_instructor_id === "string"
              ? row.selected_instructor_id
              : null,
          reading_completed_at:
            typeof row.reading_completed_at === "string"
              ? row.reading_completed_at
              : null,
          video_completed_at:
            typeof row.video_completed_at === "string"
              ? row.video_completed_at
              : null,
        });
      }
      setProgressByCategory(next);
    }

    void loadProgress();
    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    categories,
    examReady,
    selectedExam,
    toast,
    userId,
  ]);

  useEffect(() => {
    if (!categoryId || authLoading || !examReady || !userId) return;

    const activeCategoryId = categoryId;
    const activeUserId = userId;
    let cancelled = false;
    async function loadTopic() {
      try {
        const [topicDetail, progressResult] = await Promise.all([
          fetchGuidedTopicDetail(activeCategoryId),
          supabase
            .from("topic_learning_progress")
            .select(
              "selected_instructor_id, reading_completed_at, video_completed_at"
            )
            .eq("user_id", activeUserId)
            .eq("exam_type", selectedExam)
            .eq("category_id", activeCategoryId)
            .maybeSingle(),
        ]);
        if (progressResult.error) throw new Error(progressResult.error.message);
        if (cancelled) return;

        const row = progressResult.data
          ? {
              category_id: activeCategoryId,
              selected_instructor_id:
                typeof progressResult.data.selected_instructor_id === "string"
                  ? progressResult.data.selected_instructor_id
                  : null,
              reading_completed_at:
                typeof progressResult.data.reading_completed_at === "string"
                  ? progressResult.data.reading_completed_at
                  : null,
              video_completed_at:
                typeof progressResult.data.video_completed_at === "string"
                  ? progressResult.data.video_completed_at
                  : null,
            }
          : null;
        const queryInstructor = topicDetail.instructors.find(
          (instructor) => instructor.id === instructorId
        );
        const savedInstructor = topicDetail.instructors.find(
          (instructor) => instructor.id === row?.selected_instructor_id
        );
        const recommendedInstructor = topicDetail.instructors.find(
          (instructor) =>
            instructor.id === topicDetail.recommended_instructor_id
        );
        const selected: GuidedTopicInstructor | null =
          queryInstructor ??
          savedInstructor ??
          recommendedInstructor ??
          (topicDetail.instructors.length === 1
            ? topicDetail.instructors[0] ?? null
            : null);

        setDetail(topicDetail);
        setTopicProgress(row);
        setSelectedInstructorId(selected?.id ?? null);
        setChoosingInstructor(
          topicDetail.instructors.length > 1 && !selected
        );
        if (selected) {
          setProgressByCategory((previous) => {
            const next = new Map(previous);
            next.set(activeCategoryId, {
              category_id: activeCategoryId,
              selected_instructor_id: selected.id,
              reading_completed_at: row?.reading_completed_at ?? null,
              video_completed_at: row?.video_completed_at ?? null,
            });
            return next;
          });
          if (selected.id !== row?.selected_instructor_id) {
            await saveTopicInstructorPreference({
              userId: activeUserId,
              examType: selectedExam,
              categoryId: activeCategoryId,
              instructorId: selected.id,
            });
            if (cancelled) return;
            setTopicProgress((current) =>
              current
                ? { ...current, selected_instructor_id: selected.id }
                : {
                    category_id: activeCategoryId,
                    selected_instructor_id: selected.id,
                    reading_completed_at: null,
                    video_completed_at: null,
                  }
            );
          }
        }
      } catch (error) {
        if (!cancelled) {
          setDetailError({
            categoryId: activeCategoryId,
            message:
              error instanceof Error
                ? error.message
                : "Konu bilgileri yüklenemedi.",
          });
        }
      }
    }

    void loadTopic();
    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    categoryId,
    examReady,
    instructorId,
    selectedExam,
    userId,
  ]);

  const saveInstructor = useCallback(
    async (nextInstructorId: string) => {
      if (!userId || !categoryId) return;
      setSavingInstructorId(nextInstructorId);
      try {
        await saveTopicInstructorPreference({
          userId,
          examType: selectedExam,
          categoryId,
          instructorId: nextInstructorId,
        });
        setSelectedInstructorId(nextInstructorId);
        setTopicProgress((current) => ({
          category_id: categoryId,
          selected_instructor_id: nextInstructorId,
          reading_completed_at: current?.reading_completed_at ?? null,
          video_completed_at: current?.video_completed_at ?? null,
        }));
        setProgressByCategory((previous) => {
          const next = new Map(previous);
          next.set(categoryId, {
            category_id: categoryId,
            selected_instructor_id: nextInstructorId,
            reading_completed_at: topicProgress?.reading_completed_at ?? null,
            video_completed_at: topicProgress?.video_completed_at ?? null,
          });
          return next;
        });
        setChoosingInstructor(false);
        navigateSelection(categoryId, nextInstructorId);
      } catch (error) {
        toast({
          message:
            error instanceof Error
              ? `Hoca tercihi kaydedilemedi: ${error.message}`
              : "Hoca tercihi kaydedilemedi.",
          variant: "error",
        });
      } finally {
        setSavingInstructorId(null);
      }
    },
    [
      categoryId,
      navigateSelection,
      selectedExam,
      toast,
      topicProgress,
      userId,
    ]
  );

  const selectedCategory = categories.find(
    (category) => category.id === categoryId
  );
  const selectedInstructor = detail?.instructors.find(
    (instructor) => instructor.id === selectedInstructorId
  );

  if (
    authLoading ||
    !examReady ||
    (Boolean(userId) && catalogQuery.isPending)
  ) {
    return (
      <div
        aria-busy="true"
        aria-label="Konu öğren içeriği yükleniyor"
        className="mx-auto w-full max-w-5xl animate-pulse space-y-4 pb-10"
      >
        <div className="h-5 w-32 rounded bg-[var(--ts-surface-soft)]" />
        <div className="h-9 w-72 rounded-xl bg-[var(--ts-surface-soft)]" />
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-24 rounded-2xl bg-[var(--ts-surface)]"
          />
        ))}
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="mx-auto max-w-5xl rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 text-sm text-[var(--ts-text-secondary)]">
        Konu öğrenme ilerlemesini görmek için hesabınıza giriş yapın.
      </div>
    );
  }

  if (catalogQuery.error) {
    return (
      <div className="mx-auto max-w-5xl rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-300">
        Ders konuları yüklenemedi. {catalogQuery.error.message}
      </div>
    );
  }

  if (!categoryId) {
    if (categories.length === 0) {
      return (
        <main className="mx-auto w-full max-w-6xl pb-10">
          <Link
            href="/panel/konu-ogren"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Derslere dön
          </Link>
          <header className="mt-4">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--ts-muted)]">
              {selectedExam} · Ders çalışma alanı
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--ts-text)] sm:text-3xl">
              {subjectTitle}
            </h1>
          </header>
          <div className="mt-5 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm leading-6 text-amber-900 dark:text-amber-200">
            Bu ders için konu kategorileri henüz yayınlanmadı. Mevcut ders
            materyalleri ve testler aşağıda korunmuştur; konu bazlı hoca seçimi
            ve ilerleme, kategori verisi yayımlandığında kullanılabilir.
          </div>
          <GuidedTopicStudyWorkspace
            subjectSlug={subjectSlug}
            initialStep={initialStep}
            focusedContentId={focusedContentId}
            mode="subject_detail"
          />
        </main>
      );
    }

    return (
      <main className="mx-auto w-full max-w-6xl pb-10">
        <Link
          href="/panel/konu-ogren"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Derslere dön
        </Link>
        <header className="mt-4">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--ts-muted)]">
            {selectedExam} · Ders konuları
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--ts-text)] sm:text-3xl">
            {subjectTitle}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[var(--ts-text-secondary)]">
            Çalışmak istediğiniz konuyu seçin. İlerlemeniz ve hoca tercihiniz
            hesabınızda saklanır.
          </p>
        </header>

        <div className="mt-6 space-y-5">
            {topicGroups.map(({ root, topics }) => (
              <section
                key={root.id}
                aria-labelledby={`unit-${root.id}`}
                className="overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]"
              >
                <header className="flex items-center justify-between gap-3 border-b border-[var(--ts-border)] px-4 py-3.5 sm:px-5">
                  <h2
                    id={`unit-${root.id}`}
                    className="text-sm font-extrabold text-[var(--ts-text)] sm:text-base"
                  >
                    {root.name}
                  </h2>
                  <span className="text-xs font-medium text-[var(--ts-muted)]">
                    {topics.length} konu
                  </span>
                </header>
                <div className="divide-y divide-[var(--ts-border)]">
                  {topics.map((topic) => {
                    const ids = getSubtreeIds(topic.id, categories);
                    const topicTests = tests.filter(
                      (test) => test.category_id && ids.has(test.category_id)
                    );
                    const status = topicStatus(
                      progressByCategory.get(topic.id),
                      topicTests,
                      completedTestIds
                    );
                    const progressPercent = Math.round(
                      (status.completedSteps / 3) * 100
                    );
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => navigateSelection(topic.id, null)}
                        className="group flex w-full flex-col gap-3 px-4 py-4 text-left transition hover:bg-[var(--ts-surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ts-brand)] sm:flex-row sm:items-center sm:gap-5 sm:px-5"
                      >
                        <span className="flex min-w-0 flex-1 items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
                            {status.complete ? (
                              <CheckCircle2 size={17} aria-hidden="true" />
                            ) : (
                              <BookOpen size={17} aria-hidden="true" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-bold text-[var(--ts-text)]">
                              {topic.name}
                            </span>
                            <span className="mt-1 block text-xs text-[var(--ts-text-secondary)]">
                              {topicTests.length
                                ? `${status.completedTests}/${topicTests.length} test tamamlandı`
                                : "Konu testleri henüz yayınlanmadı"}
                              {topicTests.length > 0 ? " · " : ""}
                              {status.completedSteps}/3 öğrenme adımı
                            </span>
                          </span>
                        </span>
                        <span className="flex items-center gap-3 sm:w-44 sm:shrink-0">
                          <span
                            role="progressbar"
                            aria-label={`${topic.name} öğrenme ilerlemesi`}
                            aria-valuenow={progressPercent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuetext={`${progressPercent}% · ${
                              status.complete
                                ? "Tamamlandı"
                                : status.started
                                  ? "Devam ediyor"
                                  : "Başlanmadı"
                            }`}
                            className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--ts-surface-muted)]"
                          >
                            <span
                              className="block h-full rounded-full bg-[var(--ts-brand)] transition-[width]"
                              style={{ width: `${progressPercent}%` }}
                            />
                          </span>
                          <span className="w-16 shrink-0 text-right text-[11px] font-semibold text-[var(--ts-text-secondary)]">
                            {status.complete
                              ? "Tamamlandı"
                              : status.started
                                ? "Devam ediyor"
                                : "Başlanmadı"}
                          </span>
                        </span>
                        <ArrowRight
                          size={16}
                          className="hidden shrink-0 text-[var(--ts-muted)] transition-transform group-hover:translate-x-0.5 sm:block"
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
        </div>
      </main>
    );
  }

  const activeDetailError =
    detailError?.categoryId === categoryId ? detailError.message : null;

  if (
    categoryId &&
    !activeDetailError &&
    (!detail || detail.topic.id !== categoryId)
  ) {
    return (
      <div className="mx-auto w-full max-w-5xl animate-pulse space-y-4 pb-10">
        <div className="h-5 w-36 rounded bg-[var(--ts-surface-soft)]" />
        <div className="h-9 w-72 rounded-xl bg-[var(--ts-surface-soft)]" />
        <div className="h-32 rounded-2xl bg-[var(--ts-surface)]" />
      </div>
    );
  }

  if (activeDetailError || !detail || !selectedCategory) {
    return (
      <div className="mx-auto max-w-5xl">
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-300"
        >
          <CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Konu bilgileri açılamadı</p>
            <p className="mt-1">{activeDetailError ?? "Konu bulunamadı."}</p>
            <button
              type="button"
              onClick={() => navigateSelection(null, null)}
              className="mt-3 font-semibold underline underline-offset-2"
            >
              Konu listesine dön
            </button>
          </div>
        </div>
      </div>
    );
  }

  const status = topicStatus(
    topicProgress ? { ...topicProgress, category_id: categoryId } : undefined,
    tests.filter(
      (test) =>
        test.category_id &&
        getSubtreeIds(categoryId, categories).has(test.category_id)
    ),
    completedTestIds
  );

  return (
    <main className="mx-auto w-full max-w-6xl pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/panel/konu-ogren/${encodeURIComponent(subjectSlug)}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          {subjectTitle} konularına dön
        </Link>
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ts-text-secondary)]">
          <span className="rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-2.5 py-1">
            {status.completedSteps}/3 adım
          </span>
        </div>
      </div>

      <header className="mt-4">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--ts-muted)]">
          {subjectTitle} · Konu öğrenme seti
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--ts-text)] sm:text-3xl">
          {detail.topic.name}
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--ts-text-secondary)]">
          Seçtiğiniz hocanın konu materyalleriyle ilerleyin. Test geçmişiniz ve
          konu ilerlemeniz hoca değişse de korunur.
        </p>
      </header>

      {detail.instructors.length > 1 &&
      (choosingInstructor || !selectedInstructor) ? (
        <section
          aria-labelledby="instructor-selection-title"
          className="mt-6 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text)]">
              <UserRound size={18} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="instructor-selection-title"
                className="text-base font-extrabold text-[var(--ts-text)]"
              >
                Bu konuyu anlatan hocayı seçin
              </h2>
              <p className="mt-1 text-sm text-[var(--ts-text-secondary)]">
                Son seçiminiz bu konu için hatırlanır; istediğiniz zaman
                değiştirebilirsiniz.
              </p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {detail.instructors.map((instructor) => {
              const isSelected = instructor.id === selectedInstructorId;
              const isRemembered =
                instructor.id === topicProgress?.selected_instructor_id;
              return (
                <article
                  key={instructor.id}
                  className={[
                    "rounded-xl border bg-[var(--ts-surface)] p-4 transition-colors",
                    isSelected
                      ? "border-[var(--ts-brand)] ring-1 ring-[var(--ts-brand)]"
                      : "border-[var(--ts-border)] hover:border-[var(--ts-border-strong)]",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
                        <UserRound size={18} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-bold text-[var(--ts-text)]">
                          {instructor.full_name}
                        </h3>
                        {instructor.specialties.length > 0 ? (
                          <p className="mt-0.5 text-xs text-[var(--ts-text-secondary)]">
                            {instructor.specialties.join(" · ")}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    {isRemembered || instructor.is_last_used ? (
                      <span className="shrink-0 rounded-md bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {isRemembered
                          ? "Kaydedilen tercihiniz"
                          : "Son kullanılan"}
                      </span>
                    ) : null}
                  </div>
                  {instructor.bio ? (
                    <p className="mt-3 line-clamp-3 text-xs leading-5 text-[var(--ts-text-secondary)]">
                      {instructor.bio}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-[var(--ts-text-secondary)]">
                    {instructor.counts.video > 0 ? (
                      <span className="rounded-md border border-[var(--ts-border)] bg-[var(--ts-surface)] px-2 py-1">
                        {instructor.counts.video} video
                      </span>
                    ) : null}
                    {instructor.counts.book > 0 ? (
                      <span className="rounded-md border border-[var(--ts-border)] bg-[var(--ts-surface)] px-2 py-1">
                        {instructor.counts.book} kitap
                      </span>
                    ) : null}
                    {instructor.counts.test > 0 ? (
                      <span className="rounded-md border border-[var(--ts-border)] bg-[var(--ts-surface)] px-2 py-1">
                        {instructor.counts.test} test
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    disabled={savingInstructorId !== null}
                    onClick={() => void saveInstructor(instructor.id)}
                    className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] disabled:cursor-wait disabled:opacity-60"
                  >
                    {savingInstructorId === instructor.id
                      ? "Tercih kaydediliyor…"
                      : isSelected
                        ? "Bu hocayla devam et"
                        : "Bu hocayı seç"}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      ) : selectedInstructor || detail.instructors.length === 0 ? (
        <>
          {selectedInstructor && detail.instructors.length > 1 ? (
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setChoosingInstructor(true)}
                className="min-h-9 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ts-text)] hover:border-[var(--ts-border-strong)]"
              >
                Hocayı değiştir
              </button>
            </div>
          ) : null}
          {detail.instructors.length === 0 ? (
            <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4">
              <CircleAlert
                size={18}
                className="mt-0.5 shrink-0 text-[var(--ts-text-secondary)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-bold text-[var(--ts-text)]">
                  Bu konu için henüz hoca materyali yayınlanmadı
                </p>
                <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                  Mevcut ders notlarını ve konu testlerini kullanmaya devam
                  edebilirsiniz.
                </p>
              </div>
            </div>
          ) : null}
          <GuidedTopicStudyWorkspace
            subjectSlug={subjectSlug}
            initialStep={initialStep}
            focusedContentId={focusedContentId}
            mode="subject_detail"
            categoryId={categoryId}
            instructorId={selectedInstructor?.id ?? null}
            instructorName={selectedInstructor?.full_name ?? null}
            topicTitle={detail.topic.name}
            readingCompletedAt={topicProgress?.reading_completed_at ?? null}
            onReadingCompleted={(completedAt) => {
              setTopicProgress((current) => ({
                category_id: categoryId,
                selected_instructor_id:
                  current?.selected_instructor_id ?? selectedInstructorId,
                reading_completed_at: completedAt,
                video_completed_at: current?.video_completed_at ?? null,
              }));
              setProgressByCategory((previous) => {
                const next = new Map(previous);
                next.set(categoryId, {
                  category_id: categoryId,
                  selected_instructor_id:
                    topicProgress?.selected_instructor_id ??
                    selectedInstructorId,
                  reading_completed_at: completedAt,
                  video_completed_at:
                    topicProgress?.video_completed_at ?? null,
                });
                return next;
              });
            }}
            onVideoCompleted={(completedAt) => {
              setTopicProgress((current) => ({
                category_id: categoryId,
                selected_instructor_id:
                  current?.selected_instructor_id ?? selectedInstructorId,
                reading_completed_at: current?.reading_completed_at ?? null,
                video_completed_at: completedAt,
              }));
              setProgressByCategory((previous) => {
                const next = new Map(previous);
                next.set(categoryId, {
                  category_id: categoryId,
                  selected_instructor_id:
                    topicProgress?.selected_instructor_id ??
                    selectedInstructorId,
                  reading_completed_at:
                    topicProgress?.reading_completed_at ?? null,
                  video_completed_at: completedAt,
                });
                return next;
              });
            }}
          />
        </>
      ) : (
        <section className="mt-6 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5">
          <div className="flex items-center gap-3">
            <PlayCircle
              size={19}
              className="text-[var(--ts-text-secondary)]"
              aria-hidden="true"
            />
            <p className="text-sm text-[var(--ts-text-secondary)]">
              Bu konu için seçilebilir bir hoca bulunmuyor.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--ts-text-secondary)]">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ts-border)] px-2.5 py-1.5">
              <BookOpen size={14} aria-hidden="true" />
              Ders notları
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ts-border)] px-2.5 py-1.5">
              <FileCheck2 size={14} aria-hidden="true" />
              Konu testleri
            </span>
          </div>
        </section>
      )}
    </main>
  );
}
