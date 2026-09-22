"use client";

import React from "react";
import { X } from "lucide-react";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
};

export default function Modal({ open, onClose, title, children }: ModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-6">
      <button aria-label="Kapat" className="absolute inset-0" onClick={onClose} />
      <section className="relative z-10 w-full max-w-lg rounded-t-[24px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 shadow-[var(--ts-shadow)] sm:rounded-2xl">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-extrabold text-[var(--ts-text)]">{title}</h2>
          <button type="button" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-xl hover:bg-[var(--ts-surface-soft)]" aria-label="Kapat">
            <X size={20} />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </section>
    </div>
  );
}
