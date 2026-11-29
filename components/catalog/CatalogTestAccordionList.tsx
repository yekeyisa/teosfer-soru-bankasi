"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Coins,
  FileCheck2,
  Loader2,
  Play,
} from "lucide-react";

import type { CatalogTest } from "@/lib/catalogSnapshotQuery";

export type TestGroupBucket = {
  key: string;
  label: string;
  start: number;
  end: number;
  tests: CatalogTest[];
  completedCount: number;
};

type Props = {
  tests: CatalogTest[];
  groupSize?: number;
  itemPrefix?: string;
  initialGroupKey?: string | null;
  startingTestId: string | null;
  onSelectTest: (test: CatalogTest) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  categoryLabelById?: Map<string, string>;
};

export function buildTestGroups(
  tests: CatalogTest[],
  groupSize = 10,
  itemPrefix = "Test"
): TestGroupBucket[] {
  const sorted = [...tests].sort((a, b) => a.test_no - b.test_no);
  const buckets = new Map<string, TestGroupBucket>();

  for (const test of sorted) {
    const testNo = Math.max(1, Number(test.test_no) || 1);
    const groupIndex = Math.floor((testNo - 1) / groupSize);
    const start = groupIndex * groupSize + 1;
    const end = (groupIndex + 1) * groupSize;
    const key = `${start}-${end}`;

    const existing = buckets.get(key);
    if (existing) {
      existing.tests.push(test);
      if (test.is_completed) existing.completedCount += 1;
    } else {
      buckets.set(key, {
        key,
        label: `${itemPrefix} ${start}–${end}`,
        start,
        end,
        tests: [test],
        completedCount: test.is_completed ? 1 : 0,
      });
    }
  }

  return Array.from(buckets.values()).sort((a, b) => a.start - b.start);
}

export default function CatalogTestAccordionList({
  tests,
  groupSize = 10,
  itemPrefix = "Test",
  initialGroupKey = null,
  startingTestId,
  onSelectTest,
  emptyTitle = "Henüz test bulunmuyor",
  emptyDescription = "Bu kategori için eklenecek testler hazır olduğunda burada listelenir.",
  categoryLabelById,
}: Props) {
  const groups = useMemo(
    () => buildTestGroups(tests, groupSize, itemPrefix),
    [tests, groupSize, itemPrefix]
  );

  const defaultOpenKey = useMemo(() => {
    if (groups.length === 0) return "";
    if (initialGroupKey && groups.some((g) => g.key === initialGroupKey)) {
      return initialGroupKey;
    }
    const firstIncomplete = groups.find(
      (g) => g.completedCount < g.tests.length
    );
    return firstIncomplete?.key ?? groups[0].key;
  }, [groups, initialGroupKey]);

  const [manualOpenState, setManualOpenState] = useState<
    Record<string, boolean>
  >({});

  if (groups.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-10 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--foreground)]">
          <FileCheck2 size={20} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <h3 className="mt-3 text-base font-bold text-[var(--foreground)]">
          {emptyTitle}
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-[var(--ts-text-secondary)]">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const isOpen =
          group.key in manualOpenState
            ? manualOpenState[group.key]
            : groups.length === 1 || group.key === defaultOpenKey;
        const allDone = group.completedCount === group.tests.length;

        return (
          <section
            key={group.key}
            className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() =>
                setManualOpenState((prev) => ({
                  ...prev,
                  [group.key]: !isOpen,
                }))
              }
              className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--border-strong)]"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[var(--foreground)] sm:text-[15px]">
                    {group.label}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      allDone
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "bg-black/[0.05] text-[var(--ts-text-secondary)] dark:bg-white/[0.08]"
                    }`}
                  >
                    {group.completedCount}/{group.tests.length} tamamlandı
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--ts-text-secondary)]">
                  {group.tests.length} adet {itemPrefix.toLocaleLowerCase("tr-TR")}
                </p>
              </div>

              <ChevronDown
                size={18}
                strokeWidth={1.5}
                aria-hidden="true"
                className={`shrink-0 text-[var(--ts-muted)] transition-transform duration-150 ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isOpen ? (
              <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {group.tests.map((test) => {
                  const isStarting = startingTestId === test.id;
                  const requiresCredit =
                    !test.is_free &&
                    !test.is_unlocked &&
                    Number(test.credit_cost ?? 0) > 0;
                  const categoryLabel =
                    test.category_id && categoryLabelById
                      ? categoryLabelById.get(test.category_id)
                      : undefined;

                  return (
                    <div
                      key={test.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-[var(--surface-soft)]/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--foreground)]">
                            {test.title?.trim() ||
                              `${itemPrefix} ${test.test_no}`}
                          </span>

                          {test.is_completed ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2
                                size={12}
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                              Tamamlandı
                            </span>
                          ) : test.is_free ? (
                            <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] font-semibold text-[var(--ts-text-secondary)] dark:bg-white/[0.08]">
                              Ücretsiz
                            </span>
                          ) : test.is_unlocked ? (
                            <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] font-semibold text-[var(--ts-text-secondary)] dark:bg-white/[0.08]">
                              Erişime Açık
                            </span>
                          ) : requiresCredit ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--foreground)]">
                              <Coins
                                size={12}
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              {test.credit_cost} kredi
                            </span>
                          ) : null}
                        </div>

                        {categoryLabel ? (
                          <p className="mt-0.5 truncate text-[11px] text-[var(--ts-muted)]">
                            {categoryLabel}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(startingTestId)}
                        onClick={() => onSelectTest(test)}
                        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--ts-brand)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--ts-brand-pressed)] disabled:opacity-50"
                      >
                        {isStarting ? (
                          <>
                            <Loader2
                              size={14}
                              strokeWidth={1.5}
                              className="animate-spin"
                              aria-hidden="true"
                            />
                            <span>Başlatılıyor...</span>
                          </>
                        ) : (
                          <>
                            <Play
                              size={13}
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span>
                              {test.is_completed
                                ? "Tekrar Çöz"
                                : requiresCredit
                                  ? "Aç & Başlat"
                                  : "Başlat"}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
