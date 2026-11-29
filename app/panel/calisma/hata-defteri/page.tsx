"use client";

import React, { Suspense, useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import TekrarBekleyenlerTab from "@/components/hata-defteri/TekrarBekleyenlerTab";
import TumYanlislarimTab from "@/components/hata-defteri/TumYanlislarimTab";

type NotebookTab = "tekrar" | "tum";

function resolveNotebookTab(
  sekmeParam: string | null,
  sessionParam: string | null
): NotebookTab {
  if (sessionParam) return "tekrar";
  if (sekmeParam === "tum") return "tum";
  return "tekrar";
}

function HataDefteriHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const sekmeParam = searchParams.get("sekme");
  const sessionParam = searchParams.get("session");
  const activeTab = resolveNotebookTab(sekmeParam, sessionParam);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/sign-in");
    }
  }, [authLoading, router, user]);

  const setActiveTab = useCallback(
    (nextTab: NotebookTab) => {
      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.set("sekme", nextTab);
      if (nextTab === "tum") {
        nextParams.delete("session");
      }
      router.replace(
        `/panel/calisma/hata-defteri?${nextParams.toString()}`,
        { scroll: false }
      );
    },
    [router, searchParams]
  );

  return (
    <div className="mx-auto w-full max-w-4xl pb-8">
      <Link
        href="/panel/calisma"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold text-[var(--ts-text-secondary)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
      >
        <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        Çalışma
      </Link>

      <header className="mt-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--foreground)] sm:text-3xl">
          Hata Defteri
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-[var(--ts-text-secondary)]">
          Aralıklı tekrar zamanı gelen sorularınızı çözün veya tüm kayıtlı yanlışlarınızı inceleyin.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Hata defteri sekmeleri"
        className="mt-5 inline-flex w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1 sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          id="tab-tekrar"
          aria-selected={activeTab === "tekrar"}
          aria-controls="panel-tekrar"
          onClick={() => setActiveTab("tekrar")}
          className={`flex-1 rounded-lg px-4 py-2 text-xs font-bold transition sm:flex-none sm:text-sm ${
            activeTab === "tekrar"
              ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
              : "text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
          }`}
        >
          Tekrar Bekleyenler
        </button>

        <button
          type="button"
          role="tab"
          id="tab-tum"
          aria-selected={activeTab === "tum"}
          aria-controls="panel-tum"
          onClick={() => setActiveTab("tum")}
          className={`flex-1 rounded-lg px-4 py-2 text-xs font-bold transition sm:flex-none sm:text-sm ${
            activeTab === "tum"
              ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
              : "text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
          }`}
        >
          Tüm Yanlışlarım
        </button>
      </div>

      <div className="mt-5">
        {activeTab === "tekrar" ? (
          <div role="tabpanel" id="panel-tekrar" aria-labelledby="tab-tekrar">
            <TekrarBekleyenlerTab />
          </div>
        ) : (
          <div role="tabpanel" id="panel-tum" aria-labelledby="tab-tum">
            <TumYanlislarimTab
              onSwitchToTekrar={() => setActiveTab("tekrar")}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function HataDefteriPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-4xl animate-pulse space-y-4 pb-8">
          <div className="h-5 w-24 rounded bg-[var(--surface-muted)]" />
          <div className="h-8 w-48 rounded bg-[var(--surface-muted)]" />
          <div className="h-10 w-72 rounded-xl bg-[var(--surface-soft)]" />
          <div className="h-44 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      }
    >
      <HataDefteriHubContent />
    </Suspense>
  );
}
