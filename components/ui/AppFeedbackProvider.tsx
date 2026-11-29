"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import ConfirmModal, { type ConfirmOptions } from "@/components/ui/ConfirmModal";
import {
  ToastViewport,
  type ToastInput,
  type ToastItem,
  type ToastVariant,
} from "@/components/ui/Toast";

export type { ConfirmOptions, ToastInput, ToastItem, ToastVariant };

interface ActiveConfirm extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

interface AppFeedbackContextValue {
  toast: (input: ToastInput | string, variant?: ToastVariant) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const AppFeedbackContext = createContext<AppFeedbackContextValue | null>(null);

export function useAppFeedback(): AppFeedbackContextValue {
  const context = useContext(AppFeedbackContext);
  if (!context) {
    throw new Error(
      "useAppFeedback yalnızca AppFeedbackProvider içinde kullanılabilir."
    );
  }
  return context;
}

export function AppFeedbackProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [activeConfirm, setActiveConfirm] = useState<ActiveConfirm | null>(
    null
  );
  const nextToastIdRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const timerId = timersRef.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput | string, variantArg?: ToastVariant) => {
      const normalized: ToastInput =
        typeof input === "string"
          ? { message: input, variant: variantArg ?? "info" }
          : input;

      const id = nextToastIdRef.current++;
      const variant = normalized.variant ?? variantArg ?? "info";
      const durationMs = normalized.durationMs ?? 4500;

      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          title: normalized.title,
          message: normalized.message,
          variant,
          durationMs,
        },
      ]);

      if (typeof window !== "undefined" && durationMs > 0) {
        const timerId = window.setTimeout(() => {
          timersRef.current.delete(id);
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, durationMs);
        timersRef.current.set(id, timerId);
      }
    },
    []
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const settleConfirm = useCallback((result: boolean) => {
    setActiveConfirm((current) => {
      if (current) {
        current.resolve(result);
      }
      return null;
    });
  }, []);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setActiveConfirm((previous) => {
        if (previous) {
          previous.resolve(false);
        }
        return {
          ...options,
          resolve,
        };
      });
    });
  }, []);

  const value = useMemo(
    () => ({
      toast,
      confirm,
    }),
    [toast, confirm]
  );

  return (
    <AppFeedbackContext.Provider value={value}>
      {children}

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />

      <ConfirmModal
        open={Boolean(activeConfirm)}
        title={activeConfirm?.title ?? ""}
        description={activeConfirm?.description ?? ""}
        confirmLabel={activeConfirm?.confirmLabel}
        cancelLabel={activeConfirm?.cancelLabel}
        tone={activeConfirm?.tone}
        onConfirm={() => settleConfirm(true)}
        onCancel={() => settleConfirm(false)}
      />
    </AppFeedbackContext.Provider>
  );
}
