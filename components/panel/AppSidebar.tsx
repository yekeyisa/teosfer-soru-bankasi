"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  GearSix,
  MagnifyingGlass,
  SidebarSimple,
} from "@phosphor-icons/react";

import { useAuth } from "@/app/context/AuthContext";
import TeosferLogo, { TeosferMark } from "@/components/brand/TeosferLogo";
import ExamSelector from "@/components/exams/ExamSelector";
import { registerAndroidBackHandler } from "@/components/mobile/AndroidBackButtonController";
import ThemeToggle from "@/components/theme/ThemeToggle";
import {
  APP_NAVIGATION,
  getActiveNavigationId,
} from "@/lib/app-navigation";

interface AppSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
  onOpenSearch: () => void;
}

type FloatingTooltip = {
  label: string;
  top: number;
  left: number;
};

const ACTIVE_CAPSULE_CLASS =
  "bg-slate-900/[0.06] text-slate-950 dark:bg-white/[0.08] dark:text-white";
const INACTIVE_ITEM_CLASS =
  "text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white";

export default function AppSidebar({
  collapsed,
  mobileOpen,
  onToggleCollapsed,
  onCloseMobile,
  onOpenSearch,
}: AppSidebarProps) {
  const pathname = usePathname();
  const { user, profile } = useAuth();

  const activeNavId = getActiveNavigationId(pathname);
  const isSettingsActive =
    pathname === "/panel/ayarlar" || pathname?.startsWith("/panel/ayarlar/");
  const isProfileActive =
    pathname === "/panel/profil" || pathname?.startsWith("/panel/profil/");

  const rawName =
    profile?.full_name?.trim() ||
    (typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "") ||
    user?.email?.split("@")[0] ||
    "Öğrenci";

  const initial =
    rawName.charAt(0).toLocaleUpperCase("tr-TR") || "Ö";

  const avatarUrl =
    typeof profile?.avatar_url === "string" &&
    profile.avatar_url.trim().length > 0
      ? profile.avatar_url.trim()
      : null;

  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const avatarFailed = avatarUrl !== null && failedAvatarUrl === avatarUrl;
  const [tooltip, setTooltip] = useState<FloatingTooltip | null>(null);

  const showTooltip = useCallback(
    (label: string, element: HTMLElement) => {
      if (!collapsed || mobileOpen) return;
      const rect = element.getBoundingClientRect();
      setTooltip({
        label,
        top: rect.top + rect.height / 2,
        left: rect.right + 10,
      });
    },
    [collapsed, mobileOpen]
  );

  const hideTooltip = useCallback(() => {
    setTooltip(null);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    const unregisterBack = registerAndroidBackHandler({
      priority: 220,
      handler: () => {
        onCloseMobile();
        return true;
      },
    });

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      unregisterBack();
    };
  }, [mobileOpen, onCloseMobile]);

  const showCompactDesktop = collapsed && !mobileOpen;

  return (
    <>
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Kenar çubuğunu kapat"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden"
        />
      ) : null}

      <aside
        aria-label="Ana kenar çubuğu"
        onMouseLeave={hideTooltip}
        className={[
          "select-none fixed inset-y-0 left-0 z-50 flex h-dvh flex-col border-r border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text)] transition-[width,transform] duration-200 ease-out",
          "w-[260px] lg:sticky lg:top-0 lg:z-30 lg:translate-x-0",
          mobileOpen
            ? "translate-x-0 shadow-2xl"
            : "-translate-x-full lg:translate-x-0",
          showCompactDesktop ? "lg:w-16" : "lg:w-[260px]",
        ].join(" ")}
      >
        {showCompactDesktop ? (
          /* =========================================================
             DARALTILMIŞ MOD (64px — yalnızca >= 1024px masaüstü)
             ========================================================= */
          <div className="flex h-full flex-col items-center py-3">
            {/* Üst: Kompakt marka ikonu / genişletme aracı */}
            <button
              type="button"
              onClick={() => {
                hideTooltip();
                onToggleCollapsed();
              }}
              onMouseEnter={(e) =>
                showTooltip("Kenar çubuğunu genişlet", e.currentTarget)
              }
              onFocus={(e) =>
                showTooltip("Kenar çubuğunu genişlet", e.currentTarget)
              }
              onBlur={hideTooltip}
              aria-label="Kenar çubuğunu genişlet"
              className={`group flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)] ${INACTIVE_ITEM_CLASS}`}
            >
              <span className="inline-flex h-6 items-center justify-center group-hover:hidden">
                <TeosferMark size={20} decorative />
              </span>
              <span className="hidden group-hover:inline-flex">
                <SidebarSimple
                  size={20}
                  weight="regular"
                  aria-hidden="true"
                />
              </span>
            </button>

            {/* Altında: Aktif sınav rozeti */}
            <div className="mt-2 w-full border-b border-[var(--ts-border)] pb-1">
              <ExamSelector compact rail />
            </div>

            {/* Ortada: Yalnızca Ana Menü öğeleri */}
            <nav
              aria-label="Ana menü"
              className="mt-3 flex flex-1 flex-col items-center gap-1 overflow-y-auto px-2"
            >
              {APP_NAVIGATION.map((item) => {
                const Icon = item.icon;
                const active = activeNavId === item.id;

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    aria-label={item.label}
                    onMouseEnter={(e) => showTooltip(item.label, e.currentTarget)}
                    onFocus={(e) => showTooltip(item.label, e.currentTarget)}
                    onBlur={hideTooltip}
                    className={[
                      "group flex h-10 w-10 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                      active ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                    ].join(" ")}
                  >
                    <Icon
                      size={20}
                      weight={active ? "fill" : "regular"}
                      aria-hidden="true"
                      className={
                        active
                          ? "text-slate-950 dark:text-white"
                          : "text-slate-600 transition-colors group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-white"
                      }
                    />
                  </Link>
                );
              })}
            </nav>

            {/* En altta: Tema geçişi + Ayarlar + Kullanıcı Avatarı */}
            <div className="mt-auto flex w-full flex-col items-center gap-1.5 border-t border-[var(--ts-border)] pt-2.5">
              <ThemeToggle
                variant="sidebar"
                onMouseEnter={(e) =>
                  showTooltip("Tema değiştir", e.currentTarget)
                }
                onFocus={(e) => showTooltip("Tema değiştir", e.currentTarget)}
                onBlur={hideTooltip}
              />

              <Link
                href="/panel/ayarlar"
                aria-current={isSettingsActive ? "page" : undefined}
                aria-label="Ayarlar"
                onMouseEnter={(e) => showTooltip("Ayarlar", e.currentTarget)}
                onFocus={(e) => showTooltip("Ayarlar", e.currentTarget)}
                onBlur={hideTooltip}
                className={[
                  "group flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                  isSettingsActive ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                ].join(" ")}
              >
                <GearSix
                  size={20}
                  weight={isSettingsActive ? "fill" : "regular"}
                  aria-hidden="true"
                  className={
                    isSettingsActive
                      ? "text-slate-950 dark:text-white"
                      : "text-slate-600 transition-colors group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-white"
                  }
                />
              </Link>

              <Link
                href="/panel/profil"
                aria-current={isProfileActive ? "page" : undefined}
                aria-label={rawName}
                onMouseEnter={(e) => showTooltip(rawName, e.currentTarget)}
                onFocus={(e) => showTooltip(rawName, e.currentTarget)}
                onBlur={hideTooltip}
                className={[
                  "flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                  isProfileActive
                    ? "border-slate-900 bg-slate-900/[0.08] text-slate-950 dark:border-white dark:bg-white/[0.12] dark:text-white"
                    : "border-[var(--ts-border)] bg-slate-900/[0.04] text-slate-900 hover:border-[var(--ts-border-strong)] dark:bg-white/[0.06] dark:text-white",
                ].join(" ")}
              >
                {avatarUrl && !avatarFailed ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover"
                    onError={() => setFailedAvatarUrl(avatarUrl)}
                  />
                ) : (
                  initial
                )}
              </Link>
            </div>
          </div>
        ) : (
          /* =========================================================
             GENİŞLETİLMİŞ MOD (260px — masaüstü açık mod + <1024px çekmece)
             ========================================================= */
          <div className="flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            {/* Üst: Kompakt marka logosu (h-6 / text-base) + sağda Arama ve Kenar Çubuğu Aç/Kapat */}
            <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-3">
              <Link
                href="/panel"
                onClick={onCloseMobile}
                aria-label="TEOSFER Ana Sayfa"
                className="inline-flex h-6 items-center gap-2 rounded-lg px-1.5 text-base font-bold leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]"
              >
                <TeosferMark size={20} className="h-6" decorative />
                <TeosferLogo
                  variant="wordmark"
                  wordmarkSize={13}
                  className="h-6 text-base"
                />
              </Link>

              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onOpenSearch();
                  }}
                  aria-label="Hızlı arama"
                  title="Ara (Ctrl+K)"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)] ${INACTIVE_ITEM_CLASS}`}
                >
                  <MagnifyingGlass
                    size={20}
                    weight="regular"
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Kenar çubuğunu kapat"
                  title="Kenar çubuğunu kapat"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)] lg:hidden ${INACTIVE_ITEM_CLASS}`}
                >
                  <SidebarSimple
                    size={20}
                    weight="regular"
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={onToggleCollapsed}
                  aria-label="Kenar çubuğunu daralt"
                  title="Kenar çubuğunu daralt"
                  className={`hidden h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)] lg:inline-flex ${INACTIVE_ITEM_CLASS}`}
                >
                  <SidebarSimple
                    size={20}
                    weight="regular"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Altında: Tam genişlikte aktif sınav seçici */}
            <div className="shrink-0 border-b border-[var(--ts-border)]">
              <ExamSelector />
            </div>

            {/* Kaydırılabilir orta menü: Yalnızca Ana Menü */}
            <div className="flex-1 overflow-y-auto px-2.5 py-3">
              <nav aria-label="Ana menü">
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.11em] text-slate-400 dark:text-slate-500">
                  Ana Menü
                </p>
                <div className="space-y-0.5">
                  {APP_NAVIGATION.map((item) => {
                    const Icon = item.icon;
                    const active = activeNavId === item.id;

                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={onCloseMobile}
                        aria-current={active ? "page" : undefined}
                        className={[
                          "group flex min-h-10 items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                          active
                            ? `${ACTIVE_CAPSULE_CLASS} font-semibold`
                            : `${INACTIVE_ITEM_CLASS} font-medium`,
                        ].join(" ")}
                      >
                        <Icon
                          size={20}
                          weight={active ? "fill" : "regular"}
                          aria-hidden="true"
                          className={[
                            "shrink-0 transition-colors",
                            active
                              ? "text-slate-950 dark:text-white"
                              : "text-slate-600 group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-white",
                          ].join(" ")}
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </nav>
            </div>

            {/* En altta: Avatar + Tek Satır Kullanıcı Adı + ThemeToggle + Ayarlar */}
            <div className="shrink-0 border-t border-[var(--ts-border)] p-2">
              <div className="flex items-center gap-1">
                <Link
                  href="/panel/profil"
                  onClick={onCloseMobile}
                  aria-current={isProfileActive ? "page" : undefined}
                  className={[
                    "flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                    isProfileActive
                      ? ACTIVE_CAPSULE_CLASS
                      : "hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]",
                  ].join(" ")}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--ts-border)] bg-slate-900/[0.05] text-xs font-bold text-slate-900 dark:bg-white/[0.08] dark:text-white">
                    {avatarUrl && !avatarFailed ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-cover"
                        onError={() => setFailedAvatarUrl(avatarUrl)}
                      />
                    ) : (
                      initial
                    )}
                  </span>

                  <span className="min-w-0 flex-1 truncate text-sm font-semibold leading-none text-slate-900 dark:text-white">
                    {rawName}
                  </span>
                </Link>

                <ThemeToggle variant="sidebar" />

                <Link
                  href="/panel/ayarlar"
                  onClick={onCloseMobile}
                  aria-current={isSettingsActive ? "page" : undefined}
                  aria-label="Ayarlar"
                  title="Ayarlar"
                  className={[
                    "group inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                    isSettingsActive ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                  ].join(" ")}
                >
                  <GearSix
                    size={20}
                    weight={isSettingsActive ? "fill" : "regular"}
                    aria-hidden="true"
                    className={
                      isSettingsActive
                        ? "text-slate-950 dark:text-white"
                        : "text-slate-600 transition-colors group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-white"
                    }
                  />
                </Link>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* 64px daraltılmış mod yüzen hover tooltip */}
      {tooltip && showCompactDesktop ? (
        <div
          role="tooltip"
          style={{
            top: tooltip.top,
            left: tooltip.left,
          }}
          className="pointer-events-none fixed z-[95] hidden -translate-y-1/2 whitespace-nowrap rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ts-text)] shadow-lg lg:block"
        >
          {tooltip.label}
        </div>
      ) : null}
    </>
  );
}
