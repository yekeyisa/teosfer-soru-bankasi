"use client";

import React, { useEffect, useId, useRef } from "react";
import { AlertTriangle, Info } from "lucide-react";

import { registerAndroidBackHandler } from "@/components/mobile/AndroidBackButtonController";
import { useDialogFocus } from "@/components/ui/useDialogFocus";

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
}

interface ConfirmModalProps extends ConfirmOptions {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Onayla",
  cancelLabel = "Vazgeç",
  tone = "primary",
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const descId = useId();

  useDialogFocus({
    open,
    onClose: onCancel,
    containerRef: dialogRef,
  });

  useEffect(() => {
    if (!open) return;

    const unregister = registerAndroidBackHandler({
      priority: 260,
      handler: () => {
        onCancel();
        return true;
      },
    });

    return unregister;
  }, [open, onCancel]);

  if (!open) return null;

  const isDanger = tone === "danger";

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 p-4 backdrop-blur-[2px] sm:items-center sm:p-6"
      role="presentation"
    >
      <button
        type="button"
        aria-label="Onay penceresini kapat"
        onClick={onCancel}
        className="absolute inset-0"
      />

      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[var(--foreground)] shadow-2xl outline-none sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={[
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
              isDanger
                ? "border-rose-500/20 bg-rose-500/10 text-[var(--ts-danger)]"
                : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--foreground)]",
            ].join(" ")}
          >
            {isDanger ? (
              <AlertTriangle size={19} strokeWidth={1.5} />
            ) : (
              <Info size={19} strokeWidth={1.5} />
            )}
          </span>

          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-base font-extrabold tracking-tight text-[var(--foreground)]"
            >
              {title}
            </h2>
            <p
              id={descId}
              className="mt-1.5 text-sm leading-6 text-[var(--ts-text-secondary)]"
            >
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-sm font-semibold text-[var(--foreground)] transition hover:bg-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] dark:hover:bg-white/[0.06]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={[
              "inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-bold text-white transition focus-visible:outline-none focus-visible:ring-2",
              isDanger
                ? "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500"
                : "bg-[var(--ts-brand)] hover:bg-[var(--ts-brand-pressed)] focus-visible:ring-[var(--ts-brand)]",
            ].join(" ")}
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
