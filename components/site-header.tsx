"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sun,
  Moon,
  Menu,
  X,
  Coins,
  User,
  Settings,
  LogOut,
  ChevronDown,
  ShieldCheck,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { useCredits } from "@/components/credit-context";
import TeosferLogo from "@/components/brand/TeosferLogo";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();

  const { user, profile, signOut } = useAuth();
  const { credits } = useCredits();

  const [isDarkMode, setIsDarkMode] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const profileMenuRef = useRef<HTMLDivElement>(null);

  // Sayfa değiştiğinde açık olan tüm menüleri kapat
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setMobileMenuOpen(false);
      setProfileMenuOpen(false);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [pathname]);

  // Tema tercihini localStorage ve document class üzerinden oku
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme");
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)"
    ).matches;

    const initialIsDark =
      savedTheme !== "light" &&
      (Boolean(savedTheme) || prefersDark);

    if (initialIsDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }

    const initializeStateTimer = window.setTimeout(() => {
      setMounted(true);
      setIsDarkMode(initialIsDark);
    }, 0);

    const handleThemeChange = (event: Event) => {
      const detail = (
        event as CustomEvent<"light" | "dark">
      ).detail;

      setIsDarkMode(
        detail
          ? detail === "dark"
          : document.documentElement.classList.contains(
              "dark"
            )
      );
    };

    window.addEventListener(
      "teosfer:theme-change",
      handleThemeChange
    );

    return () => {
      window.clearTimeout(initializeStateTimer);
      window.removeEventListener(
        "teosfer:theme-change",
        handleThemeChange
      );
    };
  }, []);

  // Profil menüsü dışına tıklandığında menüyü kapat
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(
          event.target as Node
        )
      ) {
        setProfileMenuOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      handleClickOutside
    );

    return () =>
      document.removeEventListener(
        "mousedown",
        handleClickOutside
      );
  }, []);

  const toggleTheme = () => {
    const isCurrentlyDark =
      document.documentElement.classList.contains("dark");

    if (isCurrentlyDark) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
      setIsDarkMode(false);
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
      setIsDarkMode(true);
    }

    document.documentElement.dataset.theme =
      isCurrentlyDark ? "light" : "dark";

    document.documentElement.style.colorScheme =
      isCurrentlyDark ? "light" : "dark";

    window.dispatchEvent(
      new CustomEvent("teosfer:theme-change", {
        detail: isCurrentlyDark ? "light" : "dark",
      })
    );
  };

  const handleSignOut = async () => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);

    if (signOut) {
      await signOut();
    }

    router.push("/sign-in");
  };

  const navLinks = [
    {
      href: "/",
      label: "Ana Sayfa",
    },
    {
      href: "/brans-testleri",
      label: "Branş Testleri",
    },
    {
      href: "/deneme",
      label: "Denemeler",
    },
    {
      href: "/duello",
      label: "Canlı Düello",
      isBadge: true,
    },
    {
      href: "/market",
      label: "Market",
    },
  ];

  const checkIsActive = (href: string) => {
    if (href === "/") {
      return pathname === "/";
    }

    return pathname.startsWith(href);
  };

  const isAdmin = (profile as (typeof profile & { name?: string }) )?.role === "admin";

  const displayName =
    (profile as (typeof profile & { name?: string }) )?.name ||
    (profile as (typeof profile & { name?: string }) )?.full_name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "Öğrenci";

  const userInitial = displayName
    .charAt(0)
    .toLocaleUpperCase("tr-TR");

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/90 backdrop-blur-md transition-colors duration-300 dark:border-white/10 dark:bg-[#080b11]/90">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Sol Logo */}
        <Link
          href="/"
          aria-label="TEOSFER Ana Sayfa"
          className="rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/40"
        >
          <TeosferLogo
            variant="wordmark"
            wordmarkSize={18}
          />
        </Link>

        {/* Masaüstü Menü */}
        <nav className="hidden items-center gap-2 text-sm font-semibold md:flex">
          {navLinks.map((link) => {
            const isActive = checkIsActive(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                className={[
                  "relative inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors",
                  isActive
                    ? "border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]"
                    : "border-transparent text-slate-700 hover:bg-slate-100 hover:text-[var(--ts-brand)] dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-[var(--ts-brand-strong)]",
                ].join(" ")}
              >
                <span>{link.label}</span>

                {link.isBadge && (
                  <span className="inline-flex items-center rounded-md border border-[var(--ts-border)] bg-[var(--ts-surface)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-tight text-[var(--ts-brand)]">
                    Yeni
                  </span>
                )}

                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 left-1/2 h-1 w-2 -translate-x-1/2 rounded-full bg-[var(--ts-brand)]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Sağ Alan */}
        <div className="flex items-center gap-3 sm:gap-4">
          {/* Tema Değiştirici */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Açık / Koyu Tema Değiştir"
            title="Açık / Koyu Mod"
            className="cursor-pointer rounded-xl border border-slate-200 bg-slate-100 p-2.5 text-slate-700 shadow-sm transition hover:bg-slate-200 active:scale-95 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            {mounted ? (
              !isDarkMode ? (
                <Moon
                  size={18}
                  className="text-slate-800"
                />
              ) : (
                <Sun
                  size={18}
                  className="text-[var(--ts-brand-strong)]"
                />
              )
            ) : (
              <span className="inline-block h-[18px] w-[18px]" />
            )}
          </button>

          <div className="flex items-center gap-2.5">
            {/* Kredi */}
            <Link
              href="/market"
              className="flex items-center gap-1.5 rounded-full border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] px-3.5 py-1.5 text-xs font-bold text-[var(--ts-brand)] transition hover:border-[var(--ts-brand)]/30"
            >
              <Coins
                size={14}
                className="text-[var(--ts-brand)]"
              />

              <span>
                {user ? (credits ?? 0) : 0}
              </span>

              <span className="hidden sm:inline">
                Kredi
              </span>
            </Link>

            {/* Profil veya Giriş */}
            {user ? (
              <div
                className="relative"
                ref={profileMenuRef}
              >
                <button
                  type="button"
                  aria-haspopup="true"
                  aria-expanded={profileMenuOpen}
                  onClick={() =>
                    setProfileMenuOpen(
                      (previous) => !previous
                    )
                  }
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
                  title="Hesabım"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/15 text-[11px] font-black">
                    {userInitial}
                  </span>

                  <span className="max-w-[80px] truncate">
                    {displayName}
                  </span>

                  <ChevronDown
                    size={13}
                    className={[
                      "transition-transform duration-200",
                      profileMenuOpen
                        ? "rotate-180"
                        : "",
                    ].join(" ")}
                  />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
                  >
                    <Link
                      href="/panel"
                      role="menuitem"
                      onClick={() =>
                        setProfileMenuOpen(false)
                      }
                      className="flex items-center gap-2.5 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <User
                        size={15}
                        className="text-[var(--ts-brand)]"
                      />

                      Çalışma Masam
                    </Link>

                    {isAdmin && (
                      <Link
                        href="/admin"
                        role="menuitem"
                        onClick={() =>
                          setProfileMenuOpen(false)
                        }
                        className="flex items-center gap-2.5 border-t border-slate-100 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ShieldCheck
                          size={15}
                          className="text-[var(--ts-brand)]"
                        />

                        Admin Paneli
                      </Link>
                    )}

                    <Link
                      href="/ayarlar"
                      role="menuitem"
                      onClick={() =>
                        setProfileMenuOpen(false)
                      }
                      className="flex items-center gap-2.5 border-t border-slate-100 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Settings
                        size={15}
                        className="text-slate-400"
                      />

                      Ayarlar
                    </Link>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="flex w-full cursor-pointer items-center gap-2.5 border-t border-slate-100 px-4 py-3 text-xs font-bold text-rose-600 transition hover:bg-slate-50 dark:border-slate-800 dark:text-rose-400 dark:hover:bg-slate-800"
                    >
                      <LogOut size={15} />
                      Çıkış Yap
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/sign-in"
                className="flex h-9 cursor-pointer items-center gap-2 rounded-full bg-[var(--ts-brand)] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-95"
                title="Giriş Yap"
              >
                <User size={15} />
                <span>Giriş Yap</span>
              </Link>
            )}
          </div>

          {/* Mobil Menü Butonu */}
          <button
            type="button"
            aria-label="Menüyü Aç/Kapat"
            onClick={() =>
              setMobileMenuOpen(
                (previous) => !previous
              )
            }
            className="cursor-pointer rounded-xl border border-slate-200 bg-slate-100 p-2.5 text-slate-800 transition hover:bg-slate-200 md:hidden dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            {mobileMenuOpen ? (
              <X size={20} />
            ) : (
              <Menu size={20} />
            )}
          </button>
        </div>
      </div>

      {/* Mobil Menü */}
      {mobileMenuOpen && (
        <div className="space-y-2 border-t border-slate-200 bg-white px-4 py-4 shadow-lg md:hidden dark:border-white/10 dark:bg-[#080b11]">
          {navLinks.map((link) => {
            const isActive = checkIsActive(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                className={[
                  "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors",
                  isActive
                    ? "border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] font-bold text-[var(--ts-brand)]"
                    : "border-transparent text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.05]",
                ].join(" ")}
              >
                <span>{link.label}</span>

                {link.isBadge && (
                  <span className="inline-flex items-center rounded-md border border-[var(--ts-border)] bg-[var(--ts-surface)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-tight text-[var(--ts-brand)]">
                    Yeni
                  </span>
                )}
              </Link>
            );
          })}

          {user && (
            <>
              <Link
                href="/panel"
                className="mt-2 flex items-center gap-2.5 border-t border-slate-100 px-3.5 pt-3 pb-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-white/[0.05]"
              >
                <User
                  size={16}
                  className="text-[var(--ts-brand)]"
                />

                Çalışma Masam
              </Link>

              {isAdmin && (
                <Link
                  href="/admin"
                  className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.05]"
                >
                  <ShieldCheck
                    size={16}
                    className="text-[var(--ts-brand)]"
                  />

                  Admin Paneli
                </Link>
              )}

              <Link
                href="/ayarlar"
                className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.05]"
              >
                <Settings
                  size={16}
                  className="text-slate-400"
                />

                Ayarlar
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-rose-600 transition hover:bg-slate-100 dark:text-rose-400 dark:hover:bg-white/[0.05]"
              >
                <LogOut size={16} />
                Çıkış Yap
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
}