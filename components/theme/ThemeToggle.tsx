"use client";

import React, { useSyncExternalStore } from "react";
import { Moon, Sun } from "@phosphor-icons/react";

type Props = {
  className?: string;
  variant?: "default" | "sidebar";
  onMouseEnter?: React.MouseEventHandler<HTMLButtonElement>;
  onFocus?: React.FocusEventHandler<HTMLButtonElement>;
  onBlur?: React.FocusEventHandler<HTMLButtonElement>;
};

function broadcastTheme(theme: "light" | "dark") {
  window.dispatchEvent(
    new CustomEvent("teosfer:theme-change", { detail: theme })
  );
}

function readIsDark(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }

  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  });

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === "theme") {
      onStoreChange();
    }
  };

  window.addEventListener("teosfer:theme-change", onStoreChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    observer.disconnect();
    window.removeEventListener("teosfer:theme-change", onStoreChange);
    window.removeEventListener("storage", handleStorage);
  };
}

export default function ThemeToggle({
  className = "",
  variant = "default",
  onMouseEnter,
  onFocus,
  onBlur,
}: Props) {
  const isDark = useSyncExternalStore(subscribeTheme, readIsDark, () => false);
  const label = isDark ? "Aydınlık moda geç" : "Karanlık moda geç";

  const toggle = () => {
    const next = !isDark ? "dark" : "light";
    document.documentElement.classList.toggle("dark", next === "dark");
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    try {
      window.localStorage.setItem("theme", next);
    } catch {
      // Depolama erişilemezse oturum içi tema yine güncellenir.
    }
    broadcastTheme(next);
  };

  const baseStyles =
    variant === "sidebar"
      ? "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-900/[0.04] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
      : "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-slate-600 transition-colors hover:border-[var(--ts-border-strong)] hover:bg-slate-900/[0.04] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white";

  return (
    <button
      type="button"
      onClick={toggle}
      onMouseEnter={onMouseEnter}
      onFocus={onFocus}
      onBlur={onBlur}
      aria-label={label}
      title={isDark ? "Aydınlık mod" : "Karanlık mod"}
      className={`${baseStyles} ${className}`.trim()}
    >
      {isDark ? (
        <Sun size={20} weight="regular" aria-hidden="true" />
      ) : (
        <Moon size={20} weight="regular" aria-hidden="true" />
      )}
    </button>
  );
}
