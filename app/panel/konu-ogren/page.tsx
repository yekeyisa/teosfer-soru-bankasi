"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Compass,
  FileCheck2,
  FileText,
  Layers,
  PlayCircle,
  RotateCcw,
  Search,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import {
  getCurriculumWeight,
  getPriorityBadgeClasses,
  sortBranchesByCurriculumPriority,
  type CurriculumPriorityTier,
} from "@/lib/curriculum-weights";
import { examBranches, examBranchName } from "@/lib/exams";
import { fetchApprovedStudyContents } from "@/lib/guided-study";
import { supabase } from "@/lib/supabaseClient";

type PublishedNoteMeta = {
  id: string;
  subject_id: string;
  title: string;
};

type ResumeBannerData =
  | {
      kind: "in_progress_session";
      sessionId: string;
      title: string;
      contextLabel: string;
      subjectSlug: string | null;
      categoryId: string | null;
      answeredCount: number | null;
      totalQuestions: number | null;
    }
  | {
      kind: "recent_subject";
      title: string;
      contextLabel: string;
      detailText: string;
      href: string;
    };

interface SessionProgressRpcRow {
  total_questions: number;
  total_answered: number;
  last_answered_at: string | null;
}

type PriorityFilter = "all" | CurriculumPriorityTier | "DHBT-1" | "DHBT-2";

function sessionTypeLabel(sessionType: string | null | undefined): string {
  switch (String(sessionType ?? "").trim().toLowerCase()) {
    case "exam":
      return "Genel Deneme";
    case "branch_exam":
      return "Branş Denemesi";
    case "branch_test":
      return "Konu Testi";
    default:
      return "Çalışma Oturumu";
  }
}

function KonuOgrenSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Konu öğren içeriği yükleniyor"
      className="mx-auto w-full max-w-5xl animate-pulse pb-10"
    >
      <div className="max-w-3xl">
        <div className="h-4 w-24 rounded bg-[var(--ts-surface-soft)]" />
        <div className="mt-3 h-8 w-52 rounded-xl bg-[var(--ts-surface-soft)]" />
        <div className="mt-3 h-4 w-96 max-w-full rounded bg-[var(--ts-surface-soft)]" />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="flex min-h-16 items-center gap-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-3"
          >
            <div className="h-9 w-9 rounded-lg bg-[var(--ts-surface-soft)]" />
            <div className="flex-1">
              <div className="h-4 w-32 rounded bg-[var(--ts-surface-soft)]" />
              <div className="mt-2 h-3.5 w-44 max-w-full rounded bg-[var(--ts-surface-soft)]" />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]">
        {[0, 1, 2, 3, 4].map((row) => (
          <div
            key={row}
            className="flex items-center justify-between gap-4 border-b border-[var(--ts-border)] p-4 last:border-b-0"
          >
            <div className="flex items-center gap-3.5">
              <div className="h-11 w-11 rounded-xl bg-[var(--ts-surface-soft)]" />
              <div>
                <div className="h-4 w-44 rounded bg-[var(--ts-surface-soft)]" />
                <div className="mt-2 h-3 w-56 rounded bg-[var(--ts-surface-soft)]" />
              </div>
            </div>
            <div className="h-9 w-28 rounded-xl bg-[var(--ts-surface-soft)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function KonuOgrenPage() {
  const { user, loading: authLoading } = useAuth();
  const { selectedExam, examReady } = useExam();

  const userId = user?.id;

  const [publishedNotes, setPublishedNotes] = useState<PublishedNoteMeta[]>([]);
  const [personalNoteCount, setPersonalNoteCount] = useState<number>(0);
  const [contentCountBySlug, setContentCountBySlug] = useState<
    Record<string, number>
  >({});
  const [resumeBanner, setResumeBanner] = useState<ResumeBannerData | null>(
    null
  );
  const [materialsLoading, setMaterialsLoading] = useState(true);
  const [courseSearch, setCourseSearch] = useState("");
  const [filterState, setFilterState] = useState<{
    exam: string;
    filter: PriorityFilter;
  }>({
    exam: selectedExam,
    filter: "all",
  });

  const activeFilter: PriorityFilter =
    filterState.exam === selectedExam ? filterState.filter : "all";

  useEffect(() => {
    if (authLoading || !examReady) return;
    let cancelled = false;

    async function loadGuidedHubData() {
      setMaterialsLoading(true);
      try {
        const subjectsPromise = supabase
          .from("subjects")
          .select("id, slug, name");

        const publishedPromise = supabase
          .from("subject_notes")
          .select("id, subject_id, title")
          .order("subject_id", { ascending: true });

        const personalCountPromise = userId
          ? supabase
              .from("student_subject_notes")
              .select("id", { count: "exact", head: true })
              .eq("user_id", userId)
              .eq("exam_type", selectedExam)
          : Promise.resolve({ count: 0, error: null });

        const instructorContentsPromise = userId
          ? fetchApprovedStudyContents({})
          : Promise.resolve([]);

        const inProgressPromise = userId
          ? supabase
              .from("test_sessions")
              .select("id, session_type, exam_test_id, subject_id, created_at")
              .eq("user_id", userId)
              .eq("exam_type", selectedExam)
              .eq("status", "in_progress")
              .in("session_type", ["branch_test", "branch_exam", "exam"])
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null });

        const lastCompletedPromise = userId
          ? supabase
              .from("test_sessions")
              .select(
                "id, session_type, exam_test_id, subject_id, correct_count, wrong_count, completed_at"
              )
              .eq("user_id", userId)
              .eq("exam_type", selectedExam)
              .eq("status", "completed")
              .in("session_type", ["branch_test", "branch_exam", "exam"])
              .order("completed_at", { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null });

        const lastNotePromise = userId
          ? supabase
              .from("student_subject_notes")
              .select("id, subject_slug, title, updated_at")
              .eq("user_id", userId)
              .eq("exam_type", selectedExam)
              .order("updated_at", { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null });

        const [
          subjectsRes,
          publishedRes,
          personalCountRes,
          approvedContents,
          inProgressRes,
          lastCompletedRes,
          lastNoteRes,
        ] = await Promise.all([
          subjectsPromise,
          publishedPromise,
          personalCountPromise,
          instructorContentsPromise,
          inProgressPromise,
          lastCompletedPromise,
          lastNotePromise,
        ]);

        if (cancelled) return;

        const subjectById = new Map<string, { slug: string; name: string }>();
        for (const row of subjectsRes.data ?? []) {
          if (row.id && row.slug) {
            subjectById.set(String(row.id), {
              slug: String(row.slug),
              name: String(row.name ?? row.slug),
            });
          }
        }

        setPublishedNotes(
          publishedRes.error
            ? []
            : ((publishedRes.data ?? []) as PublishedNoteMeta[])
        );
        setPersonalNoteCount(
          personalCountRes.error ? 0 : Number(personalCountRes.count ?? 0)
        );

        const nextContentCounts: Record<string, number> = {};
        for (const item of approvedContents) {
          if (item.subject_slug) {
            nextContentCounts[item.subject_slug] =
              (nextContentCounts[item.subject_slug] ?? 0) + 1;
          }
        }
        setContentCountBySlug(nextContentCounts);

        // Gerçek veritabanı ilerlemesine bağlı "Kaldığın Yerden Devam Et" hesaplaması
        let resolvedResume: ResumeBannerData | null = null;
        const activeSession = inProgressRes.error ? null : inProgressRes.data;

        if (activeSession?.id) {
          let testTitle: string | null = null;
          let testNo: number | null = null;
          let testCategoryId: string | null = null;
          let testSubjectId: string | null = activeSession.subject_id
            ? String(activeSession.subject_id)
            : null;

          if (activeSession.exam_test_id) {
            const { data: examTest } = await supabase
              .from("exam_tests")
              .select("title, test_no, subject_id, category_id")
              .eq("id", activeSession.exam_test_id)
              .maybeSingle();

            if (examTest) {
              testTitle = examTest.title?.trim() || null;
              testNo =
                typeof examTest.test_no === "number"
                  ? examTest.test_no
                  : examTest.test_no
                    ? Number(examTest.test_no)
                    : null;
              if (!testSubjectId && examTest.subject_id) {
                testSubjectId = String(examTest.subject_id);
              }
              testCategoryId = examTest.category_id
                ? String(examTest.category_id)
                : null;
            }
          }

          const { data: progressData, error: progressErr } = await supabase
            .rpc("get_session_progress", { p_session_id: activeSession.id })
            .single();

          if (cancelled) return;

          const progressRow = progressErr
            ? null
            : (progressData as SessionProgressRpcRow | null);

          const matchedSubject = testSubjectId
            ? subjectById.get(testSubjectId) ?? null
            : null;

          const typeText = sessionTypeLabel(activeSession.session_type);
          const subjectDisplay = matchedSubject
            ? examBranchName(selectedExam, matchedSubject.slug) ||
              matchedSubject.name
            : null;

          resolvedResume = {
            kind: "in_progress_session",
            sessionId: String(activeSession.id),
            title:
              testTitle ||
              (testNo ? `${typeText} ${testNo}` : `${typeText} Oturumu`),
            contextLabel: subjectDisplay
              ? `${subjectDisplay} · ${typeText}`
              : typeText,
            subjectSlug: matchedSubject?.slug ?? null,
            categoryId: testCategoryId,
            answeredCount:
              typeof progressRow?.total_answered === "number"
                ? progressRow.total_answered
                : null,
            totalQuestions:
              typeof progressRow?.total_questions === "number" &&
              progressRow.total_questions > 0
                ? progressRow.total_questions
                : null,
          };
        } else {
          const completedSession = lastCompletedRes.error
            ? null
            : lastCompletedRes.data;
          const recentNote = lastNoteRes.error ? null : lastNoteRes.data;

          const completedTs = completedSession?.completed_at
            ? Date.parse(String(completedSession.completed_at))
            : 0;
          const noteTs = recentNote?.updated_at
            ? Date.parse(String(recentNote.updated_at))
            : 0;

          if (completedSession && completedTs >= noteTs) {
            let resolvedSubjectId: string | null = completedSession.subject_id
              ? String(completedSession.subject_id)
              : null;
            let completedTitle: string | null = null;
            let completedCategoryId: string | null = null;

            if (completedSession.exam_test_id) {
              const { data: examTest } = await supabase
                .from("exam_tests")
                .select("title, subject_id, category_id")
                .eq("id", completedSession.exam_test_id)
                .maybeSingle();

              if (examTest) {
                completedTitle = examTest.title?.trim() || null;
                if (!resolvedSubjectId && examTest.subject_id) {
                  resolvedSubjectId = String(examTest.subject_id);
                }
                completedCategoryId = examTest.category_id
                  ? String(examTest.category_id)
                  : null;
              }
            }

            if (cancelled) return;

            const matchedSubject = resolvedSubjectId
              ? subjectById.get(resolvedSubjectId) ?? null
              : null;
            const branchDisplay = matchedSubject
              ? examBranchName(selectedExam, matchedSubject.slug) ||
                matchedSubject.name
              : null;

            if (matchedSubject && branchDisplay) {
              const correct = Number(completedSession.correct_count ?? 0);
              const wrong = Number(completedSession.wrong_count ?? 0);
              resolvedResume = {
                kind: "recent_subject",
                title: branchDisplay,
                contextLabel: "Son Tamamlanan Ders Çalışması",
                detailText: completedTitle
                  ? `${completedTitle} tamamlandı (${correct} doğru, ${wrong} yanlış)`
                  : `Son test sonucu: ${correct} doğru, ${wrong} yanlış`,
                href: completedCategoryId
                  ? `/panel/konu-ogren/${encodeURIComponent(
                      matchedSubject.slug
                    )}?konu=${encodeURIComponent(completedCategoryId)}`
                  : `/panel/konu-ogren/${encodeURIComponent(
                      matchedSubject.slug
                    )}`,
              };
            }
          } else if (recentNote?.subject_slug) {
            const branchDisplay =
              examBranchName(selectedExam, String(recentNote.subject_slug)) ||
              String(recentNote.subject_slug);
            resolvedResume = {
              kind: "recent_subject",
              title: branchDisplay,
              contextLabel: "Son Çalışılan Ders Notu",
              detailText: `“${String(recentNote.title ?? "Ders Notu")}” üzerinden kaldığınız konuya devam edin.`,
              href: `/panel/konu-ogren/${encodeURIComponent(
                String(recentNote.subject_slug)
              )}`,
            };
          }
        }

        if (!cancelled) {
          setResumeBanner(resolvedResume);
        }
      } finally {
        if (!cancelled) {
          setMaterialsLoading(false);
        }
      }
    }

    void loadGuidedHubData();

    return () => {
      cancelled = true;
    };
  }, [authLoading, examReady, selectedExam, userId]);

  const prioritizedBranches = useMemo(
    () =>
      sortBranchesByCurriculumPriority(
        selectedExam,
        examBranches(selectedExam)
      ),
    [selectedExam]
  );

  const filteredBranches = useMemo(() => {
    const normalizedSearch = courseSearch.trim().toLocaleLowerCase("tr-TR");
    return prioritizedBranches.filter((branch) => {
      const weight = getCurriculumWeight(selectedExam, branch.slug);
      const matchesFilter =
        activeFilter === "all" ||
        (activeFilter === "DHBT-1" || activeFilter === "DHBT-2"
          ? weight.sectionTag === activeFilter
          : weight.tier === activeFilter);
      const matchesSearch =
        !normalizedSearch ||
        `${branch.name} ${branch.slug}`
          .toLocaleLowerCase("tr-TR")
          .includes(normalizedSearch);
      return matchesFilter && matchesSearch;
    });
  }, [activeFilter, courseSearch, prioritizedBranches, selectedExam]);

  const summaryCountBySlug = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of publishedNotes) {
      const normalizedSubject = note.subject_id.trim();
      const matched = prioritizedBranches.find(
        (b) =>
          b.slug === normalizedSubject ||
          examBranchName(selectedExam, normalizedSubject) === b.name
      );
      if (matched) {
        counts.set(matched.slug, (counts.get(matched.slug) ?? 0) + 1);
      }
    }
    return counts;
  }, [prioritizedBranches, publishedNotes, selectedExam]);

  const totalExamSummaries = useMemo(() => {
    let total = 0;
    for (const value of summaryCountBySlug.values()) {
      total += value;
    }
    return total;
  }, [summaryCountBySlug]);

  if (authLoading || !examReady) {
    return <KonuOgrenSkeleton />;
  }

  const examDisplayLabel =
    selectedExam === "DKAB" ? "DKAB ÖABT" : selectedExam;

  const progressPercentage =
    resumeBanner?.kind === "in_progress_session" &&
    resumeBanner.totalQuestions !== null &&
    resumeBanner.answeredCount !== null
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              (resumeBanner.answeredCount / resumeBanner.totalQuestions) * 100
            )
          )
        )
      : null;

  return (
    <div className="mx-auto w-full max-w-6xl pb-10">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--ts-brand-strong)]">
            {examDisplayLabel} · Öğrenme merkezi
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--ts-text)] sm:text-3xl">
            Konu Öğren
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[var(--ts-text-secondary)]">
            Dersini seç, konularını çalış ve ilerlemeni tek yerde takip et.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 py-2 text-xs font-semibold text-[var(--ts-text-secondary)]">
          <Layers size={15} aria-hidden="true" />
          {prioritizedBranches.length} ders
        </span>
      </header>

      {/* 1. Kaldığın Yerden Devam Et Banner'ı (Yalnızca gerçek veritabanı ilerlemesi varsa görünür) */}
      {!materialsLoading && resumeBanner ? (
        <section
          aria-label="Kaldığın yerden devam et"
          className="mt-6 overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-sm"
        >
          <div className="flex flex-col justify-between gap-4 border-l-4 border-[var(--ts-brand)] bg-[var(--ts-brand-soft)] p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ts-surface)] px-2.5 py-1 text-xs font-bold text-[var(--ts-brand-strong)]">
                  <RotateCcw
                    size={14}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  Kaldığın Yerden Devam Et
                </span>
                <span className="text-xs font-medium text-[var(--ts-text-secondary)]">
                  {resumeBanner.contextLabel}
                </span>
              </div>

              <h2 className="mt-2 truncate text-lg font-extrabold tracking-tight text-[var(--ts-text)] sm:text-xl">
                {resumeBanner.title}
              </h2>

              {resumeBanner.kind === "in_progress_session" &&
              progressPercentage !== null &&
              resumeBanner.answeredCount !== null &&
              resumeBanner.totalQuestions !== null ? (
                <div className="mt-3 max-w-md">
                  <div
                    role="progressbar"
                    aria-label="Çalışma ilerleme oranı"
                    aria-valuenow={progressPercentage}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 overflow-hidden rounded-full bg-[var(--ts-surface-soft)]"
                  >
                    <div
                      className="h-full rounded-full bg-[var(--ts-brand)] transition-[width] duration-300"
                      style={{ width: `${progressPercentage}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs font-medium tabular-nums text-[var(--ts-text-secondary)]">
                    %{progressPercentage} tamamlandı ·{" "}
                    {resumeBanner.answeredCount} / {resumeBanner.totalQuestions}{" "}
                    soru yanıtlandı
                  </p>
                </div>
              ) : resumeBanner.kind === "recent_subject" ? (
                <p className="mt-1.5 text-xs leading-5 text-[var(--ts-text-secondary)] sm:text-sm">
                  {resumeBanner.detailText}
                </p>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              {resumeBanner.kind === "in_progress_session" ? (
                <>
                  {resumeBanner.subjectSlug ? (
                    <Link
                      href={`/panel/konu-ogren/${encodeURIComponent(
                        resumeBanner.subjectSlug
                      )}${
                        resumeBanner.categoryId
                          ? `?konu=${encodeURIComponent(
                              resumeBanner.categoryId
                            )}`
                          : ""
                      }`}
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--ts-text)] transition hover:border-[var(--ts-border-strong)] sm:text-sm"
                    >
                      <span>Konu Akışı</span>
                    </Link>
                  ) : null}

                  <Link
                    href={`/panel/denemeler/${resumeBanner.sessionId}`}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
                  >
                    <span>Oturuma Devam Et</span>
                    <ArrowRight
                      size={16}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Link>
                </>
              ) : (
                <Link
                  href={resumeBanner.href}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
                >
                  <span>Konudan Devam Et</span>
                  <ArrowRight
                    size={16}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </Link>
              )}
            </div>
          </div>
        </section>
      ) : null}

      <section
        aria-label="Hızlı erişim"
        className="mt-5 grid gap-2 sm:grid-cols-3"
      >
        <Link
          href="/panel/calisma/notlar#published-heading"
          className="group flex min-h-16 items-center gap-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-3 transition-colors hover:border-[var(--ts-border-strong)] hover:bg-[var(--ts-surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
            <BookOpen size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-[var(--ts-text)]">
              Ders özetleri
            </span>
            <span className="mt-0.5 block text-xs text-[var(--ts-text-secondary)]">
              {materialsLoading ? "Yükleniyor…" : `${totalExamSummaries} yayınlanmış özet`}
            </span>
          </span>
          <ArrowRight size={16} className="shrink-0 text-[var(--ts-muted)]" aria-hidden="true" />
        </Link>

        <Link
          href="/panel/calisma/notlar?yeni=1"
          className="group flex min-h-16 items-center gap-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-3 transition-colors hover:border-[var(--ts-border-strong)] hover:bg-[var(--ts-surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)]">
            <FileText size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-[var(--ts-text)]">
              Kişisel notlarım
            </span>
            <span className="mt-0.5 block text-xs text-[var(--ts-text-secondary)]">
              {materialsLoading ? "Yükleniyor…" : `${personalNoteCount} kayıtlı not`}
            </span>
          </span>
          <ArrowRight size={16} className="shrink-0 text-[var(--ts-muted)]" aria-hidden="true" />
        </Link>

        <Link
          href="/panel/brans-testleri"
          className="group flex min-h-16 items-center gap-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-3 transition-colors hover:border-[var(--ts-border-strong)] hover:bg-[var(--ts-surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)]">
            <FileCheck2 size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-[var(--ts-text)]">
              Test merkezi
            </span>
            <span className="mt-0.5 block text-xs text-[var(--ts-text-secondary)]">
              {prioritizedBranches.length} dersin testleri
            </span>
          </span>
          <ArrowRight size={16} className="shrink-0 text-[var(--ts-muted)]" aria-hidden="true" />
        </Link>
      </section>

      {/* 2. Aktif Sınava Göre Müfredat Önceliği Sıralı Ders Kartları */}
      <section aria-labelledby="courses-title" className="mt-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2">
              <Compass
                size={18}
                strokeWidth={1.75}
                className="text-[var(--ts-text)]"
                aria-hidden="true"
              />
              <h2
                id="courses-title"
                className="text-lg font-extrabold text-[var(--ts-text)] sm:text-xl"
              >
                Ders ve konu listesi
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--ts-text-secondary)] sm:text-sm">
              Dersler sınav müfredatındaki ağırlıklarına göre sıralanmıştır.
            </p>
          </div>

          <label className="relative block w-full sm:max-w-xs">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ts-muted)]"
              aria-hidden="true"
            />
            <span className="sr-only">Ders ara</span>
            <input
              type="search"
              value={courseSearch}
              onChange={(event) => setCourseSearch(event.target.value)}
              placeholder="Ders ara"
              className="min-h-10 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] pl-9 pr-3 text-sm text-[var(--ts-text)] outline-none transition placeholder:text-[var(--ts-muted)] focus:border-[var(--ts-brand)] focus:ring-2 focus:ring-[var(--ts-brand-soft)]"
            />
          </label>
        </div>

        {/* Öncelik ve Bölüm Filtre Hapları */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "Tüm Dersler" },
              ...(selectedExam === "DHBT"
                ? ([
                    { id: "DHBT-1", label: "DHBT-1 (Temel)" },
                    { id: "DHBT-2", label: "DHBT-2 (Alan)" },
                  ] as const)
                : []),
              { id: "high", label: "Yüksek Öncelik" },
              ...(selectedExam !== "MBSTS"
                ? ([{ id: "medium", label: "Orta Ağırlık" }] as const)
                : []),
              { id: "low", label: "Tamamlayıcı Alan" },
            ] as const
          ).map((pill) => {
            const active = activeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setFilterState({ exam: selectedExam, filter: pill.id })
                }
                className={[
                  "rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                  active
                    ? "border-[var(--ts-brand)] bg-[var(--ts-brand)] text-white"
                    : "border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] hover:border-[var(--ts-border-strong)] hover:text-[var(--ts-text)]",
                ].join(" ")}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--ts-border)] px-4 py-3 text-xs font-semibold text-[var(--ts-text-secondary)] sm:px-5">
            <span>{filteredBranches.length} / {prioritizedBranches.length} ders</span>
            <span className="hidden sm:inline">Müfredat önceliği</span>
          </div>
          {filteredBranches.map((branch) => {
            const summaryCount = summaryCountBySlug.get(branch.slug) ?? 0;
            const contentCount = contentCountBySlug[branch.slug] ?? 0;
            const weight = getCurriculumWeight(selectedExam, branch.slug);

            return (
              <div
                key={branch.slug}
                className="flex flex-col justify-between gap-3 border-b border-[var(--ts-border)] p-4 last:border-b-0 hover:bg-[var(--ts-surface-soft)] sm:flex-row sm:items-center sm:gap-5 sm:px-5"
              >
                <div className="flex min-w-0 items-start gap-3 sm:items-center">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
                    <Layers size={18} strokeWidth={1.75} aria-hidden="true" />
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-[var(--ts-text)] sm:text-base">
                        {branch.name}
                      </h3>

                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${getPriorityBadgeClasses(
                          weight.tier
                        )}`}
                      >
                        {weight.priorityLabel}
                      </span>

                      {weight.sectionTag ? (
                        <span className="text-[11px] font-semibold text-[var(--ts-muted)]">
                          {weight.sectionTag}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[var(--ts-text-secondary)]">
                      {!materialsLoading && summaryCount > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--ts-text)]">
                          <BookOpen
                            size={13}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          {summaryCount} özet
                        </span>
                      ) : null}
                      {!materialsLoading && contentCount > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--ts-text)]">
                          <PlayCircle
                            size={13}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          {contentCount} anlatım
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/panel/konu-ogren/${encodeURIComponent(
                      branch.slug
                    )}?adim=coz`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--ts-text-secondary)] transition hover:bg-[var(--ts-surface)] hover:text-[var(--ts-text)]"
                  >
                    <FileCheck2
                      size={15}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Test Çöz</span>
                  </Link>

                  <Link
                    href={`/panel/konu-ogren/${encodeURIComponent(branch.slug)}`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--ts-brand)] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)]"
                  >
                    <span>Konuya Başla</span>
                    <ArrowRight
                      size={15}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            );
          })}
          {filteredBranches.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-semibold text-[var(--ts-text)]">Eşleşen ders bulunamadı</p>
              <p className="mt-1 text-xs text-[var(--ts-text-secondary)]">
                Arama terimini veya seçili filtreyi değiştirebilirsiniz.
              </p>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
