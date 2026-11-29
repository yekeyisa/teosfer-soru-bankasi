"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  FileCheck2,
  FileText,
  PlayCircle,
  Plus,
  Users,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import CatalogTestAccordionList from "@/components/catalog/CatalogTestAccordionList";
import GuidedInstructorMediaCard from "@/components/konu-ogren/GuidedInstructorMediaCard";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import type {
  CatalogCategory,
  CatalogTest,
} from "@/lib/catalogSnapshotQuery";
import {
  getCurriculumWeight,
  getPriorityBadgeClasses,
} from "@/lib/curriculum-weights";
import { examBranchName } from "@/lib/exams";
import {
  fetchApprovedStudyContents,
  formatTlPrice,
  readPreferredInstructorId,
  savePreferredInstructorId,
  type GuidedStepId,
  type PublishedSubjectNote,
  type StudyInstructorContent,
} from "@/lib/guided-study";
import { startExamTestSession } from "@/lib/startExamTestSession";
import { supabase } from "@/lib/supabaseClient";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";
import { useCatalogSnapshot } from "@/lib/useCatalogSnapshot";

const MASTERY_THRESHOLD_PERCENT = 85;

type PersonalSubjectNote = {
  id: string;
  title: string;
  content: string;
  updated_at: string;
};

interface GuidedTopicStudyWorkspaceProps {
  subjectSlug: string;
  initialStep: GuidedStepId;
  focusedContentId?: string | null;
  standaloneContentRecord?: StudyInstructorContent | null;
  mode: "subject_detail" | "content_watch";
}

const STEP_META: readonly {
  id: GuidedStepId;
  stepNo: number;
  shortTitle: string;
  subtitle: string;
  icon: typeof BookOpen;
}[] = [
  {
    id: "oku",
    stepNo: 1,
    shortTitle: "1. Oku",
    subtitle: "Konu özeti ve ders notları",
    icon: BookOpen,
  },
  {
    id: "izle",
    stepNo: 2,
    shortTitle: "2. İzle",
    subtitle: "Eğitmen anlatımı",
    icon: PlayCircle,
  },
  {
    id: "coz",
    stepNo: 3,
    shortTitle: "3. Çöz",
    subtitle: "Konu pekiştirme testleri",
    icon: FileCheck2,
  },
] as const;

export default function GuidedTopicStudyWorkspace({
  subjectSlug,
  initialStep,
  focusedContentId = null,
  standaloneContentRecord = null,
  mode,
}: GuidedTopicStudyWorkspaceProps) {
  const router = useRouter();
  const { user, loading: authLoading, refreshProfile } = useAuth();
  const { selectedExam, examReady } = useExam();
  const { confirm, toast } = useAppFeedback();

  const userId = user?.id;

  const [stepOverride, setStepOverride] = useState<{
    key: string;
    step: GuidedStepId;
  } | null>(null);

  const stepContextKey = `${subjectSlug}:${initialStep}:${focusedContentId ?? ""}`;
  const activeStep: GuidedStepId =
    stepOverride?.key === stepContextKey ? stepOverride.step : initialStep;

  const selectStep = useCallback(
    (nextStep: GuidedStepId) => {
      setStepOverride({ key: stepContextKey, step: nextStep });
    },
    [stepContextKey]
  );

  const [publishedNotes, setPublishedNotes] = useState<PublishedSubjectNote[]>(
    []
  );
  const [personalNotes, setPersonalNotes] = useState<PersonalSubjectNote[]>([]);
  const [instructorContents, setInstructorContents] = useState<
    StudyInstructorContent[]
  >([]);
  const [bestTestAccuracy, setBestTestAccuracy] = useState<number | null>(null);
  const [manualCompletedSteps, setManualCompletedSteps] = useState<{
    scope: string;
    oku: boolean;
    izle: boolean;
  }>({
    scope: `${selectedExam}:${subjectSlug}`,
    oku: false,
    izle: false,
  });
  const [resourcesLoading, setResourcesLoading] = useState(true);

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>("");
  const [selectedContentIdOverride, setSelectedContentIdOverride] = useState<
    string | null
  >(null);

  // Step 3 (3. Çöz) catalog state
  const [selectedRootCatSlug, setSelectedRootCatSlug] = useState<string>("");
  const [selectedSubCatSlug, setSelectedSubCatSlug] = useState<string>("");
  const [startingTestId, setStartingTestId] = useState<string | null>(null);
  const [testActionError, setTestActionError] = useState<string>("");

  useEffect(() => {
    if (authLoading || !examReady || !userId || !subjectSlug) return;
    let cancelled = false;

    async function loadSubjectResources() {
      setResourcesLoading(true);
      try {
        const canonicalName = examBranchName(selectedExam, subjectSlug);
        const subjectCandidates = Array.from(
          new Set(
            [subjectSlug, canonicalName]
              .filter((v): v is string => Boolean(v && v.trim()))
              .map((v) => v.trim())
          )
        );

        const subjectRowPromise = supabase
          .from("subjects")
          .select("id, slug")
          .eq("slug", subjectSlug)
          .maybeSingle();

        const publishedPromise = supabase
          .from("subject_notes")
          .select("id, subject_id, title, content, created_at")
          .in("subject_id", subjectCandidates)
          .order("created_at", { ascending: true });

        const personalPromise = supabase
          .from("student_subject_notes")
          .select("id, title, content, updated_at")
          .eq("user_id", userId)
          .eq("exam_type", selectedExam)
          .eq("subject_slug", subjectSlug)
          .order("updated_at", { ascending: false });

        const instructorPromise = fetchApprovedStudyContents({
          subjectSlug,
        });

        const [subjectRowRes, publishedRes, personalRes, approvedContents] =
          await Promise.all([
            subjectRowPromise,
            publishedPromise,
            personalPromise,
            instructorPromise,
          ]);

        if (cancelled) return;

        setPublishedNotes(
          publishedRes.error
            ? []
            : ((publishedRes.data ?? []) as PublishedSubjectNote[])
        );
        setPersonalNotes(
          personalRes.error
            ? []
            : ((personalRes.data ?? []) as PersonalSubjectNote[])
        );

        const mergedContents = [...approvedContents];
        if (
          standaloneContentRecord &&
          !mergedContents.some((item) => item.id === standaloneContentRecord.id)
        ) {
          mergedContents.unshift(standaloneContentRecord);
        }
        setInstructorContents(mergedContents);

        // Ustalık (%85 ve üzeri başarı) kontrolü: Bu derse ait tamamlanmış gerçek test oturumları
        const resolvedSubjectId = subjectRowRes.data?.id
          ? String(subjectRowRes.data.id)
          : standaloneContentRecord?.subject_id ?? null;

        if (resolvedSubjectId) {
          const [directSessionsRes, subjectExamTestsRes] = await Promise.all([
            supabase
              .from("test_sessions")
              .select("id, correct_count, wrong_count, empty_count")
              .eq("user_id", userId)
              .eq("exam_type", selectedExam)
              .eq("status", "completed")
              .eq("subject_id", resolvedSubjectId)
              .limit(50),
            supabase
              .from("exam_tests")
              .select("id")
              .eq("subject_id", resolvedSubjectId)
              .limit(200),
          ]);

          const examTestIds = (subjectExamTestsRes.data ?? [])
            .map((row) => String(row.id ?? ""))
            .filter(Boolean);

          const linkedSessionsRes =
            examTestIds.length > 0
              ? await supabase
                  .from("test_sessions")
                  .select("id, correct_count, wrong_count, empty_count")
                  .eq("user_id", userId)
                  .eq("exam_type", selectedExam)
                  .eq("status", "completed")
                  .in("exam_test_id", examTestIds)
                  .limit(50)
              : { data: [], error: null };

          if (cancelled) return;

          const allCompletedRows = [
            ...(directSessionsRes.data ?? []),
            ...(linkedSessionsRes.data ?? []),
          ];

          let highestAccuracy: number | null = null;
          const seenIds = new Set<string>();

          for (const row of allCompletedRows) {
            const sid = String(row.id ?? "");
            if (!sid || seenIds.has(sid)) continue;
            seenIds.add(sid);

            const correct = Number(row.correct_count ?? 0);
            const wrong = Number(row.wrong_count ?? 0);
            const empty = Number(row.empty_count ?? 0);
            const total = correct + wrong + empty;
            if (total <= 0) continue;

            const pct = Math.round((correct / total) * 100);
            if (highestAccuracy === null || pct > highestAccuracy) {
              highestAccuracy = pct;
            }
          }

          setBestTestAccuracy(highestAccuracy);
        } else {
          setBestTestAccuracy(null);
        }
      } finally {
        if (!cancelled) {
          setResourcesLoading(false);
        }
      }
    }

    void loadSubjectResources();

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    examReady,
    selectedExam,
    standaloneContentRecord,
    subjectSlug,
    userId,
  ]);

  const accessRevision = useCatalogAccessRefresh(userId);
  const catalogQuery = useCatalogSnapshot({
    userId,
    scope: "branch_test",
    examType: selectedExam.toLowerCase(),
    subjectSlug,
    accessRevision,
    enabled: !authLoading && examReady && Boolean(userId && subjectSlug),
  });

  const categories = useMemo<CatalogCategory[]>(
    () => catalogQuery.data?.categories ?? [],
    [catalogQuery.data?.categories]
  );

  const allTests = useMemo<CatalogTest[]>(
    () => catalogQuery.data?.tests ?? [],
    [catalogQuery.data?.tests]
  );

  const rootCategories = useMemo(
    () => categories.filter((cat) => !cat.parent_category_id),
    [categories]
  );

  const activeRootCategory = useMemo(() => {
    if (!selectedRootCatSlug) return null;
    return (
      rootCategories.find(
        (cat) =>
          cat.slug === selectedRootCatSlug ||
          String(cat.id) === selectedRootCatSlug
      ) ?? null
    );
  }, [rootCategories, selectedRootCatSlug]);

  const subCategories = useMemo(() => {
    if (!activeRootCategory) return [];
    return categories.filter(
      (cat) => cat.parent_category_id === activeRootCategory.id
    );
  }, [activeRootCategory, categories]);

  const activeSubCategory = useMemo(() => {
    if (!selectedSubCatSlug) return null;
    return (
      subCategories.find(
        (cat) =>
          cat.slug === selectedSubCatSlug ||
          String(cat.id) === selectedSubCatSlug
      ) ?? null
    );
  }, [selectedSubCatSlug, subCategories]);

  const categoryLabelById = useMemo(() => {
    const byId = new Map<string, CatalogCategory>();
    for (const cat of categories) byId.set(cat.id, cat);
    const labels = new Map<string, string>();
    for (const cat of categories) {
      const parent = cat.parent_category_id
        ? byId.get(cat.parent_category_id)
        : null;
      labels.set(cat.id, parent ? `${parent.name} · ${cat.name}` : cat.name);
    }
    return labels;
  }, [categories]);

  const filteredTests = useMemo(() => {
    if (activeSubCategory) {
      return allTests.filter((t) => t.category_id === activeSubCategory.id);
    }
    if (activeRootCategory) {
      const allowed = new Set<string>([
        activeRootCategory.id,
        ...subCategories.map((sub) => sub.id),
      ]);
      return allTests.filter(
        (t) => Boolean(t.category_id && allowed.has(t.category_id))
      );
    }
    return allTests;
  }, [activeRootCategory, activeSubCategory, allTests, subCategories]);

  const handleSelectTest = useCallback(
    async (test: CatalogTest) => {
      if (!userId || startingTestId) return;

      const requiresCredit =
        !test.is_free &&
        !test.is_unlocked &&
        Number(test.credit_cost ?? 0) > 0;

      if (requiresCredit) {
        const ok = await confirm({
          title: "Testi Krediyle Aç",
          description: `“${test.title || `Test ${test.test_no}`}” testi ${test.credit_cost} kredi karşılığında açılıp başlatılacak. Onaylıyor musunuz?`,
          confirmLabel: `${test.credit_cost} Krediyle Başlat`,
          cancelLabel: "Vazgeç",
        });
        if (!ok) return;
      }

      setTestActionError("");
      setStartingTestId(test.id);
      try {
        const sessionId = await startExamTestSession(userId, test.id);
        if (requiresCredit) {
          void refreshProfile();
        }
        router.push(`/panel/denemeler/${sessionId}`);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Test başlatılırken bir hata oluştu.";
        setTestActionError(message);
        toast({ message, variant: "error" });
      } finally {
        setStartingTestId(null);
      }
    },
    [confirm, refreshProfile, router, startingTestId, toast, userId]
  );

  // Ustalık Bazlı Otomatik Adım Tamamlama (%85 ve üzeri konu testi başarısı)
  const masteryAchieved =
    bestTestAccuracy !== null && bestTestAccuracy >= MASTERY_THRESHOLD_PERCENT;

  const currentScopeKey = `${selectedExam}:${subjectSlug}`;
  const stepCompletion = useMemo<Record<GuidedStepId, boolean>>(() => {
    const manualOku =
      manualCompletedSteps.scope === currentScopeKey &&
      manualCompletedSteps.oku;
    const manualIzle =
      manualCompletedSteps.scope === currentScopeKey &&
      manualCompletedSteps.izle;
    const anyCompletedCatalogTest =
      bestTestAccuracy !== null || allTests.some((t) => t.is_completed);

    return {
      oku: masteryAchieved || manualOku,
      izle: masteryAchieved || manualIzle,
      coz: masteryAchieved || anyCompletedCatalogTest,
    };
  }, [
    allTests,
    bestTestAccuracy,
    currentScopeKey,
    manualCompletedSteps,
    masteryAchieved,
  ]);

  const markManualStepCompleted = useCallback(
    (step: "oku" | "izle") => {
      setManualCompletedSteps((prev) => {
        const base =
          prev.scope === currentScopeKey
            ? prev
            : { scope: currentScopeKey, oku: false, izle: false };
        return { ...base, [step]: true };
      });
    },
    [currentScopeKey]
  );

  // Step 2: Konu filtresi + Öğrencinin tercih ettiği / öncelikli 1 Ana Eğitmen + Alternatifler
  const availableTopics = useMemo(() => {
    const topics = new Set<string>();
    for (const item of instructorContents) {
      if (item.topic_title) topics.add(item.topic_title);
    }
    return Array.from(topics);
  }, [instructorContents]);

  const topicFilteredContents = useMemo(() => {
    if (!selectedTopicFilter) return instructorContents;
    return instructorContents.filter(
      (item) => item.topic_title === selectedTopicFilter
    );
  }, [instructorContents, selectedTopicFilter]);

  const effectivePrimaryContentId =
    selectedContentIdOverride ?? focusedContentId ?? null;

  const primaryContent = useMemo<StudyInstructorContent | null>(() => {
    if (topicFilteredContents.length === 0) return null;

    if (effectivePrimaryContentId) {
      const matched = topicFilteredContents.find(
        (item) => item.id === effectivePrimaryContentId
      );
      if (matched) return matched;
    }

    const preferredInstructorId = readPreferredInstructorId(
      userId,
      subjectSlug
    );
    if (preferredInstructorId) {
      const preferredMatch = topicFilteredContents.find(
        (item) => item.instructor_id === preferredInstructorId
      );
      if (preferredMatch) return preferredMatch;
    }

    return (
      topicFilteredContents.find(
        (item) => item.content_type === "video" && item.has_full_access
      ) ?? topicFilteredContents[0]
    );
  }, [
    effectivePrimaryContentId,
    subjectSlug,
    topicFilteredContents,
    userId,
  ]);

  const alternativeContents = useMemo<StudyInstructorContent[]>(() => {
    if (!primaryContent) return [];
    const sameTopicPeers = primaryContent.topic_title
      ? topicFilteredContents.filter(
          (item) =>
            item.id !== primaryContent.id &&
            item.topic_title === primaryContent.topic_title
        )
      : [];
    if (sameTopicPeers.length > 0) return sameTopicPeers;
    return topicFilteredContents.filter((item) => item.id !== primaryContent.id);
  }, [primaryContent, topicFilteredContents]);

  const activePublishedNote = useMemo<PublishedSubjectNote | null>(() => {
    if (publishedNotes.length === 0) return null;
    if (selectedNoteId) {
      const found = publishedNotes.find((n) => n.id === selectedNoteId);
      if (found) return found;
    }
    return publishedNotes[0];
  }, [publishedNotes, selectedNoteId]);

  const subjectTitle =
    catalogQuery.data?.subject?.name ||
    standaloneContentRecord?.subject_name ||
    examBranchName(selectedExam, subjectSlug) ||
    subjectSlug;

  const curriculumWeight = useMemo(
    () => getCurriculumWeight(selectedExam, subjectSlug),
    [selectedExam, subjectSlug]
  );

  const examDisplayLabel =
    selectedExam === "DKAB" ? "DKAB ÖABT" : selectedExam;

  const handleSwitchInstructor = useCallback(
    (target: StudyInstructorContent) => {
      savePreferredInstructorId(userId, subjectSlug, target.instructor_id);
      if (mode === "content_watch") {
        router.push(`/panel/icerik-izle/${target.id}`);
      } else {
        setSelectedContentIdOverride(target.id);
      }
    },
    [mode, router, subjectSlug, userId]
  );

  return (
    <div className="mx-auto w-full max-w-5xl rounded-2xl bg-slate-50/70 pb-10 dark:bg-slate-950/40">
      {/* Üst Başlık ve Müfredat Ağırlığı */}
      <div>
        <Link
          href={
            mode === "content_watch" && subjectSlug
              ? `/panel/konu-ogren/${encodeURIComponent(subjectSlug)}`
              : "/panel/konu-ogren"
          }
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>
            {mode === "content_watch" && subjectSlug
              ? `${subjectTitle} Konu Akışına Dön`
              : "Konu Öğren Merkezine Dön"}
          </span>
        </Link>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
            {examDisplayLabel}
          </span>

          {curriculumWeight.sectionTag ? (
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              {curriculumWeight.sectionTag}
            </span>
          ) : null}

          <span
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${getPriorityBadgeClasses(
              curriculumWeight.tier
            )}`}
          >
            {curriculumWeight.priorityLabel}
          </span>

          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            {curriculumWeight.weightLabel}
          </span>
        </div>

        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          {subjectTitle}
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">
          Adımları sırayla takip edebilir veya istediğiniz sekmeye doğrudan
          tıklayarak geçiş yapabilirsiniz.
        </p>
      </div>

      {/* Ustalık Bazlı Sıralı Adımlar (Stepper: 1. Oku -> 2. İzle -> 3. Çöz) */}
      <nav
        aria-label="Konu çalışma adımları"
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900"
      >
        <ol className="grid gap-2 sm:grid-cols-3">
          {STEP_META.map((step, index) => {
            const Icon = step.icon;
            const isActive = activeStep === step.id;
            const isCompleted = stepCompletion[step.id];

            return (
              <li key={step.id} className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => selectStep(step.id)}
                  aria-current={isActive ? "step" : undefined}
                  className={[
                    "flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-slate-600",
                    isActive
                      ? "bg-slate-100 text-slate-950 dark:bg-slate-800/80 dark:text-white"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/40 dark:hover:text-white",
                  ].join(" ")}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={[
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors",
                        isCompleted
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-400"
                          : isActive
                            ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                            : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400",
                      ].join(" ")}
                    >
                      {isCompleted ? (
                        <CheckCircle2
                          size={18}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {step.shortTitle}
                        </p>
                        {isCompleted ? (
                          <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                            Tamamlandı
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {step.subtitle}
                      </p>
                    </div>
                  </div>
                </button>

                {index < STEP_META.length - 1 ? (
                  <ChevronRight
                    size={15}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="mx-0.5 hidden shrink-0 text-slate-400 dark:text-slate-600 sm:block"
                  />
                ) : null}
              </li>
            );
          })}
        </ol>

        {masteryAchieved && bestTestAccuracy !== null ? (
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300">
            <CheckCircle2
              size={15}
              strokeWidth={1.75}
              className="shrink-0"
              aria-hidden="true"
            />
            <span>
              Konu testini <strong>%{bestTestAccuracy}</strong> başarıyla
              tamamladığınız için <strong>1. Oku</strong> ve{" "}
              <strong>2. İzle</strong> adımları ustalık kapsamında otomatik
              olarak tamamlandı işaretlendi.
            </span>
          </div>
        ) : null}
      </nav>

      {/* ============================================================
          ADIM 1: 1. OKU (Konu Özeti ve Kişisel Ders Notları)
         ============================================================ */}
      {activeStep === "oku" ? (
        <section aria-label="1. Oku: Konu özeti ve notlar" className="mt-6 space-y-5">
          {resourcesLoading ? (
            <div className="animate-pulse space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="h-5 w-48 rounded bg-slate-100 dark:bg-slate-800" />
              <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800" />
              <div className="h-4 w-5/6 rounded bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : publishedNotes.length > 0 && activePublishedNote ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
              {publishedNotes.length > 1 ? (
                <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
                  {publishedNotes.map((note) => {
                    const active = note.id === activePublishedNote.id;
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => setSelectedNoteId(note.id)}
                        className={[
                          "rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                          active
                            ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:text-white",
                        ].join(" ")}
                      >
                        {note.title}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <BookOpen size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Yayınlanmış Ders Özeti</span>
              </div>

              <h2 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
                {activePublishedNote.title}
              </h2>

              <div className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-700 dark:text-slate-200">
                {activePublishedNote.content}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                  <BookOpen size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Bu ders için yayınlanmış hazır özet henüz eklenmedi
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
                    Kendi çalışma notunuzu oluşturabilir veya doğrudan{" "}
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      2. İzle
                    </strong>{" "}
                    ve{" "}
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      3. Çöz
                    </strong>{" "}
                    adımlarına geçebilirsiniz.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Kişisel Ders Notları */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Kişisel Ders Notlarım
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
                  {subjectTitle} çalışırken aldığınız kişisel tekrar notları.
                </p>
              </div>

              <Link
                href={`/panel/calisma/notlar?ders=${encodeURIComponent(
                  subjectSlug
                )}&yeni=1`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-700"
              >
                <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Not Ekle</span>
              </Link>
            </div>

            {personalNotes.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {personalNotes.slice(0, 3).map((note) => (
                  <Link
                    key={note.id}
                    href={`/panel/calisma/notlar?ders=${encodeURIComponent(
                      subjectSlug
                    )}`}
                    className="block rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700"
                  >
                    <div className="flex items-center gap-2">
                      <FileText
                        size={15}
                        strokeWidth={1.75}
                        className="shrink-0 text-slate-500 dark:text-slate-400"
                        aria-hidden="true"
                      />
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {note.title}
                      </p>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600 dark:text-slate-400">
                      {note.content}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Bu ders için henüz kişisel bir not kaydetmediniz.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => selectStep("coz")}
              className="text-xs font-semibold text-slate-600 transition hover:text-slate-950 dark:text-slate-400 dark:hover:text-white sm:text-sm"
            >
              Doğrudan testlere geç (3. Çöz)
            </button>

            <button
              type="button"
              onClick={() => {
                markManualStepCompleted("oku");
                selectStep("izle");
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
            >
              <span>2. Adıma Geç: Konu Anlatımını İzle</span>
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </section>
      ) : null}

      {/* ============================================================
          ADIM 2: 2. İZLE (Tek Ana Eğitmen + Alternatif Eğitmenler)
         ============================================================ */}
      {activeStep === "izle" ? (
        <section aria-label="2. İzle: Eğitmen anlatımı" className="mt-6 space-y-5">
          {availableTopics.length > 1 ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedTopicFilter("")}
                className={[
                  "rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                  !selectedTopicFilter
                    ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white",
                ].join(" ")}
              >
                Tüm Konular
              </button>
              {availableTopics.map((topic) => {
                const active = selectedTopicFilter === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setSelectedTopicFilter(topic)}
                    className={[
                      "rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                      active
                        ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white",
                    ].join(" ")}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          ) : null}

          {resourcesLoading ? (
            <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="h-5 w-44 rounded bg-slate-100 dark:bg-slate-800" />
              <div className="mt-4 aspect-video w-full rounded-2xl bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : primaryContent ? (
            <>
              {/* Ekranda YALNIZCA 1 Ana Eğitmenin İçeriği Açık Gösterilir */}
              <GuidedInstructorMediaCard
                content={primaryContent}
                subjectTitle={subjectTitle}
                onMarkWatched={() => markManualStepCompleted("izle")}
                onProceedToPractice={() => selectStep("coz")}
                standaloneWatchHref={
                  mode === "subject_detail"
                    ? `/panel/icerik-izle/${primaryContent.id}`
                    : null
                }
              />

              {/* Aynı Konuda Birden Fazla Eğitmen Varsa: Kompakt "Alternatif Eğitmenler" Listesi */}
              {alternativeContents.length > 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                        <Users size={17} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          Alternatif Eğitmenler
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Aynı konuyu farklı bir eğitmenin anlatımıyla
                          açabilirsiniz.
                        </p>
                      </div>
                    </div>

                    <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                      {alternativeContents.length} alternatif
                    </span>
                  </div>

                  <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950">
                    {alternativeContents.map((alt) => {
                      const accessBadge = alt.has_full_access
                        ? alt.price <= 0 && !alt.is_premium
                          ? "Ücretsiz"
                          : "Erişime Açık"
                        : alt.price > 0
                          ? formatTlPrice(alt.price)
                          : "Premium";

                      return (
                        <div
                          key={alt.id}
                          className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white">
                              {alt.instructor_name
                                .charAt(0)
                                .toLocaleUpperCase("tr-TR")}
                            </span>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                  {alt.instructor_name}
                                </p>
                                <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                  {accessBadge}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
                                {alt.title}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleSwitchInstructor(alt)}
                            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-slate-300 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700"
                          >
                            <PlayCircle
                              size={15}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>Bu Anlatıma Geç</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                    <PlayCircle
                      size={20}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {subjectTitle} için onaylanmış video anlatım henüz yayınlanmadı
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
                      1. Oku adımındaki konu özetlerini inceleyebilir veya
                      doğrudan 3. Çöz adımındaki konu testleriyle ustalığınızı
                      doğrulayabilirsiniz.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => selectStep("coz")}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
                >
                  <span>3. Adıma Geç: Testleri Çöz</span>
                  <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* ============================================================
          ADIM 3: 3. ÇÖZ (Konu Pekiştirme Testleri & %85 Ustalık Hedefi)
         ============================================================ */}
      {activeStep === "coz" ? (
        <section aria-label="3. Çöz: Konu pekiştirme testleri" className="mt-6 space-y-4">
          {!masteryAchieved ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 sm:text-sm">
              Bu dersteki herhangi bir konu testini{" "}
              <strong className="font-bold text-slate-900 dark:text-white">
                %{MASTERY_THRESHOLD_PERCENT} ve üzeri
              </strong>{" "}
              başarıyla tamamladığınızda <strong>1. Oku</strong> ve{" "}
              <strong>2. İzle</strong> adımları da otomatik olarak tamamlandı
              işaretlenir.
            </div>
          ) : null}

          {testActionError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300"
            >
              <CircleAlert
                size={18}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span>{testActionError}</span>
            </div>
          ) : null}

          {rootCategories.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRootCatSlug("");
                    setSelectedSubCatSlug("");
                  }}
                  className={[
                    "rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                    !activeRootCategory
                      ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:text-white",
                  ].join(" ")}
                >
                  Tüm Testler ({allTests.length})
                </button>

                {rootCategories.map((cat) => {
                  const active = activeRootCategory?.id === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedRootCatSlug(cat.slug || String(cat.id));
                        setSelectedSubCatSlug("");
                      }}
                      className={[
                        "rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                        active
                          ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:text-white",
                      ].join(" ")}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>

              {subCategories.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedSubCatSlug("")}
                    className={[
                      "rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                      !activeSubCategory
                        ? "border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        : "border-slate-200 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white",
                    ].join(" ")}
                  >
                    Tüm Alt Konular
                  </button>
                  {subCategories.map((sub) => {
                    const active = activeSubCategory?.id === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() =>
                          setSelectedSubCatSlug(sub.slug || String(sub.id))
                        }
                        className={[
                          "rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                          active
                            ? "border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            : "border-slate-200 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white",
                        ].join(" ")}
                      >
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          {catalogQuery.isPending ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-16 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                />
              ))}
            </div>
          ) : (
            <CatalogTestAccordionList
              tests={filteredTests}
              categoryLabelById={categoryLabelById}
              startingTestId={startingTestId}
              onSelectTest={handleSelectTest}
              emptyTitle="Bu seçimde henüz aktif konu testi bulunmuyor"
              emptyDescription="Farklı bir kategori seçebilir veya diğer ders adımlarına göz atabilirsiniz."
            />
          )}
        </section>
      ) : null}
    </div>
  );
}
