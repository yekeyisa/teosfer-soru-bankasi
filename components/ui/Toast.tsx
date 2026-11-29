"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";

export type ToastVariant = "info" | "success" | "warning" | "error";

export interface ToastInput {
  title?: string;
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
}

export interface ToastItem extends ToastInput {
  id: number;
  variant: ToastVariant;
}

interface ToastProps {
  item: ToastItem;
  onDismiss: (id: number) => void;
}

export default function Toast({ item, onDismiss }: ToastProps) {
  const Icon =
    item.variant === "success"
      ? CheckCircle2
      : item.variant === "error"
        ? XCircle
        : item.variant === "warning"
          ? AlertTriangle
          : Info;

  const iconStyles =
    item.variant === "success"
      ? "text-[var(--ts-success)]"
      : item.variant === "error"
        ? "text-[var(--ts-danger)]"
        : item.variant === "warning"
          ? "text-[var(--ts-warning)]"
          : "text-[var(--foreground)]";

  return (
    <div
      role={item.variant === "error" ? "alert" : "status"}
      className="pointer-events-auto flex w-full items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-[var(--foreground)] shadow-[var(--ts-shadow)] backdrop-blur-xl"
    >
      <Icon
        size={18}
        strokeWidth={1.5}
        className={`mt-0.5 shrink-0 ${iconStyles}`}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        {item.title ? (
          <p className="text-xs font-bold leading-tight text-[var(--foreground)]">
            {item.title}
          </p>
        ) : null}
        <p className="text-xs font-medium leading-5 text-[var(--ts-text-secondary)]">
          {item.message}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Bildirimi kapat"
        className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--ts-muted)] transition hover:bg-black/[0.04] hover:text-[var(--foreground)] dark:hover:bg-white/[0.06]"
      >
        <X size={15} strokeWidth={1.5} />
      </button>
    </div>
  );
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-[110] flex flex-col items-center gap-2.5 sm:inset-x-auto sm:right-6 sm:w-full sm:max-w-sm lg:bottom-6"
    >
      {toasts.map((item) => (
        <Toast key={item.id} item={item} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
