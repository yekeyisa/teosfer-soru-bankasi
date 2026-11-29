"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CircleAlert } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import CatalogTestAccordionList from "@/components/catalog/CatalogTestAccordionList";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import type {
  CatalogCategory,
  CatalogTest,
} from "@/lib/catalogSnapshotQuery";
import { examBranches } from "@/lib/exams";
import { startExamTestSession } from "@/lib/startExamTestSession";
import { useCatalogAccessRefresh } from "@/lib/useCatalogAccessRefresh";
import { useCatalogSnapshot } from "@/lib/useCatalogSnapshot";

type DenemeMode = "genel" | "brans";

function DenemelerHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading, refreshProfile } = useAuth();
  const { selectedExam, examReady } = useExam();
  const { confirm, toast } = useAppFeedback();

  const userId = user?.id;
  const turParam: DenemeMode =
    searchParams.get("tur") === "brans" ? "brans" : "genel";
  const dersParam = searchParams.get("ders")?.trim() ?? "";
  const kategoriParam = searchParams.get("kategori")?.trim() ?? "";
  const grupParam = searchParams.get("grup")?.trim() ?? "";

  const mode = turParam;
  const selectedBranchSlug = dersParam;
  const selectedCategoryKey = kategoriParam;
  const [startingTestId, setStartingTestId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/sign-in");
    }
  }, [authLoading, router, user]);

  const branches = useMemo(() => examBranches(selectedExam), [selectedExam]);

  const activeBranch = useMemo(() => {
    if (mode !== "brans") return null;
    if (selectedBranchSlug) {
      const matched = branches.find((b) => b.slug === selectedBranchSlug);
      if (matched) return matched;
    }
    return branches[0] ?? null;
  }, [branches, mode, selectedBranchSlug]);

  const accessRevision = useCatalogAccessRefresh(user?.id);

  const catalogQuery = useCatalogSnapshot({
    userId: user?.id,
    scope: mode === "genel" ? "general_exam" : "branch_exam",
    examType: selectedExam.toLowerCase(),
    subjectSlug: mode === "brans" ? activeBranch?.slug ?? null : null,
    accessRevision,
    enabled:
      !authLoading &&
      examReady &&
      Boolean(user?.id) &&
      (mode === "genel" || Boolean(activeBranch?.slug)),
  });

  const categories = useMemo<CatalogCategory[]>(
    () => catalogQuery.data?.categories ?? [],
    [catalogQuery.data?.categories]
  );

  const allTests = useMemo<CatalogTest[]>(
    () => catalogQuery.data?.tests ?? [],
    [catalogQuery.data?.tests]
  );

  const hasLegacyUncategorized = useMemo(
    () => allTests.some((t) => !t.category_id),
    [allTests]
  );

  const activeCategory = useMemo(() => {
    if (!selectedCategoryKey) return null;
    if (selectedCategoryKey === "legacy" && hasLegacyUncategorized) {
      return {
        id: "__legacy__",
        name: "Diğer Denemeler",
        slug: "legacy",
      };
    }
    return (
      categories.find(
        (cat) =>
          cat.slug === selectedCategoryKey ||
          String(cat.id) === selectedCategoryKey
      ) ?? null
    );
  }, [categories, hasLegacyUncategorized, selectedCategoryKey]);

  const categoryLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [categories]);

  const filteredTests = useMemo(() => {
    if (!activeCategory) return allTests;
    if (activeCategory.id === "__legacy__") {
      return allTests.filter((t) => !t.category_id);
    }
    return allTests.filter((t) => t.category_id === activeCategory.id);
  }, [activeCategory, allTests]);

  const syncUrl = useCallback(
    (nextMode: DenemeMode, nextBranch: string, nextCategory: string) => {
      const qs = new URLSearchParams();
      qs.set("tur", nextMode);
      if (nextMode === "brans" && nextBranch) {
        qs.set("ders", nextBranch);
      }
      if (nextCategory) {
        qs.set("kategori", nextCategory);
      }
      router.replace(`/panel/denemeler?${qs.toString()}`, { scroll: false });
    },
    [router]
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
          title: "Denemeyi Krediyle Aç",
          description: `“${test.title || `Deneme ${test.test_no}`}” ${test.credit_cost} kredi karşılığında açılıp başlatılacak. Onaylıyor musunuz?`,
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
            : "Deneme başlatılırken bir hata oluştu.";
        setActionError(message);
        toast({ message, variant: "error" });
      } finally {
        setStartingTestId(null);
      }
    },
    [confirm, refreshProfile, router, startingTestId, toast, userId]
  );

  const isLoading =
    authLoading ||
    !examReady ||
    (Boolean(user?.id) && catalogQuery.isPending);

  const queryError =
    catalogQuery.error instanceof Error
      ? catalogQuery.error.message
      : catalogQuery.error
        ? "Denemeler yüklenirken bir hata oluştu."
        : "";

  const displayError = actionError || queryError;
  const completedCount = filteredTests.filter((t) => t.is_completed).length;

  return (
    <div className="mx-auto w-full max-w-4xl pb-8">
      <Link
        href="/panel/kesfet"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold text-[var(--ts-text-secondary)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
      >
        <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        Keşfet
      </Link>

      <header className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--ts-muted)]">
            {selectedExam === "DKAB" ? "DKAB ÖABT" : selectedExam}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Denemeler
          </h1>
          <p className="mt-1 text-sm text-[var(--ts-text-secondary)]">
            Genel denemeleri ve ders odaklı branş denemelerini tek ekrandan filtreleyip çözün.
          </p>
        </div>

        {!isLoading && filteredTests.length > 0 ? (
          <span className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ts-text-secondary)]">
            {completedCount}/{filteredTests.length} tamamlandı
          </span>
        ) : null}
      </header>

      {/* Deneme türü sekmeleri */}
      <div
        role="tablist"
        aria-label="Deneme türü"
        className="mt-5 inline-flex w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1 sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "genel"}
          onClick={() => syncUrl("genel", "", "")}
          className={`flex-1 rounded-lg px-4 py-2 text-xs font-bold transition sm:flex-none sm:text-sm ${
            mode === "genel"
              ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
              : "text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
          }`}
        >
          Genel Denemeler
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === "brans"}
          onClick={() => {
            const firstSlug =
              selectedBranchSlug || branches[0]?.slug || "";
            syncUrl("brans", firstSlug, "");
          }}
          className={`flex-1 rounded-lg px-4 py-2 text-xs font-bold transition sm:flex-none sm:text-sm ${
            mode === "brans"
              ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
              : "text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
          }`}
        >
          Branş Denemeleri
        </button>
      </div>

      {/* Branş denemeleri ders hapları */}
      {mode === "brans" && branches.length > 0 ? (
        <div className="mt-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ts-muted)]">
            Branş Seçimi
          </p>
          <div
            role="group"
            aria-label="Branş filtresi"
            className="flex flex-wrap gap-1.5"
          >
            {branches.map((branch) => {
              const active = activeBranch?.slug === branch.slug;
              return (
                <button
                  key={branch.slug}
                  type="button"
                  aria-pressed={active}
                  onClick={() => syncUrl("brans", branch.slug, "")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {branch.name}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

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
        <div className="mt-5 animate-pulse space-y-3" aria-busy="true">
          <div className="flex gap-2">
            <div className="h-8 w-20 rounded-lg bg-[var(--surface-soft)]" />
            <div className="h-8 w-32 rounded-lg bg-[var(--surface-soft)]" />
          </div>
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-20 rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
            />
          ))}
        </div>
      ) : (
        <>
          {/* Kategori filtre hapları */}
          {categories.length > 0 || hasLegacyUncategorized ? (
            <div className="mt-4">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ts-muted)]">
                Deneme Türü
              </p>
              <div
                role="group"
                aria-label="Deneme kategorisi filtresi"
                className="flex flex-wrap gap-1.5"
              >
                <button
                  type="button"
                  aria-pressed={!activeCategory}
                  onClick={() => syncUrl(mode, activeBranch?.slug ?? "", "")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    !activeCategory
                      ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
                  }`}
                >
                  Tümü ({allTests.length})
                </button>

                {categories.map((cat) => {
                  const active = activeCategory?.id === cat.id;
                  const count = allTests.filter(
                    (t) => t.category_id === cat.id
                  ).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        const key = cat.slug || cat.id;
                        syncUrl(mode, activeBranch?.slug ?? "", key);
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

                {hasLegacyUncategorized ? (
                  <button
                    type="button"
                    aria-pressed={activeCategory?.id === "__legacy__"}
                    onClick={() =>
                      syncUrl(mode, activeBranch?.slug ?? "", "legacy")
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      activeCategory?.id === "__legacy__"
                        ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                        : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    Diğer ({allTests.filter((t) => !t.category_id).length})
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="mt-5">
            <CatalogTestAccordionList
              tests={filteredTests}
              itemPrefix="Deneme"
              initialGroupKey={grupParam || null}
              startingTestId={startingTestId}
              onSelectTest={(test) => void handleSelectTest(test)}
              categoryLabelById={categoryLabelById}
              emptyTitle={
                mode === "brans"
                  ? `${activeBranch?.name ?? "Seçili branş"} için henüz deneme bulunmuyor`
                  : "Bu kategoride henüz genel deneme bulunmuyor"
              }
              emptyDescription="Yeni denemeler eklendiğinde grup akordeonları altında doğrudan çözmeye başlayabilirsiniz."
            />
          </div>
        </>
      )}
    </div>
  );
}

export default function DenemelerPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-4xl animate-pulse space-y-4 pb-8">
          <div className="h-5 w-20 rounded bg-[var(--surface-muted)]" />
          <div className="h-8 w-44 rounded bg-[var(--surface-muted)]" />
          <div className="h-11 w-64 rounded-xl bg-[var(--surface-soft)]" />
          <div className="h-24 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      }
    >
      <DenemelerHubContent />
    </Suspense>
  );
}
