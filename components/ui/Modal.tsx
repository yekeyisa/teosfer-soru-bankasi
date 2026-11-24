"use client";

import React, { useId, useRef } from "react";
import { X } from "lucide-react";

import { useDialogFocus } from "@/components/ui/useDialogFocus";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
};

export default function Modal({ open, onClose, title, children }: ModalProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const titleId = useId();

  useDialogFocus({
    open,
    onClose,
    containerRef: dialogRef,
  });

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="İletişim penceresini kapat"
        className="absolute inset-0"
        onClick={onClose}
      />
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative z-10 w-full max-w-lg rounded-t-3xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 shadow-[var(--ts-shadow)] outline-none sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id={titleId}
            className="text-lg font-extrabold text-[var(--ts-text)]"
          >
            {title}
          </h2>
          <button type="button" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-xl hover:bg-[var(--ts-surface-soft)]" aria-label="Kapat">
            <X size={20} />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </section>
    </div>
  );
}
