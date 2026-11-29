"use client";

import React, { Suspense, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";

import GuidedTopicStudyWorkspace from "@/components/konu-ogren/GuidedTopicStudyWorkspace";
import { parseGuidedStep } from "@/lib/guided-study";

function KonuDetayContent() {
  const params = useParams();
  const searchParams = useSearchParams();

  const subjectSlug = useMemo(() => {
    const raw = params?.slug;
    const str = Array.isArray(raw) ? raw[0] ?? "" : String(raw ?? "");
    try {
      return decodeURIComponent(str).trim();
    } catch {
      return str.trim();
    }
  }, [params]);

  const initialStep = parseGuidedStep(searchParams.get("adim")) ?? "oku";
  const focusedContentId = searchParams.get("icerik")?.trim() || null;

  return (
    <GuidedTopicStudyWorkspace
      subjectSlug={subjectSlug}
      initialStep={initialStep}
      focusedContentId={focusedContentId}
      mode="subject_detail"
    />
  );
}

export default function KonuOgrenSubjectDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-5xl animate-pulse space-y-4 rounded-2xl bg-slate-50 p-4 pb-10 dark:bg-slate-950">
          <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-8 w-64 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-16 w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        </div>
      }
    >
      <KonuDetayContent />
    </Suspense>
  );
}
