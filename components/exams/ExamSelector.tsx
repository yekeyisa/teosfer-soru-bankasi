"use client";

import { useEffect, useRef, useState } from "react";
import {
  CaretDown,
  Check,
  CircleNotch,
  GraduationCap,
} from "@phosphor-icons/react";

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
            ? "border-[var(--ts-border-strong)] bg-slate-900/[0.04] dark:bg-white/[0.06]"
            : "border-[var(--ts-border)] hover:border-[var(--ts-border-strong)] hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04]",
          savingExam ? "cursor-wait opacity-75" : "cursor-pointer",
        ].join(" ")}
      >
        {!compact && !rail && (
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900/[0.05] text-slate-700 dark:bg-white/[0.07] dark:text-slate-200"
          >
            <GraduationCap size={20} weight="duotone" />
          </span>
        )}

        {rail ? (
          <>
            <span className="text-[11px] font-bold leading-none tracking-tight text-slate-900 dark:text-white">
              {selectedExam}
            </span>
            {savingExam ? (
              <CircleNotch
                size={12}
                weight="regular"
                className="animate-spin text-slate-500 dark:text-slate-400"
              />
            ) : (
              <CaretDown
                size={12}
                weight="regular"
                className={`text-slate-500 transition-transform dark:text-slate-400 ${open ? "rotate-180" : ""}`}
              />
            )}
          </>
        ) : (
          <>
            <span
              className={
                compact ? "text-slate-900 dark:text-white" : "min-w-0 flex-1"
              }
            >
              {!compact && (
                <span className="block text-[11px] font-semibold uppercase leading-none tracking-[0.08em] text-slate-500 dark:text-slate-400">
                  Aktif sınav
                </span>
              )}
              <span
                className={
                  compact
                    ? "leading-none"
                    : "mt-1 block text-sm font-bold leading-none tracking-[-0.01em] text-slate-950 dark:text-white"
                }
              >
                {selectedExam}
              </span>
            </span>

            <span
              className={
                compact
                  ? "flex h-6 w-6 items-center justify-center text-slate-500 dark:text-slate-400"
                  : "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-white"
              }
            >
              {savingExam ? (
                <CircleNotch size={15} weight="regular" className="animate-spin" />
              ) : (
                <CaretDown
                  size={15}
                  weight="regular"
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
                    ? "bg-slate-900/[0.06] font-bold text-slate-950 dark:bg-white/[0.08] dark:text-white"
                    : "font-medium text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white",
                ].join(" ")}
              >
                <span>{exam}</span>
                {active && (
                  <Check
                    size={16}
                    weight="bold"
                    className="text-slate-950 dark:text-white"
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
