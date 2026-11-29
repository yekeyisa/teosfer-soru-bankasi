"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  FileCheck2,
  NotebookPen,
  StickyNote,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import { examBranches, examBranchName } from "@/lib/exams";
import { supabase } from "@/lib/supabaseClient";

type PublishedNoteMeta = {
  id: string;
  subject_id: string;
  title: string;
};

function KonuOgrenSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Konu öğren içeriği yükleniyor"
      className="mx-auto w-full max-w-5xl animate-pulse pb-8"
    >
      <div className="max-w-3xl">
        <div className="h-4 w-24 rounded bg-[var(--surface-muted)]" />
        <div className="mt-3 h-8 w-48 rounded-lg bg-[var(--surface-muted)]" />
        <div className="mt-3 h-4 w-80 max-w-full rounded bg-[var(--surface-soft)]" />
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <div className="h-9 w-9 rounded-lg bg-[var(--surface-soft)]" />
            <div className="mt-3 h-4 w-32 rounded bg-[var(--surface-muted)]" />
            <div className="mt-2 h-3.5 w-44 rounded bg-[var(--surface-soft)]" />
          </div>
        ))}
      </div>

      <div className="mt-8">
        <div className="h-6 w-28 rounded bg-[var(--surface-muted)]" />
        <div className="mt-4 space-y-2.5">
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="flex items-center gap-3.5">
                <div className="h-10 w-10 rounded-xl bg-[var(--surface-soft)]" />
                <div>
                  <div className="h-4 w-40 rounded bg-[var(--surface-muted)]" />
                  <div className="mt-2 h-3 w-56 rounded bg-[var(--surface-soft)]" />
                </div>
              </div>
              <div className="h-8 w-24 rounded-lg bg-[var(--surface-soft)]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function KonuOgrenPage() {
  const { user, loading: authLoading } = useAuth();
  const { selectedExam, examReady } = useExam();

  const [publishedNotes, setPublishedNotes] = useState<PublishedNoteMeta[]>([]);
  const [personalNoteCount, setPersonalNoteCount] = useState<number>(0);
  const [materialsLoading, setMaterialsLoading] = useState(true);

  useEffect(() => {
    if (authLoading || !examReady) return;
    let cancelled = false;

    async function loadMaterials() {
      setMaterialsLoading(true);
      try {
        const publishedPromise = supabase
          .from("subject_notes")
          .select("id, subject_id, title")
          .order("subject_id", { ascending: true });

        const personalPromise = user?.id
          ? supabase
              .from("student_subject_notes")
              .select("id", { count: "exact", head: true })
              .eq("user_id", user.id)
              .eq("exam_type", selectedExam)
          : Promise.resolve({ count: 0, error: null });

        const [publishedResult, personalResult] = await Promise.all([
          publishedPromise,
          personalPromise,
        ]);

        if (cancelled) return;

        setPublishedNotes(
          publishedResult.error
            ? []
            : ((publishedResult.data ?? []) as PublishedNoteMeta[])
        );
        setPersonalNoteCount(
          personalResult.error ? 0 : Number(personalResult.count ?? 0)
        );
      } finally {
        if (!cancelled) {
          setMaterialsLoading(false);
        }
      }
    }

    void loadMaterials();

    return () => {
      cancelled = true;
    };
  }, [authLoading, examReady, selectedExam, user?.id]);

  const branches = useMemo(() => examBranches(selectedExam), [selectedExam]);

  const summaryCountBySlug = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of publishedNotes) {
      const normalizedSubject = note.subject_id.trim();
      const matched = branches.find(
        (b) =>
          b.slug === normalizedSubject ||
          examBranchName(selectedExam, normalizedSubject) === b.name
      );
      if (matched) {
        counts.set(matched.slug, (counts.get(matched.slug) ?? 0) + 1);
      }
    }
    return counts;
  }, [branches, publishedNotes, selectedExam]);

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

  return (
    <div className="mx-auto w-full max-w-5xl pb-8">
      <header className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--ts-muted)]">
          {examDisplayLabel}
        </p>
        <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--foreground)] sm:text-3xl">
          Konu Öğren
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--ts-text-secondary)] sm:text-base">
          Ders özetlerini inceleyin, kendi çalışma notlarınızı tutun ve konu testleriyle öğrendiklerinizi pekiştirin.
        </p>
      </header>

      {/* /panel/calisma/notlar ve /panel/brans-testleri ile doğrudan entegre materyal akışı */}
      <section
        aria-label="Ders materyali araçları"
        className="mt-6 grid gap-3 sm:grid-cols-3"
      >
        <Link
          href="/panel/calisma/notlar#published-heading"
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--foreground)]">
                <BookOpenText size={18} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] font-semibold text-[var(--ts-text-secondary)] dark:bg-white/[0.08]">
                {materialsLoading ? "…" : `${totalExamSummaries} özet`}
              </span>
            </div>
            <h2 className="mt-3 text-sm font-bold text-[var(--foreground)]">
              Hazır Konu Özetleri
            </h2>
            <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
              {examDisplayLabel} müfredatına ait yayınlanmış ders özetlerini oku.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]">
            Özetleri aç
            <ArrowRight
              size={14}
              strokeWidth={1.5}
              className="transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </Link>

        <Link
          href="/panel/calisma/notlar?yeni=1"
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--foreground)]">
                <NotebookPen size={18} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] font-semibold text-[var(--ts-text-secondary)] dark:bg-white/[0.08]">
                {materialsLoading ? "…" : `${personalNoteCount} notum`}
              </span>
            </div>
            <h2 className="mt-3 text-sm font-bold text-[var(--foreground)]">
              Kişisel Ders Notlarım
            </h2>
            <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
              Çalışırken kendi özet ve tekrar notlarını oluştur, düzenle ve sakla.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]">
            Not ekle / görüntüle
            <ArrowRight
              size={14}
              strokeWidth={1.5}
              className="transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </Link>

        <Link
          href="/panel/brans-testleri"
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--foreground)]">
                <FileCheck2 size={18} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] font-semibold text-[var(--ts-text-secondary)] dark:bg-white/[0.08]">
                {branches.length} ders
              </span>
            </div>
            <h2 className="mt-3 text-sm font-bold text-[var(--foreground)]">
              Konu Pekiştirme Testleri
            </h2>
            <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
              Çalıştığın dersin ünite ve konu testlerini çözerek bilgini ölç.
            </p>
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]">
            Branş testlerine git
            <ArrowRight
              size={14}
              strokeWidth={1.5}
              className="transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </Link>
      </section>

      <section aria-labelledby="courses-title" className="mt-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2
              id="courses-title"
              className="text-lg font-extrabold text-[var(--foreground)] sm:text-xl"
            >
              Dersler ve Materyaller
            </h2>
            <p className="mt-1 text-xs text-[var(--ts-text-secondary)] sm:text-sm">
              Her ders için konu özetlerine, kişisel notlarınıza veya konu testlerine doğrudan geçin.
            </p>
          </div>
          <span className="shrink-0 text-xs font-semibold text-[var(--ts-muted)] sm:text-sm">
            {branches.length} ders
          </span>
        </div>

        <div className="mt-4 space-y-2.5">
          {branches.map((branch) => {
            const summaryCount = summaryCountBySlug.get(branch.slug) ?? 0;

            return (
              <div
                key={branch.slug}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-sm font-bold text-[var(--foreground)]">
                    {branch.name.charAt(0)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-[var(--foreground)] sm:text-base">
                        {branch.name}
                      </h3>
                      {!materialsLoading && summaryCount > 0 ? (
                        <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] font-medium text-[var(--ts-text-secondary)] dark:bg-white/[0.08]">
                          {summaryCount} konu özeti
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ts-text-secondary)]">
                      Konu özeti, kişisel notlar ve ünite testleri
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/panel/calisma/notlar?ders=${encodeURIComponent(branch.slug)}`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] transition hover:border-[var(--border-strong)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                  >
                    <StickyNote size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>Özet &amp; Notlar</span>
                  </Link>

                  <Link
                    href={`/panel/brans-testleri/${branch.slug}`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--ts-brand)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--ts-brand-pressed)]"
                  >
                    <FileCheck2 size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>Testleri Çöz</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
