"use client";

import React, { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, GraduationCap, Loader2 } from "lucide-react";

import { useExam } from "@/app/context/ExamContext";
import { isStudentShellRoute } from "@/components/panel/AuthenticatedAppShell";
import { useDialogFocus } from "@/components/ui/useDialogFocus";
import type { CanonicalExamType } from "@/lib/exam-type";

const EXAM_OPTIONS: readonly {
  id: CanonicalExamType;
  label: string;
  subtitle: string;
}[] = [
  {
    id: "DKAB",
    label: "DKAB",
    subtitle: "Din Kültürü ve Ahlak Bilgisi Öğretmenliği (ÖABT)",
  },
  {
    id: "DHBT",
    label: "DHBT",
    subtitle: "Din Hizmetleri Alan Bilgisi Testi",
  },
  {
    id: "MBSTS",
    label: "MBSTS",
    subtitle: "Mesleki Bilgiler Seviye Tespit Sınavı",
  },
];

export default function ExamOnboardingModal() {
  const pathname = usePathname();
  const { selectedExam, setSelectedExam, savingExam, needsExamOnboarding } =
    useExam();

  const [draftExam, setDraftExam] = useState<CanonicalExamType | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLElement>(null);

  const open = needsExamOnboarding && isStudentShellRoute(pathname);

  useDialogFocus({
    open,
    onClose: () => {
      // İlk sınav tercihi zorunlu tek adımlı seçimdir; Escape ile atlanmaz.
    },
    containerRef: dialogRef,
  });

  if (!open) {
    return null;
  }

  const currentChoice = draftExam ?? selectedExam;

  const handleConfirm = async () => {
    if (savingExam) return;
    setErrorMessage(null);

    const ok = await setSelectedExam(currentChoice);
    if (!ok) {
      setErrorMessage(
        "Sınav tercihiniz kaydedilemedi. Lütfen tekrar deneyin."
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[105] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      role="presentation"
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="exam-onboarding-title"
        aria-describedby="exam-onboarding-desc"
        tabIndex={-1}
        className="relative z-10 w-full max-w-md rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[var(--foreground)] shadow-[var(--ts-shadow)] outline-none sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--foreground)]"
          >
            <GraduationCap size={21} strokeWidth={1.5} />
          </span>
          <div>
            <h2
              id="exam-onboarding-title"
              className="text-lg font-extrabold tracking-tight text-[var(--foreground)]"
            >
              Hedef Sınavını Seç
            </h2>
            <p
              id="exam-onboarding-desc"
              className="mt-0.5 text-xs font-medium leading-5 text-[var(--ts-text-secondary)]"
            >
              Çalışma planı, denemeler ve analizler seçtiğin sınava göre hazırlanır.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {EXAM_OPTIONS.map((option) => {
            const active = currentChoice === option.id;
            return (
              <button
                key={option.id}
                type="button"
                disabled={savingExam}
                onClick={() => {
                  setDraftExam(option.id);
                  if (errorMessage) setErrorMessage(null);
                }}
                aria-pressed={active}
                className={[
                  "flex min-h-[58px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]",
                  active
                    ? "border-[var(--border-strong)] bg-black/[0.06] dark:bg-white/[0.08]"
                    : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]",
                ].join(" ")}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--foreground)]">
                    {option.label}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[var(--ts-text-secondary)]">
                    {option.subtitle}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className={[
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition",
                    active
                      ? "border-[var(--foreground)] bg-[var(--foreground)] text-[var(--surface)]"
                      : "border-[var(--border-strong)] bg-transparent",
                  ].join(" ")}
                >
                  {active ? <Check size={14} strokeWidth={2} /> : null}
                </span>
              </button>
            );
          })}
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="mt-3 text-xs font-semibold text-[var(--ts-danger)]"
          >
            {errorMessage}
          </p>
        ) : null}

        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={savingExam}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] disabled:cursor-wait disabled:opacity-70"
        >
          {savingExam ? (
            <>
              <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
              <span>Kaydediliyor...</span>
            </>
          ) : (
            <span>{currentChoice} ile Başla</span>
          )}
        </button>

        <p className="mt-2.5 text-center text-[11px] font-medium text-[var(--ts-muted)]">
          Aktif sınavını dilediğin zaman sol kenar çubuğundan veya Profil sayfasından değiştirebilirsin.
        </p>
      </section>
    </div>
  );
}
