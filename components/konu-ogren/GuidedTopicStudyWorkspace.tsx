"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  CircleHelp,
  FileCheck2,
  FileText,
  PlayCircle,
  Plus,
  RotateCcw,
  UserRound,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import CatalogTestAccordionList from "@/components/catalog/CatalogTestAccordionList";
import TekrarBekleyenlerTab from "@/components/hata-defteri/TekrarBekleyenlerTab";
import GuidedInstructorMediaCard from "@/components/konu-ogren/GuidedInstructorMediaCard";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import type {
  CatalogCategory,
  CatalogTest,
} from "@/lib/catalogSnapshotQuery";
import { examBranchName } from "@/lib/exams";
import {
  fetchApprovedStudyContents,
  formatTlPrice,
  type GuidedStepId,
  type PublishedSubjectNote,
  type StudyInstructorContent,
} from "@/lib/guided-study";
import {
  fetchCompletedBranchTestIds,
  fetchGuidedTopicContents,
  saveTopicContentProgress,
  saveTopicReadingProgress,
  saveTopicVideoCompletion,
  type TopicContentProgress,
} from "@/lib/guided-topic-learning";
import { startExamTestSession } from "@/lib/startExamTestSession";
import { supabase } from "@/lib/supabaseClient";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";
import { useCatalogSnapshot } from "@/lib/useCatalogSnapshot";

type PersonalSubjectNote = {
  id: string;
  title: string;
  content: string;
  updated_at: string;
};

type VideoResourceTab = "anlatim" | "notlar" | "sorular" | "test" | "tekrar";

const VIDEO_RESOURCE_TABS: readonly {
  id: VideoResourceTab;
  title: string;
  icon: typeof BookOpen;
}[] = [
  { id: "anlatim", title: "Konu anlatımı", icon: BookOpen },
  { id: "notlar", title: "Ders notları", icon: FileText },
  { id: "sorular", title: "Sorular", icon: CircleHelp },
  { id: "test", title: "Konu testi", icon: FileCheck2 },
  { id: "tekrar", title: "Tekrar", icon: RotateCcw },
];

function renderStudyText(content: string): React.ReactNode[] {
  const blocks: React.ReactNode[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let orderedList = false;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push(
      <p
        key={`paragraph-${blocks.length}`}
        className="mb-5 last:mb-0"
      >
        {paragraph.join(" ")}
      </p>
    );
    paragraph = [];
  };

  const flushList = () => {
    if (listItems.length === 0) return;
    const List = orderedList ? "ol" : "ul";
    blocks.push(
      <List
        key={`list-${blocks.length}`}
        className={`mb-5 list-inside space-y-2 pl-1 last:mb-0 ${
          orderedList ? "list-decimal" : "list-disc"
        }`}
      >
        {listItems.map((item, index) => (
          <li key={`${blocks.length}-${index}`}>{item}</li>
        ))}
      </List>
    );
    listItems = [];
  };

  for (const rawLine of content.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const Heading = heading[1].length === 1 ? "h3" : heading[1].length === 2 ? "h4" : "h5";
      blocks.push(
        <Heading
          key={`heading-${blocks.length}`}
          className="mb-3 mt-8 first:mt-0 font-bold tracking-tight text-[var(--ts-text)]"
        >
          {heading[2]}
        </Heading>
      );
      continue;
    }

    const listItem = /^([-*•]|\d+[.)])\s+(.+)$/.exec(line);
    if (listItem) {
      flushParagraph();
      const nextIsOrdered = /^\d/.test(listItem[1]);
      if (listItems.length > 0 && orderedList !== nextIsOrdered) flushList();
      orderedList = nextIsOrdered;
      listItems.push(listItem[2]);
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

interface GuidedTopicStudyWorkspaceProps {
  subjectSlug: string;
  initialStep: GuidedStepId;
  focusedContentId?: string | null;
  standaloneContentRecord?: StudyInstructorContent | null;
  mode: "subject_detail" | "content_watch";
  categoryId?: string | null;
  instructorId?: string | null;
  instructorName?: string | null;
  topicTitle?: string | null;
  readingCompletedAt?: string | null;
  onReadingCompleted?: (completedAt: string | null) => void;
  onVideoCompleted?: (completedAt: string) => void;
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
    shortTitle: "Konu kitabı",
    subtitle: "Özet ve yazılı kaynaklar",
    icon: BookOpen,
  },
  {
    id: "izle",
    stepNo: 2,
    shortTitle: "Video ders",
    subtitle: "Hocanın konu anlatımı",
    icon: PlayCircle,
  },
  {
    id: "coz",
    stepNo: 3,
    shortTitle: "Konu testleri",
    subtitle: "Öğrendiklerini pekiştir",
    icon: FileCheck2,
  },
] as const;

export default function GuidedTopicStudyWorkspace({
  subjectSlug,
  initialStep,
  focusedContentId = null,
  standaloneContentRecord = null,
  mode,
  categoryId = null,
  instructorId = null,
  instructorName = null,
  topicTitle = null,
  readingCompletedAt = null,
  onReadingCompleted,
  onVideoCompleted,
}: GuidedTopicStudyWorkspaceProps) {
  const router = useRouter();
  const { user, loading: authLoading, refreshProfile } = useAuth();
  const { selectedExam, examReady } = useExam();
  const { confirm, toast } = useAppFeedback();

  const userId = user?.id;
  const resourceContextKey = `${subjectSlug}:${categoryId ?? ""}:${instructorId ?? ""}`;

  const [stepOverride, setStepOverride] = useState<{
    key: string;
    step: GuidedStepId;
  } | null>(null);

  const stepContextKey = `${subjectSlug}:${categoryId ?? ""}:${instructorId ?? ""}:${initialStep}:${focusedContentId ?? ""}`;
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
  const [contentProgress, setContentProgress] = useState<
    Map<string, TopicContentProgress>
  >(() => new Map());
  const [resourcesLoading, setResourcesLoading] = useState(true);
  const [resourceError, setResourceError] = useState<string | null>(null);
  const progressBucketByContent = useRef(new Map<string, number>());

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [topicFilterSelection, setTopicFilterSelection] = useState<{
    key: string;
    value: string;
  } | null>(null);
  const selectedTopicFilter =
    topicFilterSelection?.key === resourceContextKey
      ? topicFilterSelection.value
      : "";
  const setSelectedTopicFilter = useCallback(
    (value: string) => setTopicFilterSelection({ key: resourceContextKey, value }),
    [resourceContextKey]
  );
  const [videoResourceSelection, setVideoResourceSelection] = useState<{
    key: string;
    value: VideoResourceTab;
  } | null>(null);
  const videoResourceTab =
    videoResourceSelection?.key === resourceContextKey
      ? videoResourceSelection.value
      : "anlatim";
  const setVideoResourceTab = useCallback(
    (value: VideoResourceTab) =>
      setVideoResourceSelection({ key: resourceContextKey, value }),
    [resourceContextKey]
  );
  const [contentOverrideSelection, setContentOverrideSelection] = useState<{
    key: string;
    value: string;
  } | null>(null);
  const selectedContentIdOverride =
    contentOverrideSelection?.key === resourceContextKey
      ? contentOverrideSelection.value
      : null;
  const setSelectedContentIdOverride = useCallback(
    (value: string | null) =>
      setContentOverrideSelection(
        value ? { key: resourceContextKey, value } : null
      ),
    [resourceContextKey]
  );

  // Step 3 (3. Çöz) catalog state
  const [selectedRootCatSlug, setSelectedRootCatSlug] = useState<string>("");
  const [selectedSubCatSlug, setSelectedSubCatSlug] = useState<string>("");
  const [startingTestId, setStartingTestId] = useState<string | null>(null);
  const [testActionError, setTestActionError] = useState<string>("");
  const [completedTestState, setCompletedTestState] = useState<{
    scope: string;
    ids: Set<string>;
  }>({ scope: "", ids: new Set() });

  useEffect(() => {
    if (authLoading || !examReady || !userId || !subjectSlug) return;
    let cancelled = false;

    async function loadSubjectResources() {
      setResourcesLoading(true);
      setResourceError(null);
      setContentProgress(new Map());
      try {
        const canonicalName = examBranchName(selectedExam, subjectSlug);
        const subjectCandidates = Array.from(
          new Set(
            [subjectSlug, canonicalName]
              .filter((v): v is string => Boolean(v && v.trim()))
              .map((v) => v.trim())
          )
        );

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

        const instructorPromise = categoryId
          ? instructorId
            ? fetchGuidedTopicContents(
                categoryId,
                instructorId,
                instructorName ?? undefined
              )
            : Promise.resolve([])
          : fetchApprovedStudyContents({ subjectSlug });

        const [publishedRes, personalRes, approvedContents] = await Promise.all([
          publishedPromise,
          personalPromise,
          instructorPromise,
        ]);

        if (cancelled) return;

        const queryErrors = [
          publishedRes.error ? "Yayınlanmış ders notları yüklenemedi." : null,
          personalRes.error ? "Kişisel ders notları yüklenemedi." : null,
        ].filter((message): message is string => Boolean(message));
        if (queryErrors.length > 0) setResourceError(queryErrors.join(" "));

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

        if (categoryId && userId && mergedContents.length > 0) {
          const videoIds = mergedContents
            .filter((item) => item.content_type === "video")
            .map((item) => item.id);
          if (videoIds.length > 0) {
            const { data: progressRows, error: progressError } = await supabase
              .from("topic_content_progress")
              .select(
                "content_id, position_seconds, duration_seconds, completed_at"
              )
              .eq("user_id", userId)
              .in("content_id", videoIds);
            if (progressError) throw new Error(progressError.message);
            const nextProgress = new Map<string, TopicContentProgress>();
            for (const row of progressRows ?? []) {
              nextProgress.set(String(row.content_id), {
                content_id: String(row.content_id),
                position_seconds: Number(row.position_seconds ?? 0),
                duration_seconds: Number(row.duration_seconds ?? 0),
                completed_at:
                  typeof row.completed_at === "string"
                    ? row.completed_at
                    : null,
              });
            }
            if (!cancelled) setContentProgress(nextProgress);
          }
        } else {
          setContentProgress(new Map());
        }
      } catch (error) {
        if (!cancelled) {
          setResourceError(
            error instanceof Error
              ? error.message
              : "Ders materyalleri yüklenemedi."
          );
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
    categoryId,
    instructorId,
    instructorName,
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

  const rawTests = useMemo<CatalogTest[]>(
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
  const allTests = useMemo(
    () =>
      rawTests.map((test) =>
        completedTestIds.has(test.id)
          ? { ...test, is_completed: true }
          : test
      ),
    [completedTestIds, rawTests]
  );

  useEffect(() => {
    if (!userId || !examReady) return;
    let cancelled = false;
    void fetchCompletedBranchTestIds({
      userId,
      examType: selectedExam,
      testIds: rawTests.map((test) => test.id),
    })
      .then((ids) => {
        if (!cancelled) setCompletedTestState({ scope: testProgressScope, ids });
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
    rawTests,
    selectedExam,
    testProgressScope,
    toast,
    userId,
  ]);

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
    if (categoryId) {
      const allowed = new Set<string>([categoryId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const category of categories) {
          if (
            category.parent_category_id &&
            allowed.has(category.parent_category_id) &&
            !allowed.has(category.id)
          ) {
            allowed.add(category.id);
            changed = true;
          }
        }
      }
      return allTests.filter(
        (test) => Boolean(test.category_id && allowed.has(test.category_id))
      );
    }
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
  }, [
    activeRootCategory,
    activeSubCategory,
    allTests,
    categories,
    categoryId,
    subCategories,
  ]);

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

  // Step 2: Topic grouping & Primary vs Alternative Instructors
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

  const stepContents = useMemo(
    () =>
      categoryId
        ? topicFilteredContents.filter(
            (item) => item.content_type === "video"
          )
        : topicFilteredContents,
    [categoryId, topicFilteredContents]
  );

  const effectivePrimaryContentId =
    selectedContentIdOverride ?? focusedContentId ?? null;

  const primaryContent = useMemo<StudyInstructorContent | null>(() => {
    if (stepContents.length === 0) return null;
    if (effectivePrimaryContentId) {
      const matched = stepContents.find(
        (item) => item.id === effectivePrimaryContentId
      );
      if (matched) return matched;
    }
    // Prefer an accessible video first, otherwise the first approved content
    return (
      stepContents.find(
        (item) => item.content_type === "video" && item.has_full_access
      ) ?? stepContents[0]
    );
  }, [effectivePrimaryContentId, stepContents]);

  // Same-topic (or same-subject when topic_title is null) alternative instructors
  const alternativeContents = useMemo<StudyInstructorContent[]>(() => {
    if (!primaryContent) return [];
    const sameTopicPeers = primaryContent.topic_title
      ? stepContents.filter(
          (item) =>
            item.id !== primaryContent.id &&
            item.topic_title === primaryContent.topic_title
        )
      : [];
    if (sameTopicPeers.length > 0) return sameTopicPeers;
    return stepContents.filter((item) => item.id !== primaryContent.id);
  }, [primaryContent, stepContents]);

  const topicBookContents = useMemo(
    () =>
      categoryId
        ? instructorContents.filter((item) => item.content_type === "book_pdf")
        : [],
    [categoryId, instructorContents]
  );
  const topicQuestionBanks = useMemo(
    () =>
      categoryId
        ? instructorContents.filter(
            (item) => item.content_type === "question_bank"
          )
        : [],
    [categoryId, instructorContents]
  );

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

  const saveVideoProgress = useCallback(
    (contentId: string, positionSeconds: number, durationSeconds: number) => {
      if (!userId || !categoryId) return;
      const bucket = Math.floor(positionSeconds / 15);
      if (bucket <= (progressBucketByContent.current.get(contentId) ?? -1)) {
        return;
      }
      progressBucketByContent.current.set(contentId, bucket);
      void saveTopicContentProgress({
        userId,
        contentId,
        positionSeconds,
        durationSeconds,
      })
        .then(() => {
          setContentProgress((previous) => {
            const next = new Map(previous);
            next.set(contentId, {
              content_id: contentId,
              position_seconds: Math.floor(positionSeconds),
              duration_seconds: Math.floor(durationSeconds),
              completed_at: previous.get(contentId)?.completed_at ?? null,
            });
            return next;
          });
        })
        .catch((error: unknown) => {
          toast({
            message:
              error instanceof Error
                ? `Video ilerlemesi kaydedilemedi: ${error.message}`
                : "Video ilerlemesi kaydedilemedi.",
            variant: "error",
          });
        });
    },
    [categoryId, toast, userId]
  );

  const markVideoCompleted = useCallback(
    (contentId: string, durationSeconds: number) => {
      if (!userId || !categoryId) return;
      void Promise.all([
        saveTopicContentProgress({
          userId,
          contentId,
          positionSeconds: durationSeconds,
          durationSeconds,
          completed: true,
        }),
        saveTopicVideoCompletion({
          userId,
          examType: selectedExam,
          categoryId,
        }),
      ])
        .then(() => {
          const completedAt = new Date().toISOString();
          setContentProgress((previous) => {
            const next = new Map(previous);
            next.set(contentId, {
              content_id: contentId,
              position_seconds: Math.floor(durationSeconds),
              duration_seconds: Math.floor(durationSeconds),
              completed_at: completedAt,
            });
            return next;
          });
          onVideoCompleted?.(completedAt);
        })
        .catch((error: unknown) => {
          toast({
            message:
              error instanceof Error
                ? `Video tamamlanması kaydedilemedi: ${error.message}`
                : "Video tamamlanması kaydedilemedi.",
            variant: "error",
          });
        });
    },
    [categoryId, onVideoCompleted, selectedExam, toast, userId]
  );

  const toggleReadingComplete = useCallback(async () => {
    if (!userId || !categoryId || !onReadingCompleted) return;
    const nextCompletedAt = readingCompletedAt ? null : new Date().toISOString();
    try {
      await saveTopicReadingProgress({
        userId,
        examType: selectedExam,
        categoryId,
        completed: Boolean(nextCompletedAt),
      });
      onReadingCompleted(nextCompletedAt);
    } catch (error) {
      toast({
        message:
          error instanceof Error
            ? `Okuma ilerlemesi kaydedilemedi: ${error.message}`
            : "Okuma ilerlemesi kaydedilemedi.",
        variant: "error",
      });
    }
  }, [
    categoryId,
    onReadingCompleted,
    readingCompletedAt,
    selectedExam,
    toast,
    userId,
  ]);

  const examDisplayLabel =
    selectedExam === "DKAB" ? "DKAB ÖABT" : selectedExam;

  const handleSwitchInstructor = useCallback(
    (target: StudyInstructorContent) => {
      if (mode === "content_watch") {
        router.push(`/panel/icerik-izle/${target.id}`);
      } else {
        setSelectedContentIdOverride(target.id);
      }
    },
    [mode, router, setSelectedContentIdOverride]
  );

  return (
    <div className="mx-auto w-full max-w-6xl pb-10">
      {/* Üst Geri Dönüş & Müfredat Ağırlığı Başlığı */}
      <div>
        <Link
          href={
            categoryId
              ? `/panel/konu-ogren/${encodeURIComponent(subjectSlug)}`
              : mode === "content_watch" && subjectSlug
              ? `/panel/konu-ogren/${encodeURIComponent(subjectSlug)}`
              : "/panel/konu-ogren"
          }
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ts-text-secondary)] transition hover:text-[var(--ts-text)]"
        >
          <ArrowLeft size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>
            {categoryId
              ? `${subjectTitle} Konularına Dön`
              : mode === "content_watch" && subjectSlug
              ? `${subjectTitle} Konu Akışına Dön`
              : "Konu Öğren Merkezine Dön"}
          </span>
        </Link>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-[var(--ts-brand-soft)] px-2.5 py-1 text-xs font-bold text-[var(--ts-brand-strong)]">
            {examDisplayLabel}
          </span>
          {instructorName ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ts-text-secondary)]">
              <UserRound size={13} aria-hidden="true" />
              {instructorName}
            </span>
          ) : null}
        </div>

        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[var(--ts-text)] sm:text-3xl">
          {topicTitle ?? subjectTitle}
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-[var(--ts-text-secondary)]">
          {categoryId
            ? "Konu kitabı, video dersi ve testler arasında istediğiniz sırayla ilerleyin."
            : "Ders notlarını ve testleri ihtiyacınıza göre seçin."}
        </p>
      </div>

      {/* 1. Oku -> 2. İzle -> 3. Çöz Rehberli Stepper (Serbest Geçiş Destekli) */}
      <nav
        aria-label="Konu çalışma adımları"
        className="mt-5 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-1.5"
      >
        <ol className="grid grid-cols-3 gap-1">
          {STEP_META.map((step) => {
            const Icon = step.icon;
            const isActive = activeStep === step.id;

            return (
              <li key={step.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => selectStep(step.id)}
                  aria-current={isActive ? "step" : undefined}
                  className={[
                    "flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-2 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)] sm:justify-start sm:px-3",
                    isActive
                      ? "bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]"
                      : "text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)]",
                  ].join(" ")}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={[
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                        isActive
                          ? "bg-[var(--ts-brand)] text-white"
                          : "bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)]",
                      ].join(" ")}
                    >
                      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                    </span>

                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[var(--ts-text)] sm:text-sm">
                        {step.shortTitle}
                      </p>
                      <p className="hidden truncate text-xs text-[var(--ts-text-secondary)] lg:block">
                        {step.subtitle}
                      </p>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* ============================================================
          ADIM 1: 1. OKU (Konu Özetleri ve Kişisel Ders Notları)
         ============================================================ */}
      {activeStep === "oku" ? (
        <section aria-label="Konu kitabı ve özet" className="mt-5 space-y-4">
          {resourceError ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300"
            >
              Materyaller yüklenemedi. {resourceError}
            </div>
          ) : null}
          {resourcesLoading ? (
            <div className="animate-pulse rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-6">
              <div className="h-5 w-48 rounded bg-[var(--ts-surface-soft)]" />
              <div className="mt-5 h-4 w-full rounded bg-[var(--ts-surface-soft)]" />
              <div className="mt-3 h-4 w-5/6 rounded bg-[var(--ts-surface-soft)]" />
              <div className="mt-3 h-4 w-2/3 rounded bg-[var(--ts-surface-soft)]" />
            </div>
          ) : publishedNotes.length > 0 && activePublishedNote ? (
            <article className="overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]">
              {publishedNotes.length > 1 ? (
                <div className="flex flex-wrap gap-2 border-b border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 py-3 sm:px-7">
                  {publishedNotes.map((note) => {
                    const active = note.id === activePublishedNote.id;
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => setSelectedNoteId(note.id)}
                        className={[
                          "rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                          active
                            ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                            : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]",
                        ].join(" ")}
                      >
                        {note.title}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <div className="px-5 py-6 sm:px-8 sm:py-8">
                <div className="mx-auto max-w-3xl">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-[var(--ts-brand-strong)]">
                    <BookOpen size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>Yayınlanmış ders özeti</span>
                  </div>

                  <h2 className="mt-3 text-xl font-extrabold tracking-tight text-[var(--ts-text)] sm:text-2xl">
                    {activePublishedNote.title}
                  </h2>

                  <div className="mt-6 text-[15px] leading-8 text-[var(--ts-text)] sm:text-base">
                    {activePublishedNote.content.trim() ? (
                      renderStudyText(activePublishedNote.content)
                    ) : (
                      <p className="text-sm text-[var(--ts-text-secondary)]">
                        Bu özet için henüz metin içeriği eklenmemiş.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ) : (
            <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-6">
              <div className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
                  <BookOpen size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[var(--ts-text)]">
                    Bu ders için yayınlanmış hazır özet henüz eklenmedi
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-[var(--ts-text-secondary)]">
                    Kendi çalışma notunuzu oluşturabilir veya doğrudan{" "}
                    <strong className="font-semibold text-[var(--ts-text)]">
                      Video ders
                    </strong>{" "}
                    ve{" "}
                    <strong className="font-semibold text-[var(--ts-text)]">
                      konu testleri
                    </strong>{" "}
                    adımlarına geçebilirsiniz.
                  </p>
                </div>
              </div>
            </div>
          )}

          {topicBookContents.length > 0 ? (
            <div className="space-y-3">
              <h2 className="text-base font-bold text-[var(--ts-text)]">
                Hocanın dijital kitap ve kaynakları
              </h2>
              {topicBookContents.map((content) => (
                <GuidedInstructorMediaCard
                  key={content.id}
                  content={content}
                  subjectTitle={topicTitle ?? subjectTitle}
                  inlineDocument
                />
              ))}
            </div>
          ) : null}

          {categoryId &&
          onReadingCompleted &&
          (publishedNotes.length > 0 || topicBookContents.length > 0) ? (
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5">
                <CheckCircle2
                  size={18}
                  className={
                    readingCompletedAt
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-[var(--ts-muted)]"
                  }
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-bold text-[var(--ts-text)]">
                    {readingCompletedAt
                      ? "Okuma adımı tamamlandı"
                      : "Okuma adımını tamamlandı olarak işaretle"}
                  </p>
                  <p className="text-xs text-[var(--ts-text-secondary)]">
                    İlerlemeniz hoca değişse de korunur.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void toggleReadingComplete()}
                className="min-h-10 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 py-2 text-xs font-bold text-[var(--ts-text)] hover:border-[var(--ts-border-strong)]"
              >
                {readingCompletedAt ? "Tamamlandı işaretini kaldır" : "Tamamladım"}
              </button>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)]">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-[var(--ts-text)]">
                  Kişisel notlarım
                </h3>
                <p className="mt-0.5 text-xs text-[var(--ts-text-secondary)]">
                  {personalNotes.length} kayıtlı not
                </p>
              </div>
              <Link
                href={`/panel/calisma/notlar?ders=${encodeURIComponent(
                  subjectSlug
                )}&yeni=1`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ts-text)] transition hover:border-[var(--ts-border-strong)]"
              >
                <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Not ekle</span>
              </Link>
            </div>

            {personalNotes.length > 0 ? (
              <details className="border-t border-[var(--ts-border)]">
                <summary className="cursor-pointer px-4 py-2.5 text-xs font-semibold text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)]">
                  Son notları görüntüle
                </summary>
                <div className="space-y-2 border-t border-[var(--ts-border)] p-3 sm:p-4">
                  {personalNotes.slice(0, 3).map((note) => (
                    <Link
                      key={note.id}
                      href={`/panel/calisma/notlar?ders=${encodeURIComponent(
                        subjectSlug
                      )}`}
                      className="block rounded-lg bg-[var(--ts-surface-soft)] p-3 transition hover:bg-[var(--ts-surface-muted)]"
                    >
                      <div className="flex items-center gap-2">
                        <FileText
                          size={15}
                          strokeWidth={1.75}
                          className="shrink-0 text-[var(--ts-text-secondary)]"
                          aria-hidden="true"
                        />
                        <p className="truncate text-sm font-bold text-[var(--ts-text)]">
                          {note.title}
                        </p>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--ts-text-secondary)]">
                        {note.content}
                      </p>
                    </Link>
                  ))}
                </div>
              </details>
            ) : (
              <p className="border-t border-[var(--ts-border)] px-4 py-3 text-xs text-[var(--ts-text-secondary)]">
                Bu ders için henüz kişisel bir not kaydetmediniz.
              </p>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => selectStep("izle")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
            >
              <span>Video derse geç</span>
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </section>
      ) : null}

      {/* ============================================================
          ADIM 2: 2. İZLE (Ana Eğitmen İçeriği + Alternatif Eğitmenler)
         ============================================================ */}
      {activeStep === "izle" ? (
        <section aria-label="Video ders" className="mt-5 space-y-4">
          {resourceError ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300"
            >
              Materyaller yüklenemedi. {resourceError}
            </div>
          ) : null}
          {resourcesLoading ? (
            <div className="animate-pulse rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-6">
              <div className="h-5 w-44 rounded bg-[var(--ts-surface-soft)]" />
              <div className="mt-4 aspect-video w-full rounded-2xl bg-[var(--ts-surface-soft)]" />
            </div>
          ) : primaryContent ? (
            <>
              {/* Ekranda YALNIZCA 1 Ana Eğitmenin İçeriği Açık Gösterilir */}
              <GuidedInstructorMediaCard
                content={primaryContent}
                subjectTitle={topicTitle ?? subjectTitle}
                onProceedToPractice={() => setVideoResourceTab("test")}
                resumeAtSeconds={
                  contentProgress.get(primaryContent.id)?.completed_at
                    ? 0
                    : contentProgress.get(primaryContent.id)?.position_seconds ??
                      0
                }
                onVideoProgress={(positionSeconds, durationSeconds) =>
                  saveVideoProgress(
                    primaryContent.id,
                    positionSeconds,
                    durationSeconds
                  )
                }
                onVideoComplete={(durationSeconds) =>
                  markVideoCompleted(primaryContent.id, durationSeconds)
                }
                standaloneWatchHref={
                  mode === "subject_detail"
                    ? `/panel/icerik-izle/${primaryContent.id}`
                    : null
                }
              />

              <nav
                aria-label="Video altı öğrenme içerikleri"
                className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-2 sm:grid-cols-5"
              >
                {VIDEO_RESOURCE_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = videoResourceTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setVideoResourceTab(tab.id)}
                      className={[
                        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)] sm:text-sm",
                        active
                          ? "bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]"
                          : "text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)]",
                      ].join(" ")}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span>{tab.title}</span>
                    </button>
                  );
                })}
              </nav>

              <section className="overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]">
                {videoResourceTab === "anlatim" ? (
                  <div className="space-y-5 p-4 sm:p-6">
                    {availableTopics.length > 1 ? (
                      <div className="border-b border-[var(--ts-border)] pb-4">
                        <p className="mb-2 text-xs font-semibold text-[var(--ts-text-secondary)]">
                          Video bölümü
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            aria-pressed={!selectedTopicFilter}
                            onClick={() => setSelectedTopicFilter("")}
                            className={[
                              "rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                              !selectedTopicFilter
                                ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                                : "border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]",
                            ].join(" ")}
                          >
                            Tüm bölümler
                          </button>
                          {availableTopics.map((topic) => {
                            const active = selectedTopicFilter === topic;
                            return (
                              <button
                                key={topic}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setSelectedTopicFilter(topic)}
                                className={[
                                  "rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                                  active
                                    ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                                    : "border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]",
                                ].join(" ")}
                              >
                                {topic}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    <div>
                      <h2 className="text-base font-bold text-[var(--ts-text)]">
                        Hocanın yazılı konu anlatımı
                      </h2>
                      <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                        Yalnızca seçili hocanın bu konuya bağlı kitap ve yazılı kaynakları gösterilir.
                      </p>
                    </div>

                    {topicBookContents.length > 0 ? (
                      <div className="space-y-3">
                        {topicBookContents.map((content) => (
                          <GuidedInstructorMediaCard
                            key={content.id}
                            content={content}
                            subjectTitle={topicTitle ?? subjectTitle}
                            inlineDocument
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[var(--ts-surface-soft)] p-4">
                        <p className="text-sm font-semibold text-[var(--ts-text)]">
                          Bu hoca için yazılı konu kaynağı henüz yayınlanmadı
                        </p>
                        <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                          Video anlatımı ve konuya bağlı testlerle çalışmaya devam edebilirsiniz.
                        </p>
                      </div>
                    )}

                    {alternativeContents.length > 0 ? (
                      <div className="border-t border-[var(--ts-border)] pt-4">
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="text-sm font-bold text-[var(--ts-text)]">
                            {categoryId
                              ? "Aynı hocanın diğer konu videoları"
                              : "İlgili video içerikleri"}
                          </h3>
                          <span className="text-xs text-[var(--ts-muted)]">
                            {alternativeContents.length}
                          </span>
                        </div>
                        <div className="mt-3 space-y-2">
                          {alternativeContents.map((alt) => {
                            const accessBadge = alt.has_full_access
                              ? alt.price <= 0 && !alt.is_premium
                                ? "Ücretsiz"
                                : "Erişime açık"
                              : alt.price > 0
                                ? formatTlPrice(alt.price)
                                : "Premium";
                            return (
                              <div
                                key={alt.id}
                                className="flex flex-col justify-between gap-3 rounded-xl bg-[var(--ts-surface-soft)] p-3 sm:flex-row sm:items-center"
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ts-surface)] text-[var(--ts-brand-strong)]">
                                    <PlayCircle size={16} aria-hidden="true" />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-[var(--ts-text)]">
                                      {alt.title}
                                    </p>
                                    <p className="mt-0.5 text-xs text-[var(--ts-text-secondary)]">
                                      {alt.instructor_name} · {accessBadge}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleSwitchInstructor(alt)}
                                  className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 text-xs font-semibold text-[var(--ts-text)] transition hover:border-[var(--ts-border-strong)]"
                                >
                                  <PlayCircle size={14} aria-hidden="true" />
                                  <span>
                                    {categoryId ? "Bu videoyu aç" : "Anlatıma geç"}
                                  </span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {videoResourceTab === "notlar" ? (
                  <div className="space-y-5 p-4 sm:p-6">
                    <div>
                      <h2 className="text-base font-bold text-[var(--ts-text)]">
                        Ders notları
                      </h2>
                      <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                        Yayınlanmış notlar ders düzeyindedir; hocaya özel olduğu varsayılmaz.
                      </p>
                    </div>
                    {publishedNotes.length > 1 ? (
                      <div className="flex flex-wrap gap-2">
                        {publishedNotes.map((note) => (
                          <button
                            key={note.id}
                            type="button"
                            aria-pressed={note.id === activePublishedNote?.id}
                            onClick={() => setSelectedNoteId(note.id)}
                            className={[
                              "rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                              note.id === activePublishedNote?.id
                                ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                                : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]",
                            ].join(" ")}
                          >
                            {note.title}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {activePublishedNote ? (
                      <article className="mx-auto w-full max-w-3xl">
                        <p className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--ts-brand-strong)]">
                          TEOSFER ders notu
                        </p>
                        <h3 className="mt-2 text-lg font-extrabold text-[var(--ts-text)]">
                          {activePublishedNote.title}
                        </h3>
                        <div className="mt-4 text-[15px] leading-8 text-[var(--ts-text)]">
                          {activePublishedNote.content.trim() ? (
                            renderStudyText(activePublishedNote.content)
                          ) : (
                            <p className="text-sm text-[var(--ts-text-secondary)]">
                              Bu not için henüz metin içeriği eklenmemiş.
                            </p>
                          )}
                        </div>
                      </article>
                    ) : null}
                    {personalNotes.length > 0 ? (
                      <details className="rounded-xl border border-[var(--ts-border)]">
                        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[var(--ts-text)]">
                          Kişisel notlarım ({personalNotes.length})
                        </summary>
                        <div className="space-y-2 border-t border-[var(--ts-border)] p-3">
                          {personalNotes.slice(0, 3).map((note) => (
                            <Link
                              key={note.id}
                              href={`/panel/calisma/notlar?ders=${encodeURIComponent(
                                subjectSlug
                              )}`}
                              className="block rounded-lg bg-[var(--ts-surface-soft)] p-3"
                            >
                              <p className="text-sm font-semibold text-[var(--ts-text)]">
                                {note.title}
                              </p>
                              <p className="mt-1 line-clamp-3 text-xs leading-5 text-[var(--ts-text-secondary)]">
                                {note.content}
                              </p>
                            </Link>
                          ))}
                        </div>
                      </details>
                    ) : null}
                    {!activePublishedNote && personalNotes.length === 0 ? (
                      <div className="rounded-xl bg-[var(--ts-surface-soft)] p-4 text-sm text-[var(--ts-text-secondary)]">
                        Bu ders için yayınlanmış veya kişisel ders notu bulunmuyor.
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {videoResourceTab === "sorular" ? (
                  <div className="space-y-4 p-4 sm:p-6">
                    <div>
                      <h2 className="text-base font-bold text-[var(--ts-text)]">
                        Hocanın soru materyalleri
                      </h2>
                      <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                        Yalnızca seçili hoca ve konu ile ilişkilendirilmiş onaylı soru materyalleri burada görünür.
                      </p>
                    </div>
                    {topicQuestionBanks.length > 0 ? (
                      <div className="space-y-3">
                        {topicQuestionBanks.map((content) => (
                          <GuidedInstructorMediaCard
                            key={content.id}
                            content={content}
                            subjectTitle={topicTitle ?? subjectTitle}
                            inlineDocument
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[var(--ts-surface-soft)] p-4">
                        <p className="text-sm font-semibold text-[var(--ts-text)]">
                          Bu hoca ve konu için soru materyali yayınlanmadı
                        </p>
                        <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                          Konu kategorisine bağlı testler “Konu testi” bölümünde listelenir.
                        </p>
                      </div>
                    )}
                  </div>
                ) : null}

                {videoResourceTab === "test" ? (
                  <div className="space-y-4 p-4 sm:p-6">
                    <div>
                      <h2 className="text-base font-bold text-[var(--ts-text)]">
                        Konu testleri
                      </h2>
                      <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                        Bu testler konu kategorisine bağlıdır; seçili hocaya özel oldukları varsayılmaz.
                      </p>
                    </div>
                    {catalogQuery.error ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300"
                      >
                        Konu testleri yüklenemedi. {catalogQuery.error.message}
                      </div>
                    ) : catalogQuery.isPending ? (
                      <div className="space-y-2">
                        {[0, 1, 2].map((idx) => (
                          <div
                            key={idx}
                            className="h-14 animate-pulse rounded-xl bg-[var(--ts-surface-soft)]"
                          />
                        ))}
                      </div>
                    ) : (
                      <CatalogTestAccordionList
                        tests={filteredTests}
                        categoryLabelById={categoryLabelById}
                        startingTestId={startingTestId}
                        onSelectTest={handleSelectTest}
                        emptyTitle="Bu konu için aktif test bulunmuyor"
                        emptyDescription="Testler yayınlandığında bu bölümde görünecek."
                      />
                    )}
                  </div>
                ) : null}

                {videoResourceTab === "tekrar" ? (
                  <div className="space-y-4 p-4 sm:p-6">
                    <div>
                      <h2 className="text-base font-bold text-[var(--ts-text)]">
                        Hata defterinde tekrar
                      </h2>
                      <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                        Mevcut yanlış kayıtları ders düzeyinde ilişkilidir; konu kategorisi eşlemesi olmadığı için bu liste yalnızca {subjectTitle} dersine göre filtrelenir.
                      </p>
                    </div>
                    <TekrarBekleyenlerTab
                      key={subjectTitle}
                      initialSubject={subjectTitle}
                    />
                  </div>
                ) : null}
              </section>
            </>
          ) : (
            <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
                    <PlayCircle
                      size={20}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[var(--ts-text)]">
                      {subjectTitle} için onaylanmış video anlatım henüz yayınlanmadı
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-[var(--ts-text-secondary)]">
                      Konu kitabı ve özetleri inceleyebilir veya konu testlerine
                      geçebilirsiniz.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => selectStep("coz")}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
                >
                  <span>Konu testlerine geç</span>
                  <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* ============================================================
          ADIM 3: 3. ÇÖZ (Konu Pekiştirme Testleri)
         ============================================================ */}
      {activeStep === "coz" ? (
        <section aria-label="Konu testleri" className="mt-5 space-y-4">
          {resourceError ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300"
            >
              Materyaller yüklenemedi. {resourceError}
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

          {!categoryId && rootCategories.length > 0 ? (
            <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4">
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
                      : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]",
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
                          : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]",
                      ].join(" ")}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>

              {subCategories.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--ts-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedSubCatSlug("")}
                    className={[
                      "rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                      !activeSubCategory
                        ? "border-[var(--ts-border-strong)] bg-black/[0.06] text-[var(--ts-text)] dark:bg-white/[0.09]"
                        : "border-[var(--ts-border)] text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]",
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
                            ? "border-[var(--ts-border-strong)] bg-black/[0.06] text-[var(--ts-text)] dark:bg-white/[0.09]"
                            : "border-[var(--ts-border)] text-[var(--ts-text-secondary)] hover:text-[var(--ts-text)]",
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
                  className="h-16 animate-pulse rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]"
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
          {topicQuestionBanks.length > 0 && !primaryContent ? (
            <div className="space-y-3">
              <h2 className="text-base font-bold text-[var(--ts-text)]">
                Seçili hocanın soru bankaları ve çözümlü kaynakları
              </h2>
              {topicQuestionBanks.map((content) => (
                <GuidedInstructorMediaCard
                  key={content.id}
                  content={content}
                  subjectTitle={topicTitle ?? subjectTitle}
                />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
