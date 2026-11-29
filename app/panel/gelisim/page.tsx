"use client";

import React, { Suspense, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import GelisimAnalizTab from "@/components/gelisim/GelisimAnalizTab";
import GelisimHedefTab from "@/components/gelisim/GelisimHedefTab";
import GelisimOzetTab from "@/components/gelisim/GelisimOzetTab";
import GelisimPerformansTab from "@/components/gelisim/GelisimPerformansTab";
import GelisimSonuclarTab from "@/components/gelisim/GelisimSonuclarTab";
import GelisimZayifBranslarTab from "@/components/gelisim/GelisimZayifBranslarTab";

type GelisimTabId =
  | "ozet"
  | "analiz"
  | "performans"
  | "zayif-branslar"
  | "sonuclar"
  | "hedef";

const GELISIM_TABS: ReadonlyArray<{ id: GelisimTabId; label: string }> = [
  { id: "ozet", label: "Genel Özet" },
  { id: "analiz", label: "Analiz" },
  { id: "performans", label: "Performans" },
  { id: "zayif-branslar", label: "Zayıf Branşlar" },
  { id: "sonuclar", label: "Sonuçlar" },
  { id: "hedef", label: "Hedef" },
];

function resolveGelisimTab(
  sekmeParam: string | null,
  sessionIdParam: string | null
): GelisimTabId {
  if (sessionIdParam && !sekmeParam) return "sonuclar";
  if (
    sekmeParam === "ozet" ||
    sekmeParam === "analiz" ||
    sekmeParam === "performans" ||
    sekmeParam === "zayif-branslar" ||
    sekmeParam === "sonuclar" ||
    sekmeParam === "hedef"
  ) {
    return sekmeParam;
  }
  return "ozet";
}

function GelisimHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const sekmeParam = searchParams.get("sekme");
  const sessionIdParam = searchParams.get("session_id");
  const activeTab = resolveGelisimTab(sekmeParam, sessionIdParam);

  const selectTab = useCallback(
    (nextTab: GelisimTabId) => {
      const nextParams = new URLSearchParams();
      if (nextTab !== "ozet") {
        nextParams.set("sekme", nextTab);
      }
      const query = nextParams.toString();
      router.replace(query ? `/panel/gelisim?${query}` : "/panel/gelisim", {
        scroll: false,
      });
    },
    [router]
  );

  return (
    <div className="mx-auto w-full max-w-5xl pb-8">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--foreground)] sm:text-3xl">
          Gelişim Merkezi
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-[var(--ts-text-secondary)]">
          Analiz, performans eğrisi, zayıf branşlar, sınav sonuçları ve hedef takibini tek merkezden incele.
        </p>
      </header>

      <div className="-mx-1 mt-5 overflow-x-auto px-1">
        <div
          role="tablist"
          aria-label="Gelişim sekmeleri"
          className="inline-flex min-w-max items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1"
        >
          {GELISIM_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`gelisim-tab-${tab.id}`}
                aria-selected={active}
                aria-controls={`gelisim-panel-${tab.id}`}
                onClick={() => selectTab(tab.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                  active
                    ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
                    : "text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        role="tabpanel"
        id={`gelisim-panel-${activeTab}`}
        aria-labelledby={`gelisim-tab-${activeTab}`}
        className="mt-6"
      >
        {activeTab === "ozet" ? <GelisimOzetTab /> : null}
        {activeTab === "analiz" ? <GelisimAnalizTab /> : null}
        {activeTab === "performans" ? <GelisimPerformansTab /> : null}
        {activeTab === "zayif-branslar" ? <GelisimZayifBranslarTab /> : null}
        {activeTab === "sonuclar" ? <GelisimSonuclarTab /> : null}
        {activeTab === "hedef" ? <GelisimHedefTab /> : null}
      </div>
    </div>
  );
}

export default function GelisimPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-5xl animate-pulse space-y-4 pb-8">
          <div className="h-8 w-48 rounded bg-[var(--surface-muted)]" />
          <div className="h-4 w-96 max-w-full rounded bg-[var(--surface-soft)]" />
          <div className="h-11 w-full max-w-xl rounded-xl bg-[var(--surface-soft)]" />
          <div className="h-48 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      }
    >
      <GelisimHubContent />
    </Suspense>
  );
}
