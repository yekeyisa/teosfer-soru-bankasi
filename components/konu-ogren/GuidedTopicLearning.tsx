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
  const [topicProgress, setTopicProgress] = useState<TopicProgressRow | null>(null);
  const [progressByCategory, setProgressByCategory] = useState<Map<string, TopicProgressRow>>(() => new Map());
  const [completedTestState, setCompletedTestState] = useState<{ scope: string; ids: Set<string>; }>({ scope: "", ids: new Set() });
  const [detailError, setDetailError] = useState<{ categoryId: string; message: string; } | null>(null);
  const [selectedInstructorId, setSelectedInstructorId] = useState<string | null>(instructorId);
  const [savingInstructorId, setSavingInstructorId] = useState<string | null>(null);

  const accessRevision = useCatalogAccessRefresh(userId);
  const catalogQuery = useCatalogSnapshot({
    userId,
    scope: "branch_test",
    examType: selectedExam.toLowerCase(),
    subjectSlug,
    accessRevision,
    enabled: !authLoading && examReady && Boolean(userId && subjectSlug),
  });

  const categories = useMemo(() => catalogQuery.data?.categories ?? [], [catalogQuery.data?.categories]);
  const tests = useMemo(() => catalogQuery.data?.tests ?? [], [catalogQuery.data?.tests]);
  const testProgressScope = `${userId ?? ""}:${selectedExam}:${subjectSlug}`;

  const completedTestIds = useMemo(
    () => completedTestState.scope === testProgressScope ? completedTestState.ids : new Set<string>(),
    [completedTestState, testProgressScope]
  );

  const subjectTitle = catalogQuery.data?.subject?.name || examBranchName(selectedExam, subjectSlug) || subjectSlug;

  useEffect(() => {
    if (!userId || !examReady) return;
    let cancelled = false;
    void fetchCompletedBranchTestIds({
      userId,
      examType: selectedExam,
      testIds: tests.map((test) => test.id),
    })
      .then((ids) => {
        if (!cancelled) setCompletedTestState({ scope: testProgressScope, ids });
      })
      .catch((error: unknown) => {
        if (!cancelled) toast({ message: error instanceof Error ? `Test ilerlemesi yüklenemedi: ${error.message}` : "Test ilerlemesi yüklenemedi.", variant: "error" });
      });
    return () => { cancelled = true; };
  }, [examReady, selectedExam, subjectSlug, testProgressScope, tests, toast, userId]);

  const topicGroups = useMemo(() => {
    const roots = categories.filter((category) => !category.parent_category_id);
    return roots.map((root) => {
      const children = categories.filter((category) => category.parent_category_id === root.id);
      return { root, topics: children.length > 0 ? children : [root] };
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
      router.push(`/panel/konu-ogren/${encodeURIComponent(subjectSlug)}${query ? `?${query}` : ""}`);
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
        .select("category_id, selected_instructor_id, reading_completed_at, video_completed_at")
        .eq("user_id", userId)
        .eq("exam_type", selectedExam)
        .in("category_id", categories.map((category) => category.id));

      if (cancelled) return;
      if (error) {
        toast({ message: "Konu ilerlemesi yüklenemedi.", variant: "error" });
        return;
      }
      const next = new Map<string, TopicProgressRow>();
      for (const row of data ?? []) {
        next.set(String(row.category_id), {
          category_id: String(row.category_id),
          selected_instructor_id: typeof row.selected_instructor_id === "string" ? row.selected_instructor_id : null,
          reading_completed_at: typeof row.reading_completed_at === "string" ? row.reading_completed_at : null,
          video_completed_at: typeof row.video_completed_at === "string" ? row.video_completed_at : null,
        });
      }
      setProgressByCategory(next);
    }
    void loadProgress();
    return () => { cancelled = true; };
  }, [authLoading, categories, examReady, selectedExam, toast, userId]);

  useEffect(() => {
    if (!categoryId || authLoading || !examReady || !userId) return;

    const activeCategoryId = categoryId;
    const activeUserId = userId;
    let cancelled = false;

    async function loadTopic() {
      try {
        const [topicDetail, progressResult] = await Promise.all([
          fetchGuidedTopicDetail(activeCategoryId),
          supabase.from("topic_learning_progress").select("selected_instructor_id, reading_completed_at, video_completed_at").eq("user_id", activeUserId).eq("exam_type", selectedExam).eq("category_id", activeCategoryId).maybeSingle(),
        ]);

        if (progressResult.error) throw new Error(progressResult.error.message);
        if (cancelled) return;

        const row = progressResult.data ? {
              category_id: activeCategoryId,
              selected_instructor_id: typeof progressResult.data.selected_instructor_id === "string" ? progressResult.data.selected_instructor_id : null,
              reading_completed_at: typeof progressResult.data.reading_completed_at === "string" ? progressResult.data.reading_completed_at : null,
              video_completed_at: typeof progressResult.data.video_completed_at === "string" ? progressResult.data.video_completed_at : null,
            } : null;

        const queryInstructor = topicDetail.instructors.find((instructor) => instructor.id === instructorId);
        const savedInstructor = topicDetail.instructors.find((instructor) => instructor.id === row?.selected_instructor_id);
        const recommendedInstructor = topicDetail.instructors.find((instructor) => instructor.id === topicDetail.recommended_instructor_id);

        const selected: GuidedTopicInstructor | null = queryInstructor ?? savedInstructor ?? recommendedInstructor ?? (topicDetail.instructors.length === 1 ? topicDetail.instructors[0] ?? null : null);

        setDetail(topicDetail);
        setTopicProgress(row);
        setSelectedInstructorId(selected?.id ?? null);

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
            await saveTopicInstructorPreference({ userId: activeUserId, examType: selectedExam, categoryId: activeCategoryId, instructorId: selected.id });
            if (cancelled) return;
            setTopicProgress((current) =>
              current ? { ...current, selected_instructor_id: selected.id } : { category_id: activeCategoryId, selected_instructor_id: selected.id, reading_completed_at: null, video_completed_at: null }
            );
          }
        }
      } catch (error) {
        if (!cancelled) setDetailError({ categoryId: activeCategoryId, message: error instanceof Error ? error.message : "Konu bilgileri yüklenemedi." });
      }
    }
    void loadTopic();
    return () => { cancelled = true; };
  }, [authLoading, categoryId, examReady, instructorId, selectedExam, userId]);

  const saveInstructor = useCallback(async (nextInstructorId: string) => {
      if (!userId || !categoryId) return;
      setSavingInstructorId(nextInstructorId);
      try {
        await saveTopicInstructorPreference({ userId, examType: selectedExam, categoryId, instructorId: nextInstructorId });
        setSelectedInstructorId(nextInstructorId);
        setTopicProgress((current) => ({ category_id: categoryId, selected_instructor_id: nextInstructorId, reading_completed_at: current?.reading_completed_at ?? null, video_completed_at: current?.video_completed_at ?? null }));
        setProgressByCategory((previous) => {
          const next = new Map(previous);
          next.set(categoryId, { category_id: categoryId, selected_instructor_id: nextInstructorId, reading_completed_at: topicProgress?.reading_completed_at ?? null, video_completed_at: topicProgress?.video_completed_at ?? null });
          return next;
        });
        navigateSelection(categoryId, nextInstructorId);
      } catch (error) {
        toast({ message: error instanceof Error ? `Hoca tercihi kaydedilemedi: ${error.message}` : "Hoca tercihi kaydedilemedi.", variant: "error" });
      } finally {
        setSavingInstructorId(null);
      }
    }, [categoryId, navigateSelection, selectedExam, toast, topicProgress, userId]);

  const selectedInstructor = detail?.instructors.find((instructor) => instructor.id === selectedInstructorId);

  if (authLoading || !examReady || (Boolean(userId) && catalogQuery.isPending)) {
    return (
      <div className="mx-auto w-full max-w-4xl animate-pulse space-y-6 pb-10 pt-8">
        <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-8 w-64 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-40 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (!userId) {
    return <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Konu öğrenme ilerlemesini görmek için giriş yapın.</div>;
  }

  if (catalogQuery.error) {
    return <div className="mx-auto max-w-4xl rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">Ders konuları yüklenemedi. {catalogQuery.error.message}</div>;
  }

  // --- KONU LİSTESİ EKRANI (Kategori Seçilmemişse) ---
  if (!categoryId) {
    if (categories.length === 0) {
      return (
        <main className="mx-auto w-full max-w-4xl pb-12 pt-6">
          <Link href="/panel/konu-ogren" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 transition-colors">
            <ArrowLeft size={16} /> Derslere dön
          </Link>
          <header className="mt-6 mb-8">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{subjectTitle}</h1>
          </header>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 mb-6">
            Bu ders için konu kategorileri henüz yayınlanmadı. Mevcut ders materyalleri aşağıda listelenmiştir.
          </div>
          <GuidedTopicStudyWorkspace subjectSlug={subjectSlug} initialStep={initialStep} focusedContentId={focusedContentId} mode="subject_detail" />
        </main>
      );
    }

    return (
      <main className="mx-auto w-full max-w-4xl pb-12 pt-6">
        <Link href="/panel/konu-ogren" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 transition-colors">
          <ArrowLeft size={16} /> Derslere dön
        </Link>
        <header className="mt-6 mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{subjectTitle}</h1>
          <p className="mt-2 text-slate-500">Çalışmak istediğiniz konuyu seçin.</p>
        </header>

        <div className="space-y-6">
          {topicGroups.map(({ root, topics }) => (
            <section key={root.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <header className="border-b border-slate-100 bg-slate-50/50 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/20">
                <h2 className="font-semibold text-slate-900 dark:text-white">{root.name}</h2>
              </header>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {topics.map((topic) => {
                  const ids = getSubtreeIds(topic.id, categories);
                  const topicTests = tests.filter((test) => test.category_id && ids.has(test.category_id));
                  const status = topicStatus(progressByCategory.get(topic.id), topicTests, completedTestIds);

                  return (
                    <button
                      key={topic.id}
                      onClick={() => navigateSelection(topic.id, null)}
                      className="group flex w-full items-center justify-between px-6 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${status.complete ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>
                          {status.complete ? <CheckCircle2 size={18} /> : <BookOpen size={18} />}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900 dark:text-white group-hover:text-blue-600 transition-colors">{topic.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{status.completedSteps}/3 adım tamamlandı</p>
                        </div>
                      </div>
                      <ArrowRight size={18} className="text-slate-300 group-hover:text-blue-600 transition-colors" />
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

  // --- KONU DETAY EKRANI (Kategori Seçilmişse) ---
  const activeDetailError = detailError?.categoryId === categoryId ? detailError.message : null;

  if (categoryId && !activeDetailError && (!detail || detail.topic.id !== categoryId)) {
    return (
      <div className="mx-auto w-full max-w-4xl animate-pulse space-y-6 pb-10 pt-8">
        <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-8 w-64 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-20 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (activeDetailError || !detail || !categoryId) {
    return (
      <div className="mx-auto max-w-4xl pt-8">
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          <CircleAlert size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Konu bilgileri açılamadı</p>
            <p className="mt-1">{activeDetailError ?? "Konu bulunamadı."}</p>
            <button onClick={() => navigateSelection(null, null)} className="mt-3 font-semibold underline underline-offset-2">Konu listesine dön</button>
          </div>
        </div>
      </div>
    );
  }

  const status = topicStatus(
    topicProgress ? { ...topicProgress, category_id: categoryId } : undefined,
    tests.filter((test) => test.category_id && getSubtreeIds(categoryId, categories).has(test.category_id)),
    completedTestIds
  );

  return (
    <main className="mx-auto w-full max-w-4xl pb-12 pt-6">
      <div className="flex items-center justify-between mb-6">
        <Link href={`/panel/konu-ogren/${encodeURIComponent(subjectSlug)}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 transition-colors">
          <ArrowLeft size={16} /> Konulara dön
        </Link>
        <div className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <CheckCircle2 size={14} className={status.complete ? "text-emerald-500" : "text-slate-400"} />
          {status.completedSteps}/3 Adım
        </div>
      </div>

      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{detail.topic.name}</h1>
      </header>

      {/* Yatay Hoca Avatarları */}
      {detail.instructors.length > 1 ? (
        <div className="mb-8">
          <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Eğitmen Seçimi</h2>
          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
            {detail.instructors.map((inst) => (
              <button
                key={inst.id}
                onClick={() => void saveInstructor(inst.id)}
                className="flex shrink-0 flex-col items-center gap-2 outline-none group"
                disabled={savingInstructorId !== null}
              >
                <div className={`h-16 w-16 rounded-full border-2 p-0.5 transition-all ${selectedInstructorId === inst.id ? 'border-blue-600' : 'border-transparent group-hover:border-slate-300'}`}>
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 font-semibold text-lg">
                    {inst.full_name.charAt(0).toUpperCase()}
                  </div>
                </div>
                <span className={`w-[80px] truncate text-center text-xs ${selectedInstructorId === inst.id ? 'font-semibold text-blue-600' : 'text-slate-600 dark:text-slate-400'}`}>
                  {inst.full_name.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : detail.instructors.length === 1 ? (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 w-fit pr-6 shadow-sm">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 font-semibold text-lg">
             {detail.instructors[0].full_name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{detail.instructors[0].full_name}</p>
            <p className="text-xs text-slate-500">Eğitmen</p>
          </div>
        </div>
      ) : null}

      {/* Hoca yoksa uyarı */}
      {detail.instructors.length === 0 ? (
        <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/50 flex items-start gap-3">
          <CircleAlert size={18} className="text-slate-400 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Bu konu için henüz hoca materyali yayınlanmadı</p>
            <p className="text-xs text-slate-500 mt-1">Mevcut ders notlarını ve konu testlerini kullanmaya devam edebilirsiniz.</p>
          </div>
        </div>
      ) : null}

      {/* İçerik Çalışma Alanı (Sekmeler: Oku, İzle, Çöz) */}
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
            selected_instructor_id: current?.selected_instructor_id ?? selectedInstructorId,
            reading_completed_at: completedAt,
            video_completed_at: current?.video_completed_at ?? null,
          }));
          setProgressByCategory((previous) => {
            const next = new Map(previous);
            next.set(categoryId, {
              category_id: categoryId,
              selected_instructor_id: topicProgress?.selected_instructor_id ?? selectedInstructorId,
              reading_completed_at: completedAt,
              video_completed_at: topicProgress?.video_completed_at ?? null,
            });
            return next;
          });
        }}
        onVideoCompleted={(completedAt) => {
          setTopicProgress((current) => ({
            category_id: categoryId,
            selected_instructor_id: current?.selected_instructor_id ?? selectedInstructorId,
            reading_completed_at: current?.reading_completed_at ?? null,
            video_completed_at: completedAt,
          }));
          setProgressByCategory((previous) => {
            const next = new Map(previous);
            next.set(categoryId, {
              category_id: categoryId,
              selected_instructor_id: topicProgress?.selected_instructor_id ?? selectedInstructorId,
              reading_completed_at: topicProgress?.reading_completed_at ?? null,
              video_completed_at: completedAt,
            });
            return next;
          });
        }}
      />
    </main>
  );
}