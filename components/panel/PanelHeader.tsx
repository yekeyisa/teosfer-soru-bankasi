"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  ChevronDown,
  Coins,
  Moon,
  Sun,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";

type ProfileView = {
  full_name?: string | null;
  credits?: number | null;
};

function getPageMeta(pathname: string | null) {
  if (!pathname || pathname === "/panel") {
    return {
      eyebrow: "Çalışma merkezi",
      title: "Bugün",
    };
  }

  if (pathname === "/panel/kesfet") {
    return {
      eyebrow: "Çalışma merkezi",
      title: "Keşfet",
    };
  }

  if (pathname.startsWith("/panel/icerikler")) {
    return {
      eyebrow: "Keşfet",
      title: "Tüm İçerikler",
    };
  }

  if (pathname.startsWith("/panel/brans-testleri")) {
    return {
      eyebrow: "Keşfet",
      title: "Branş Testleri",
    };
  }

  if (
    pathname === "/panel/denemeler/genel" ||
    pathname.startsWith("/panel/denemeler/genel/")
  ) {
    return {
      eyebrow: "Keşfet",
      title: "Genel Denemeler",
    };
  }

  if (
    pathname === "/panel/denemeler/brans" ||
    pathname.startsWith("/panel/denemeler/brans/")
  ) {
    return {
      eyebrow: "Keşfet",
      title: "Branş Denemeleri",
    };
  }

  if (pathname.startsWith("/panel/denemeler")) {
    return {
      eyebrow: "Keşfet",
      title: "Denemeler",
    };
  }

  if (pathname.startsWith("/panel/calisma/bugun")) {
    return {
      eyebrow: "Bugün",
      title: "Bugünün Programı",
    };
  }

  if (pathname.startsWith("/panel/gunluk-10")) {
    return {
      eyebrow: "Bugün",
      title: "Günlük 10",
    };
  }

  if (pathname.startsWith("/panel/calisma/hata-defteri")) {
    return {
      eyebrow: "Keşfet",
      title: "Hata Defteri",
    };
  }

  if (pathname.startsWith("/panel/calisma/aylik-program")) {
    return {
      eyebrow: "Keşfet",
      title: "Aylık Program",
    };
  }

  if (pathname.startsWith("/panel/calisma/notlar")) {
    return {
      eyebrow: "Keşfet",
      title: "Notlarım",
    };
  }

  if (pathname.startsWith("/panel/gelisim")) {
    return {
      eyebrow: "Keşfet",
      title: "Gelişim",
    };
  }

  if (pathname.startsWith("/panel/profil")) {
    return {
      eyebrow: "Hesabım",
      title: "Profil",
    };
  }

  if (pathname.startsWith("/panel/ayarlar")) {
    return {
      eyebrow: "Hesabım",
      title: "Ayarlar",
    };
  }

  if (pathname.startsWith("/panel/premium")) {
    return {
      eyebrow: "Hesabım",
      title: "Premium",
    };
  }

  if (pathname.startsWith("/panel/market")) {
    return {
      eyebrow: "Hesabım",
      title: "Kredi",
    };
  }

  /*
   * Düello statik ekranları standart panel shell'i içinde
   * PanelHeader kullanır. Spesifik route her zaman önce gelir.
   *
   * Aktif /duello/[uuid] maç ekranı DuelloLayout tarafından
   * focus mode'a alındığı için bu header orada render edilmez.
   */
  if (
    pathname === "/duello/oduller" ||
    pathname.startsWith("/duello/oduller/")
  ) {
    return {
      eyebrow: "Düello",
      title: "Ödüller",
    };
  }

  if (
    pathname === "/duello/siralama" ||
    pathname.startsWith("/duello/siralama/")
  ) {
    return {
      eyebrow: "Düello",
      title: "Sıralama",
    };
  }

  if (pathname === "/duello") {
    return {
      eyebrow: "Rekabet",
      title: "Düello",
    };
  }

  /*
   * Gelecekte shell kullanan başka statik Düello alt ekranları
   * eklenirse anlamsız "Öğrenci Paneli" fallback'ine düşmesin.
   */
  if (pathname.startsWith("/duello/")) {
    return {
      eyebrow: "Düello",
      title: "Düello",
    };
  }

  return {
    eyebrow: "TEOSFER",
    title: "Öğrenci Paneli",
  };
}

interface PanelHeaderProps {
  onMenuClick?: () => void;
}

export default function PanelHeader({
  onMenuClick: _onMenuClick,
}: PanelHeaderProps) {
  const pathname = usePathname();
  const { user, profile } = useAuth();
  const [isDarkMode, setIsDarkMode] = useState(false);

  const profileView = profile as ProfileView | null;

  const pageMeta = useMemo(() => getPageMeta(pathname), [pathname]);

  useEffect(() => {
    const savedTheme = localStorage.getItem("theme");
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)"
    ).matches;

    const isDark =
      savedTheme === "dark" || (!savedTheme && prefersDark);

    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";

    const initialThemeSync = window.requestAnimationFrame(() => {
      setIsDarkMode(isDark);
    });

    const handleThemeChange = (event: Event) => {
      const detail = (
        event as CustomEvent<"light" | "dark">
      ).detail;

      setIsDarkMode(
        detail
          ? detail === "dark"
          : document.documentElement.classList.contains("dark")
      );
    };

    window.addEventListener(
      "teosfer:theme-change",
      handleThemeChange
    );

    return () => {
      window.cancelAnimationFrame(initialThemeSync);

      window.removeEventListener(
        "teosfer:theme-change",
        handleThemeChange
      );
    };
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDarkMode;

    setIsDarkMode(nextDark);

    document.documentElement.classList.toggle(
      "dark",
      nextDark
    );

    localStorage.setItem(
      "theme",
      nextDark ? "dark" : "light"
    );

    document.documentElement.dataset.theme = nextDark
      ? "dark"
      : "light";

    document.documentElement.style.colorScheme = nextDark
      ? "dark"
      : "light";

    window.dispatchEvent(
      new CustomEvent("teosfer:theme-change", {
        detail: nextDark ? "dark" : "light",
      })
    );
  };

  const displayName =
    profileView?.full_name?.trim() ||
    user?.user_metadata?.full_name?.trim() ||
    "Öğrenci";

  const initialLetter = displayName
    ? displayName.charAt(0).toLocaleUpperCase("tr-TR")
    : "Ö";

  const credits = Math.max(
    0,
    Number(profileView?.credits ?? 0)
  );

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/[0.94] shadow-[0_8px_24px_-22px_rgba(15,23,42,0.34)] backdrop-blur-xl transition-colors dark:border-white/[0.07] dark:bg-[#090e17]/[0.94]">
      <div className="flex h-[78px] items-center justify-between gap-5 px-6 xl:px-8">
        <div className="min-w-0">
          <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-600">
            {pageMeta.eyebrow}
          </p>

          <div className="mt-0.5 flex min-w-0 items-center gap-3">
            <h1 className="truncate text-[21px] font-extrabold tracking-[-0.04em] text-slate-950 dark:text-white">
              {pageMeta.title}
            </h1>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/panel/market"
            className="hidden min-h-11 items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 text-xs font-bold text-slate-600 transition hover:border-[var(--ts-brand)]/45 hover:bg-[var(--ts-brand-soft)] hover:text-[var(--ts-brand-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)] dark:border-slate-800 dark:bg-white/[0.025] dark:text-slate-300 dark:hover:border-[var(--ts-brand)]/20 dark:hover:bg-[var(--ts-brand-soft)] dark:hover:text-[var(--ts-brand-strong)] xl:flex"
          >
            <Coins
              size={15}
              className="text-[var(--ts-brand)]"
            />
            <span>
              {credits.toLocaleString("tr-TR")} kredi
            </span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              isDarkMode
                ? "Aydınlık moda geç"
                : "Karanlık moda geç"
            }
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)] dark:border-slate-800 dark:bg-white/[0.025] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            {isDarkMode ? (
              <Sun
                size={18}
                className="text-[var(--ts-brand-strong)]"
              />
            ) : (
              <Moon size={18} />
            )}
          </button>

          <Link
            href="/panel/ayarlar"
            aria-label="Bildirim ve hesap ayarları"
            className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)] dark:border-slate-800 dark:bg-white/[0.025] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <Bell size={18} />
          </Link>

          <Link
            href="/panel/profil"
            aria-label={`${displayName} profili`}
            className="group flex min-h-11 items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 pr-2.5 transition hover:border-[var(--ts-brand)]/45 hover:bg-[var(--ts-brand-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)] dark:border-slate-800 dark:bg-white/[0.025] dark:hover:border-[var(--ts-brand)]/20 dark:hover:bg-[var(--ts-brand-soft)]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(145deg,var(--ts-teal),var(--ts-brand-strong))] text-xs font-black text-white shadow-[0_8px_18px_-10px_rgba(18,62,130,0.58)]">
              {initialLetter}
            </span>

            <span className="hidden min-w-0 max-w-[140px] lg:block">
              <span className="block truncate text-[11px] font-bold text-slate-800 dark:text-slate-200">
                {displayName}
              </span>

              <span className="block truncate text-[9px] font-medium text-slate-400 dark:text-slate-500">
                Profil
              </span>
            </span>

            <ChevronDown
              size={14}
              className="hidden text-slate-400 transition-transform group-hover:translate-y-0.5 xl:block"
            />
          </Link>
        </div>
      </div>
    </header>
  );
}