"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FileCheck2,
  Layers,
  PlayCircle,
  RotateCcw,
  Search,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import {
  getCurriculumWeight,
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
    <div className="mx-auto w-full max-w-5xl animate-pulse pb-10">
      <div className="h-8 w-48 rounded-xl bg-slate-200 dark:bg-slate-800" />
      <div className="mt-8 h-32 w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div key={item} className="h-48 rounded-2xl bg-slate-200 dark:bg-slate-800" />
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
  const [contentCountBySlug, setContentCountBySlug] = useState<Record<string, number>>({});
  const [resumeBanner, setResumeBanner] = useState<ResumeBannerData | null>(null);
  const [materialsLoading, setMaterialsLoading] = useState(true);
  const [courseSearch, setCourseSearch] = useState("");
  const [filterState, setFilterState] = useState<{
    exam: string;
    filter: PriorityFilter;
  }>({
    exam: selectedExam,
    filter: "all",
  });

  const activeFilter: PriorityFilter = filterState.exam === selectedExam ? filterState.filter : "all";

  useEffect(() => {
    if (authLoading || !examReady) return;
    let cancelled = false;

    async function loadGuidedHubData() {
      setMaterialsLoading(true);
      try {
        const subjectsPromise = supabase.from("subjects").select("id, slug, name");
        const publishedPromise = supabase.from("subject_notes").select("id, subject_id, title").order("subject_id", { ascending: true });

        const personalCountPromise = userId
          ? supabase.from("student_subject_notes").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("exam_type", selectedExam)
          : Promise.resolve({ count: 0, error: null });

        const instructorContentsPromise = userId ? fetchApprovedStudyContents({}) : Promise.resolve([]);

        const inProgressPromise = userId
          ? supabase.from("test_sessions").select("id, session_type, exam_test_id, subject_id, created_at").eq("user_id", userId).eq("exam_type", selectedExam).eq("status", "in_progress").in("session_type", ["branch_test", "branch_exam", "exam"]).order("created_at", { ascending: false }).limit(1).maybeSingle()
          : Promise.resolve({ data: null, error: null });

        const lastCompletedPromise = userId
          ? supabase.from("test_sessions").select("id, session_type, exam_test_id, subject_id, correct_count, wrong_count, completed_at").eq("user_id", userId).eq("exam_type", selectedExam).eq("status", "completed").in("session_type", ["branch_test", "branch_exam", "exam"]).order("completed_at", { ascending: false }).limit(1).maybeSingle()
          : Promise.resolve({ data: null, error: null });

        const lastNotePromise = userId
          ? supabase.from("student_subject_notes").select("id, subject_slug, title, updated_at").eq("user_id", userId).eq("exam_type", selectedExam).order("updated_at", { ascending: false }).limit(1).maybeSingle()
          : Promise.resolve({ data: null, error: null });

        const [subjectsRes, publishedRes, personalCountRes, approvedContents, inProgressRes, lastCompletedRes, lastNoteRes] = await Promise.all([
          subjectsPromise, publishedPromise, personalCountPromise, instructorContentsPromise, inProgressPromise, lastCompletedPromise, lastNotePromise,
        ]);

        if (cancelled) return;

        const subjectById = new Map<string, { slug: string; name: string }>();
        for (const row of subjectsRes.data ?? []) {
          if (row.id && row.slug) {
            subjectById.set(String(row.id), { slug: String(row.slug), name: String(row.name ?? row.slug) });
          }
        }

        setPublishedNotes(publishedRes.error ? [] : ((publishedRes.data ?? []) as PublishedNoteMeta[]));
        setPersonalNoteCount(personalCountRes.error ? 0 : Number(personalCountRes.count ?? 0));

        const nextContentCounts: Record<string, number> = {};
        for (const item of approvedContents) {
          if (item.subject_slug) {
            nextContentCounts[item.subject_slug] = (nextContentCounts[item.subject_slug] ?? 0) + 1;
          }
        }
        setContentCountBySlug(nextContentCounts);

        let resolvedResume: ResumeBannerData | null = null;
        const activeSession = inProgressRes.error ? null : inProgressRes.data;

        if (activeSession?.id) {
          let testTitle: string | null = null;
          let testNo: number | null = null;
          let testCategoryId: string | null = null;
          let testSubjectId: string | null = activeSession.subject_id ? String(activeSession.subject_id) : null;

          if (activeSession.exam_test_id) {
            const { data: examTest } = await supabase.from("exam_tests").select("title, test_no, subject_id, category_id").eq("id", activeSession.exam_test_id).maybeSingle();
            if (examTest) {
              testTitle = examTest.title?.trim() || null;
              testNo = typeof examTest.test_no === "number" ? examTest.test_no : examTest.test_no ? Number(examTest.test_no) : null;
              if (!testSubjectId && examTest.subject_id) testSubjectId = String(examTest.subject_id);
              testCategoryId = examTest.category_id ? String(examTest.category_id) : null;
            }
          }

          const { data: progressData, error: progressErr } = await supabase.rpc("get_session_progress", { p_session_id: activeSession.id }).single();
          if (cancelled) return;

          const progressRow = progressErr ? null : (progressData as SessionProgressRpcRow | null);
          const matchedSubject = testSubjectId ? subjectById.get(testSubjectId) ?? null : null;
          const typeText = sessionTypeLabel(activeSession.session_type);
          const subjectDisplay = matchedSubject ? examBranchName(selectedExam, matchedSubject.slug) || matchedSubject.name : null;

          resolvedResume = {
            kind: "in_progress_session",
            sessionId: String(activeSession.id),
            title: testTitle || (testNo ? `${typeText} ${testNo}` : `${typeText} Oturumu`),
            contextLabel: subjectDisplay ? `${subjectDisplay} · ${typeText}` : typeText,
            subjectSlug: matchedSubject?.slug ?? null,
            categoryId: testCategoryId,
            answeredCount: typeof progressRow?.total_answered === "number" ? progressRow.total_answered : null,
            totalQuestions: typeof progressRow?.total_questions === "number" && progressRow.total_questions > 0 ? progressRow.total_questions : null,
          };
        } else {
          const completedSession = lastCompletedRes.error ? null : lastCompletedRes.data;
          const recentNote = lastNoteRes.error ? null : lastNoteRes.data;
          const completedTs = completedSession?.completed_at ? Date.parse(String(completedSession.completed_at)) : 0;
          const noteTs = recentNote?.updated_at ? Date.parse(String(recentNote.updated_at)) : 0;

          if (completedSession && completedTs >= noteTs) {
            let resolvedSubjectId: string | null = completedSession.subject_id ? String(completedSession.subject_id) : null;
            let completedTitle: string | null = null;
            let completedCategoryId: string | null = null;

            if (completedSession.exam_test_id) {
              const { data: examTest } = await supabase.from("exam_tests").select("title, subject_id, category_id").eq("id", completedSession.exam_test_id).maybeSingle();
              if (examTest) {
                completedTitle = examTest.title?.trim() || null;
                if (!resolvedSubjectId && examTest.subject_id) resolvedSubjectId = String(examTest.subject_id);
                completedCategoryId = examTest.category_id ? String(examTest.category_id) : null;
              }
            }

            if (cancelled) return;

            const matchedSubject = resolvedSubjectId ? subjectById.get(resolvedSubjectId) ?? null : null;
            const branchDisplay = matchedSubject ? examBranchName(selectedExam, matchedSubject.slug) || matchedSubject.name : null;

            if (matchedSubject && branchDisplay) {
              const correct = Number(completedSession.correct_count ?? 0);
              const wrong = Number(completedSession.wrong_count ?? 0);
              resolvedResume = {
                kind: "recent_subject",
                title: branchDisplay,
                contextLabel: "Son Tamamlanan Ders Çalışması",
                detailText: completedTitle ? `${completedTitle} tamamlandı (${correct} doğru, ${wrong} yanlış)` : `Son test sonucu: ${correct} doğru, ${wrong} yanlış`,
                href: completedCategoryId ? `/panel/konu-ogren/${encodeURIComponent(matchedSubject.slug)}?konu=${encodeURIComponent(completedCategoryId)}` : `/panel/konu-ogren/${encodeURIComponent(matchedSubject.slug)}`,
              };
            }
          } else if (recentNote?.subject_slug) {
            const branchDisplay = examBranchName(selectedExam, String(recentNote.subject_slug)) || String(recentNote.subject_slug);
            resolvedResume = {
              kind: "recent_subject",
              title: branchDisplay,
              contextLabel: "Son Çalışılan Ders Notu",
              detailText: `“${String(recentNote.title ?? "Ders Notu")}” üzerinden kaldığınız konuya devam edin.`,
              href: `/panel/konu-ogren/${encodeURIComponent(String(recentNote.subject_slug))}`,
            };
          }
        }

        if (!cancelled) setResumeBanner(resolvedResume);
      } finally {
        if (!cancelled) setMaterialsLoading(false);
      }
    }

    void loadGuidedHubData();
    return () => { cancelled = true; };
  }, [authLoading, examReady, selectedExam, userId]);

  const prioritizedBranches = useMemo(() => sortBranchesByCurriculumPriority(selectedExam, examBranches(selectedExam)), [selectedExam]);

  const filteredBranches = useMemo(() => {
    const normalizedSearch = courseSearch.trim().toLocaleLowerCase("tr-TR");
    return prioritizedBranches.filter((branch) => {
      const weight = getCurriculumWeight(selectedExam, branch.slug);
      const matchesFilter = activeFilter === "all" || (activeFilter === "DHBT-1" || activeFilter === "DHBT-2" ? weight.sectionTag === activeFilter : weight.tier === activeFilter);
      const matchesSearch = !normalizedSearch || `${branch.name} ${branch.slug}`.toLocaleLowerCase("tr-TR").includes(normalizedSearch);
      return matchesFilter && matchesSearch;
    });
  }, [activeFilter, courseSearch, prioritizedBranches, selectedExam]);

  if (authLoading || !examReady) return <KonuOgrenSkeleton />;

  const progressPercentage = resumeBanner?.kind === "in_progress_session" && resumeBanner.totalQuestions !== null && resumeBanner.answeredCount !== null
      ? Math.min(100, Math.max(0, Math.round((resumeBanner.answeredCount / resumeBanner.totalQuestions) * 100)))
      : null;

  return (
    <div className="mx-auto w-full max-w-5xl pb-12">
      {/* 1. SADE BAŞLIK */}
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Konu Öğren
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Dersini seç, konularını çalış ve ilerlemeni takip et.
        </p>
      </header>

      {/* 2. KALDIĞIN YERDEN DEVAM ET (Kompakt ve Şık) */}
      {!materialsLoading && resumeBanner && (
        <section className="mb-8 overflow-hidden rounded-2xl border border-blue-100 bg-blue-50/50 p-5 dark:border-blue-900/30 dark:bg-blue-900/10 sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
                <RotateCcw size={14} strokeWidth={2} />
                Kaldığın Yerden Devam Et
              </span>
              <h2 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
                {resumeBanner.title}
              </h2>
              {resumeBanner.kind === "in_progress_session" && progressPercentage !== null ? (
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-1.5 w-full max-w-[200px] overflow-hidden rounded-full bg-blue-200 dark:bg-blue-800">
                    <div className="h-full rounded-full bg-blue-600 dark:bg-blue-500" style={{ width: `${progressPercentage}%` }} />
                  </div>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">%{progressPercentage}</span>
                </div>
              ) : (
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{"detailText" in resumeBanner ? resumeBanner.detailText : null}</p>
              )}
            </div>
            <Link
              href={resumeBanner.kind === "in_progress_session" ? `/panel/denemeler/${resumeBanner.sessionId}` : resumeBanner.href}
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Devam Et <ArrowRight size={16} className="ml-2" />
            </Link>
          </div>
        </section>
      )}

      {/* 3. FİLTRE VE ARAMA */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[{ id: "all", label: "Tümü" }, { id: "high", label: "Öncelikli" }, { id: "medium", label: "Orta" }].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setFilterState({ exam: selectedExam, filter: pill.id as PriorityFilter })}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                activeFilter === pill.id
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Ders ara..."
            value={courseSearch}
            onChange={(e) => setCourseSearch(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 sm:w-64"
          />
        </div>
      </div>

      {/* 4. DERS KARTLARI (Grid Yapısı) */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredBranches.map((branch) => {
          const weight = getCurriculumWeight(selectedExam, branch.slug);
          const contentCount = contentCountBySlug[branch.slug] ?? 0;

          return (
            <div key={branch.slug} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <BookOpen size={24} strokeWidth={1.5} />
                  </div>
                  {weight.tier === "high" && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
                      Öncelikli
                    </span>
                  )}
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                  {branch.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {contentCount > 0 ? `${contentCount} ek içerik mevcut` : "Konu anlatımı ve testler"}
                </p>
              </div>

              <div className="mt-6 flex items-center gap-2">
                <Link
                  href={`/panel/konu-ogren/${encodeURIComponent(branch.slug)}`}
                  className="flex h-10 flex-1 items-center justify-center rounded-xl bg-blue-600 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Konuya Başla
                </Link>
                <Link
                  href={`/panel/konu-ogren/${encodeURIComponent(branch.slug)}?adim=coz`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="Test Çöz"
                >
                  <FileCheck2 size={18} strokeWidth={1.5} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {filteredBranches.length === 0 && (
        <div className="py-12 text-center">
          <p className="text-slate-500">Aramanıza uygun ders bulunamadı.</p>
        </div>
      )}
    </div>
  );
}