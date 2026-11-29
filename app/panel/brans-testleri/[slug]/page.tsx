"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CircleAlert } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import CatalogTestAccordionList from "@/components/catalog/CatalogTestAccordionList";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import type {
  CatalogCategory,
  CatalogTest,
} from "@/lib/catalogSnapshotQuery";
import { examBranchName } from "@/lib/exams";
import { startExamTestSession } from "@/lib/startExamTestSession";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";
import { useCatalogSnapshot } from "@/lib/useCatalogSnapshot";

function BranchTestsDetailContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const { user, loading: authLoading, refreshProfile } = useAuth();
  const { selectedExam, examReady } = useExam();
  const { confirm, toast } = useAppFeedback();

  const branchSlug = useMemo(() => {
    const raw = params?.slug;
    const str = Array.isArray(raw) ? raw[0] ?? "" : String(raw ?? "");
    try {
      return decodeURIComponent(str).trim();
    } catch {
      return str.trim();
    }
  }, [params]);

  const userId = user?.id;
  const kategoriParam = searchParams.get("kategori")?.trim() ?? "";
  const altParam = searchParams.get("alt")?.trim() ?? "";
  const grupParam = searchParams.get("grup")?.trim() ?? "";

  const selectedRootSlug = kategoriParam;
  const selectedSubSlug = altParam;
  const [startingTestId, setStartingTestId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/sign-in");
    }
  }, [authLoading, router, user]);

  const activeExamLower = selectedExam.toLowerCase();
  const accessRevision = useCatalogAccessRefresh(user?.id);

  const catalogQuery = useCatalogSnapshot({
    userId: user?.id,
    scope: "branch_test",
    examType: activeExamLower,
    subjectSlug: branchSlug,
    accessRevision,
    enabled: !authLoading && examReady && Boolean(user?.id && branchSlug),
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
    if (!selectedRootSlug) return null;
    return (
      rootCategories.find(
        (cat) =>
          cat.slug === selectedRootSlug || String(cat.id) === selectedRootSlug
      ) ?? null
    );
  }, [rootCategories, selectedRootSlug]);

  const subCategories = useMemo(() => {
    if (!activeRootCategory) return [];
    return categories.filter(
      (cat) => cat.parent_category_id === activeRootCategory.id
    );
  }, [activeRootCategory, categories]);

  const activeSubCategory = useMemo(() => {
    if (!selectedSubSlug || selectedSubSlug === "grup") return null;
    return (
      subCategories.find(
        (cat) =>
          cat.slug === selectedSubSlug || String(cat.id) === selectedSubSlug
      ) ?? null
    );
  }, [selectedSubSlug, subCategories]);

  const categoryLabelById = useMemo(() => {
    const byId = new Map<string, CatalogCategory>();
    for (const cat of categories) {
      byId.set(cat.id, cat);
    }
    const labels = new Map<string, string>();
    for (const cat of categories) {
      const parent = cat.parent_category_id
        ? byId.get(cat.parent_category_id)
        : null;
      labels.set(
        cat.id,
        parent ? `${parent.name} · ${cat.name}` : cat.name
      );
    }
    return labels;
  }, [categories]);

  const filteredTests = useMemo(() => {
    if (activeSubCategory) {
      return allTests.filter((t) => t.category_id === activeSubCategory.id);
    }
    if (activeRootCategory) {
      const allowedIds = new Set<string>([
        activeRootCategory.id,
        ...subCategories.map((sub) => sub.id),
      ]);
      return allTests.filter(
        (t) => Boolean(t.category_id && allowedIds.has(t.category_id))
      );
    }
    return allTests;
  }, [activeRootCategory, activeSubCategory, allTests, subCategories]);

  const syncUrlFilters = useCallback(
    (nextRoot: string, nextSub: string) => {
      const next = new URLSearchParams();
      if (nextRoot) next.set("kategori", nextRoot);
      if (nextSub) next.set("alt", nextSub);
      const qs = next.toString();
      router.replace(
        qs
          ? `/panel/brans-testleri/${encodeURIComponent(branchSlug)}?${qs}`
          : `/panel/brans-testleri/${encodeURIComponent(branchSlug)}`,
        { scroll: false }
      );
    },
    [branchSlug, router]
  );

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

      setActionError("");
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
        setActionError(message);
        toast({ message, variant: "error" });
      } finally {
        setStartingTestId(null);
      }
    },
    [confirm, refreshProfile, router, startingTestId, toast, userId]
  );

  const branchTitle =
    catalogQuery.data?.subject?.name ||
    examBranchName(selectedExam, branchSlug) ||
    branchSlug;

  const isLoading =
    authLoading ||
    !examReady ||
    (Boolean(user?.id && branchSlug) && catalogQuery.isPending);

  const queryError =
    catalogQuery.error instanceof Error
      ? catalogQuery.error.message
      : catalogQuery.error
        ? "Branş testleri yüklenirken bir hata oluştu."
        : "";

  const displayError = actionError || queryError;
  const completedTotal = filteredTests.filter((t) => t.is_completed).length;

  return (
    <div className="mx-auto w-full max-w-4xl pb-8">
      <Link
        href="/panel/brans-testleri"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold text-[var(--ts-text-secondary)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
      >
        <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        Branş Testleri
      </Link>

      <header className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--ts-muted)]">
            {selectedExam === "DKAB" ? "DKAB ÖABT" : selectedExam}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--foreground)] sm:text-3xl">
            {branchTitle}
          </h1>
          <p className="mt-1 text-sm text-[var(--ts-text-secondary)]">
            Kategori ve alt konuları filtreleyip test gruplarından hemen çözmeye başlayın.
          </p>
        </div>

        {!isLoading && filteredTests.length > 0 ? (
          <span className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ts-text-secondary)]">
            {completedTotal}/{filteredTests.length} tamamlandı
          </span>
        ) : null}
      </header>

      {displayError ? (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-3 text-xs font-medium text-rose-700 dark:text-rose-200"
        >
          <CircleAlert
            size={16}
            strokeWidth={1.5}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>{displayError}</span>
        </div>
      ) : null}

      {isLoading ? (
        <div className="mt-6 animate-pulse space-y-3" aria-busy="true">
          <div className="flex gap-2">
            <div className="h-9 w-20 rounded-lg bg-[var(--surface-soft)]" />
            <div className="h-9 w-28 rounded-lg bg-[var(--surface-soft)]" />
            <div className="h-9 w-32 rounded-lg bg-[var(--surface-soft)]" />
          </div>
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="h-20 rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
            />
          ))}
        </div>
      ) : (
        <>
          {/* Ana kategori filtre hapları */}
          {rootCategories.length > 0 ? (
            <div className="mt-5">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ts-muted)]">
                Kategoriler
              </p>
              <div
                role="group"
                aria-label="Ana kategori filtresi"
                className="flex flex-wrap gap-1.5"
              >
                <button
                  type="button"
                  aria-pressed={!activeRootCategory}
                  onClick={() => syncUrlFilters("", "")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    !activeRootCategory
                      ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
                  }`}
                >
                  Tümü ({allTests.length})
                </button>

                {rootCategories.map((cat) => {
                  const active = activeRootCategory?.id === cat.id;
                  const childIds = new Set<string>([
                    cat.id,
                    ...categories
                      .filter((sub) => sub.parent_category_id === cat.id)
                      .map((sub) => sub.id),
                  ]);
                  const count = allTests.filter(
                    (t) => Boolean(t.category_id && childIds.has(t.category_id))
                  ).length;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        const slug = cat.slug || cat.id;
                        syncUrlFilters(slug, "");
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                          : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {cat.name} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Alt kategori filtre hapları */}
          {activeRootCategory && subCategories.length > 0 ? (
            <div className="mt-4">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ts-muted)]">
                Alt Konular
              </p>
              <div
                role="group"
                aria-label="Alt kategori filtresi"
                className="flex flex-wrap gap-1.5"
              >
                <button
                  type="button"
                  aria-pressed={!activeSubCategory}
                  onClick={() => {
                    const rootSlug =
                      activeRootCategory.slug || activeRootCategory.id;
                    syncUrlFilters(rootSlug, "");
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    !activeSubCategory
                      ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
                  }`}
                >
                  Tüm Alt Konular
                </button>

                {subCategories.map((sub) => {
                  const active = activeSubCategory?.id === sub.id;
                  const count = allTests.filter(
                    (t) => t.category_id === sub.id
                  ).length;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        const rootSlug =
                          activeRootCategory.slug || activeRootCategory.id;
                        const subSlug = sub.slug || sub.id;
                        syncUrlFilters(rootSlug, subSlug);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                          : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {sub.name} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Test grubu akordeonları */}
          <div className="mt-5">
            <CatalogTestAccordionList
              tests={filteredTests}
              itemPrefix="Test"
              initialGroupKey={grupParam || null}
              startingTestId={startingTestId}
              onSelectTest={(test) => void handleSelectTest(test)}
              categoryLabelById={categoryLabelById}
              emptyTitle="Bu seçimde henüz test bulunmuyor"
              emptyDescription="Farklı bir kategori filtresi seçebilir veya tüm ders testlerini görüntüleyebilirsiniz."
            />
          </div>
        </>
      )}
    </div>
  );
}

export default function BranchTestsSlugPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-4xl animate-pulse space-y-4 pb-8">
          <div className="h-5 w-28 rounded bg-[var(--surface-muted)]" />
          <div className="h-8 w-56 rounded bg-[var(--surface-muted)]" />
          <div className="h-24 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      }
    >
      <BranchTestsDetailContent />
    </Suspense>
  );
}
