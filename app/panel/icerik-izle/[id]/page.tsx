"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, PlayCircle } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import GuidedTopicStudyWorkspace from "@/components/konu-ogren/GuidedTopicStudyWorkspace";
import { examBranches } from "@/lib/exams";
import {
  fetchApprovedStudyContents,
  parseGuidedStep,
  type StudyInstructorContent,
} from "@/lib/guided-study";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function IcerikIzleContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { selectedExam, examReady } = useExam();

  const contentId = useMemo(() => {
    const raw = params?.id;
    const str = Array.isArray(raw) ? raw[0] ?? "" : String(raw ?? "");
    try {
      return decodeURIComponent(str).trim();
    } catch {
      return str.trim();
    }
  }, [params]);

  const initialStep = parseGuidedStep(searchParams.get("adim")) ?? "izle";
  const fallbackSlugParam = searchParams.get("ders")?.trim() || "";

  const [resolvedState, setResolvedState] = useState<{
    requestedId: string;
    loading: boolean;
    record: StudyInstructorContent | null;
  }>({
    requestedId: contentId,
    loading: true,
    record: null,
  });

  useEffect(() => {
    if (authLoading || !examReady || !user?.id) return;
    let cancelled = false;

    async function resolveContent() {
      if (!UUID_PATTERN.test(contentId)) {
        if (!cancelled) {
          setResolvedState({
            requestedId: contentId,
            loading: false,
            record: null,
          });
        }
        return;
      }

      const items = await fetchApprovedStudyContents({ contentId });
      if (cancelled) return;

      setResolvedState({
        requestedId: contentId,
        loading: false,
        record: items[0] ?? null,
      });
    }

    void resolveContent();

    return () => {
      cancelled = true;
    };
  }, [authLoading, contentId, examReady, user?.id]);

  const isLoading =
    authLoading ||
    !examReady ||
    resolvedState.requestedId !== contentId ||
    resolvedState.loading;

  if (isLoading) {
    return (
      <div
        aria-busy="true"
        aria-label="İçerik yükleniyor"
        className="mx-auto w-full max-w-5xl animate-pulse space-y-4 rounded-2xl bg-slate-50 p-4 pb-10 dark:bg-slate-950"
      >
        <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-8 w-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-16 w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        <div className="aspect-video w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  const record = resolvedState.record;
  const branches = examBranches(selectedExam);
  const resolvedSubjectSlug =
    record?.subject_slug ||
    (fallbackSlugParam && branches.some((b) => b.slug === fallbackSlugParam)
      ? fallbackSlugParam
      : branches.some((b) => b.slug === contentId)
        ? contentId
        : null);

  if (!record && !resolvedSubjectSlug) {
    return (
      <div className="mx-auto w-full max-w-3xl pb-10">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100">
            <PlayCircle size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>

          <h1 className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white">
            İçerik bulunamadı veya yayından kaldırıldı
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">
            Aradığınız ders içeriği mevcut değil ya da henüz onaylanmamış. Konu
            Öğren merkezinden aktif sınava ait tüm ders akışlarına
            ulaşabilirsiniz.
          </p>

          <Link
            href="/panel/konu-ogren"
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
          >
            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Konu Öğren Merkezine Dön</span>
          </Link>
        </div>
      </div>
    );
  }

  const effectiveSlug =
    resolvedSubjectSlug || branches[0]?.slug || "fikih-ilmihal";

  return (
    <GuidedTopicStudyWorkspace
      subjectSlug={effectiveSlug}
      initialStep={initialStep}
      focusedContentId={record?.id ?? null}
      standaloneContentRecord={record}
      mode="content_watch"
    />
  );
}

export default function IcerikIzlePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-5xl animate-pulse space-y-4 rounded-2xl bg-slate-50 p-4 pb-10 dark:bg-slate-950">
          <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-8 w-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="aspect-video w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        </div>
      }
    >
      <IcerikIzleContent />
    </Suspense>
  );
}
