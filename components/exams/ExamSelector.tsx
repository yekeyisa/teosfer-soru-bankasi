"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, GraduationCap, Loader2 } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import { supabase } from "@/lib/supabaseClient";

const EXAMS = [
  { id: "dkab", label: "DKAB" },
  { id: "dhbt", label: "DHBT" },
  { id: "mbsts", label: "MBSTS" },
] as const;

type ExamSelectorProps = { compact?: boolean };

function normalizeExam(value: string | null | undefined) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return EXAMS.some((exam) => exam.id === normalized) ? normalized : "dhbt";
}

export default function ExamSelector({ compact = false }: ExamSelectorProps) {
  const { user, profile, refreshProfile } = useAuth();
  const { selectedExam, setSelectedExam } = useExam();
  const [savedSelection, setSavedSelection] = useState<{ profileExam: string | null | undefined; value: string } | null>(null);
  const currentExam = savedSelection !== null && savedSelection.profileExam === profile?.exam_type
    ? savedSelection.value
    : normalizeExam(profile?.exam_type || selectedExam);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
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

  const handleChange = async (value: string) => {
    const nextExam = normalizeExam(value);
    if (!user?.id || nextExam === currentExam || saving) {
      setOpen(false);
      return;
    }

    setSaving(true);
    setError("");

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ exam_type: nextExam.toUpperCase() })
      .eq("id", user.id);

    if (updateError) {
      setError("Sınav tercihi kaydedilemedi.");
      setSaving(false);
      return;
    }

    window.localStorage.setItem("teosfer_exam_type", nextExam);
    setSelectedExam(nextExam.toUpperCase());
    setSavedSelection({ profileExam: profile?.exam_type, value: nextExam });
    setOpen(false);

    await refreshProfile();

    setSaving(false);
  };

  const activeExam = EXAMS.find((exam) => exam.id === currentExam) ?? EXAMS[0];

  return (
    <div ref={rootRef} className={compact ? "relative" : "relative px-4 py-3.5"}>
      <button
        type="button"
        onClick={() => !saving && setOpen((value) => !value)}
        disabled={saving}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={compact ? "teosfer-mobile-exam-menu" : "teosfer-exam-menu"}
        className={[
          "group flex items-center border bg-[var(--ts-surface)] text-left transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]",
          compact
            ? "min-h-11 w-full justify-center gap-1 rounded-xl px-2.5 text-xs font-extrabold"
            : "min-h-12 w-full gap-3 rounded-xl px-3 py-2.5",
          open
            ? "border-[var(--ts-brand)] ring-2 ring-[var(--ts-brand-soft)]"
            : "border-[var(--ts-border)] hover:border-[var(--ts-border-strong)] hover:bg-[var(--ts-surface-soft)]",
          saving ? "cursor-wait opacity-75" : "cursor-pointer",
        ].join(" ")}
      >
        {!compact && (
          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
            <GraduationCap size={16} strokeWidth={2.25} />
          </span>
        )}

        <span className={compact ? "text-slate-800 dark:text-slate-100" : "min-w-0 flex-1"}>
          {!compact && <span className="block text-xs font-bold uppercase leading-none tracking-[0.08em] text-[var(--ts-muted)]">Aktif sınav</span>}
          <span className={compact ? "leading-none" : "mt-1 block text-sm font-extrabold leading-none tracking-[-0.01em] text-[var(--ts-text)]"}>
            {activeExam.label}
          </span>
        </span>

        <span className={compact ? "flex h-6 w-6 items-center justify-center text-slate-400" : "flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-slate-400 transition group-hover:bg-slate-100 dark:group-hover:bg-white/[0.06]"}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />}
        </span>
      </button>

      {open && !saving && (
        <div
          id={compact ? "teosfer-mobile-exam-menu" : "teosfer-exam-menu"}
          className={[
            "absolute z-[70] overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-1.5 shadow-[var(--ts-shadow)]",
            compact ? "right-0 top-[calc(100%+8px)] w-36" : "left-4 right-4 top-[calc(100%-2px)]",
          ].join(" ")}
        >
          {EXAMS.map((exam) => {
            const active = exam.id === currentExam;
            return (
              <button
                key={exam.id}
                type="button"
                onClick={() => void handleChange(exam.id)}
                aria-pressed={active}
                className={[
                  "flex min-h-11 w-full items-center justify-between rounded-[12px] px-3 text-left text-sm font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]",
                  active
                    ? "bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]"
                    : "text-slate-700 hover:bg-slate-50 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.055] dark:hover:text-white",
                ].join(" ")}
              >
                <span>{exam.label}</span>
                {active && <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--ts-brand)] text-white"><Check size={13} strokeWidth={3} /></span>}
              </button>
            );
          })}
        </div>
      )}

      {error && <p role="alert" className={compact ? "absolute right-0 top-full mt-1 whitespace-nowrap text-[9px] font-semibold text-rose-500" : "mt-2 px-1 text-[10px] font-semibold text-rose-500"}>{error}</p>}
    </div>
  );
}
