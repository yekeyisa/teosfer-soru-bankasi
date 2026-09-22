"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Props = {
  className?: string;
};

function broadcastTheme(theme: "light" | "dark") {
  window.dispatchEvent(new CustomEvent("teosfer:theme-change", { detail: theme }));
}

export default function ThemeToggle({ className = "" }: Props) {
  const [isDark, setIsDark] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = (event?: Event) => {
      const detail = (event as CustomEvent<"light" | "dark"> | undefined)?.detail;
      setIsDark(detail ? detail === "dark" : document.documentElement.classList.contains("dark"));
      setReady(true);
    };

    sync();
    window.addEventListener("teosfer:theme-change", sync);
    return () => window.removeEventListener("teosfer:theme-change", sync);
  }, []);

  const toggle = () => {
    const next = !isDark ? "dark" : "light";
    document.documentElement.classList.toggle("dark", next === "dark");
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    localStorage.setItem("theme", next);
    setIsDark(next === "dark");
    setReady(true);
    broadcastTheme(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!ready}
      aria-label={isDark ? "Aydınlık moda geç" : "Karanlık moda geç"}
      title={isDark ? "Aydınlık mod" : "Karanlık mod"}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)] transition hover:border-[var(--ts-brand)] hover:bg-[var(--ts-brand-soft)] hover:text-[var(--ts-brand)] disabled:cursor-wait disabled:opacity-60 ${className}`}
    >
      {isDark ? <Sun size={18} className="text-amber-500" /> : <Moon size={18} />}
    </button>
  );
}
