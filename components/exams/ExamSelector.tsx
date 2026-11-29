"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, GraduationCap, Loader2 } from "lucide-react";

import { useExam } from "@/app/context/ExamContext";
import { VALID_EXAM_TYPES, type CanonicalExamType } from "@/lib/exam-type";

type ExamSelectorProps = {
  compact?: boolean;
  rail?: boolean;
};

export default function ExamSelector({
  compact = false,
  rail = false,
}: ExamSelectorProps) {
  const { selectedExam, setSelectedExam, savingExam } = useExam();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleChange = async (nextExam: CanonicalExamType) => {
    if (nextExam === selectedExam || savingExam) {
      setOpen(false);
      return;
    }

    setError("");
    const ok = await setSelectedExam(nextExam);
    if (!ok) {
      setError("Sınav tercihi kaydedilemedi.");
      return;
    }

    setOpen(false);
  };

  return (
    <div
      ref={rootRef}
      className={
        rail
          ? "relative px-1.5 py-2"
          : compact
            ? "relative"
            : "relative px-3 py-3"
      }
    >
      <button
        type="button"
        onClick={() => !savingExam && setOpen((value) => !value)}
        disabled={savingExam}
        title={`Aktif sınav: ${selectedExam}`}
        aria-label={`Aktif sınav: ${selectedExam}. Değiştirmek için tıklayın`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={
          rail
            ? "teosfer-rail-exam-menu"
            : compact
              ? "teosfer-mobile-exam-menu"
              : "teosfer-exam-menu"
        }
        className={[
          "group flex items-center border bg-[var(--ts-surface)] text-left text-[var(--ts-text)] transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
          rail
            ? "min-h-10 w-full flex-col justify-center gap-0.5 rounded-lg px-1 py-1.5 text-center"
            : compact
              ? "min-h-10 w-full justify-center gap-1 rounded-lg px-2.5 text-xs font-bold"
              : "min-h-11 w-full gap-2.5 rounded-lg px-2.5 py-2",
          open
            ? "border-[var(--ts-border-strong)] bg-black/[0.04] dark:bg-white/[0.06]"
            : "border-[var(--ts-border)] hover:border-[var(--ts-border-strong)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]",
          savingExam ? "cursor-wait opacity-75" : "cursor-pointer",
        ].join(" ")}
      >
        {!compact && !rail && (
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/[0.04] text-[var(--ts-text)] dark:bg-white/[0.06]"
          >
            <GraduationCap size={18} strokeWidth={1.75} />
          </span>
        )}

        {rail ? (
          <>
            <span className="text-[11px] font-bold leading-none tracking-tight text-[var(--ts-text)]">
              {selectedExam}
            </span>
            {savingExam ? (
              <Loader2
                size={11}
                strokeWidth={1.75}
                className="animate-spin text-[var(--ts-muted)]"
              />
            ) : (
              <ChevronDown
                size={12}
                strokeWidth={1.75}
                className={`text-[var(--ts-muted)] transition-transform ${open ? "rotate-180" : ""}`}
              />
            )}
          </>
        ) : (
          <>
            <span
              className={
                compact ? "text-[var(--ts-text)]" : "min-w-0 flex-1"
              }
            >
              {!compact && (
                <span className="block text-[11px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ts-muted)]">
                  Aktif sınav
                </span>
              )}
              <span
                className={
                  compact
                    ? "leading-none"
                    : "mt-1 block text-sm font-bold leading-none tracking-[-0.01em] text-[var(--ts-text)]"
                }
              >
                {selectedExam}
              </span>
            </span>

            <span
              className={
                compact
                  ? "flex h-6 w-6 items-center justify-center text-[var(--ts-muted)]"
                  : "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--ts-muted)] transition group-hover:text-[var(--ts-text)]"
              }
            >
              {savingExam ? (
                <Loader2 size={14} strokeWidth={1.75} className="animate-spin" />
              ) : (
                <ChevronDown
                  size={15}
                  strokeWidth={1.75}
                  className={`transition-transform ${open ? "rotate-180" : ""}`}
                />
              )}
            </span>
          </>
        )}
      </button>

      {open && !savingExam && (
        <div
          id={
            rail
              ? "teosfer-rail-exam-menu"
              : compact
                ? "teosfer-mobile-exam-menu"
                : "teosfer-exam-menu"
          }
          className={[
            "absolute z-[70] overflow-hidden rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-1.5 shadow-[var(--ts-shadow)]",
            rail
              ? "left-1.5 top-[calc(100%+6px)] w-40"
              : compact
                ? "right-0 top-[calc(100%+8px)] w-36"
                : "left-3 right-3 top-[calc(100%-2px)]",
          ].join(" ")}
        >
          {VALID_EXAM_TYPES.map((exam) => {
            const active = exam === selectedExam;
            return (
              <button
                key={exam}
                type="button"
                onClick={() => void handleChange(exam)}
                aria-pressed={active}
                className={[
                  "flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                  active
                    ? "bg-black/[0.06] font-bold text-[var(--ts-text)] dark:bg-white/[0.08]"
                    : "font-medium text-[var(--ts-text-secondary)] hover:bg-black/[0.04] hover:text-[var(--ts-text)] dark:hover:bg-white/[0.05]",
                ].join(" ")}
              >
                <span>{exam}</span>
                {active && (
                  <Check
                    size={15}
                    strokeWidth={1.75}
                    className="text-[var(--ts-text)]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {error && !compact && !rail && (
        <p
          role="alert"
          className="mt-2 px-1 text-xs font-semibold text-[var(--ts-danger)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
