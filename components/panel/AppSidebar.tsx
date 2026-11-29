"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import TeosferLogo, { TeosferMark } from "@/components/brand/TeosferLogo";
import { useCredits } from "@/components/credit-context";
import ExamSelector from "@/components/exams/ExamSelector";
import { registerAndroidBackHandler } from "@/components/mobile/AndroidBackButtonController";
import ThemeToggle from "@/components/theme/ThemeToggle";
import {
  APP_NAVIGATION,
  getActiveNavigationId,
  getActiveShortcutId,
  STUDY_SHORTCUTS,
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
  "bg-black/[0.06] text-[var(--ts-text)] dark:bg-white/[0.08]";
const INACTIVE_ITEM_CLASS =
  "text-[var(--ts-text-secondary)] hover:bg-black/[0.04] hover:text-[var(--ts-text)] dark:hover:bg-white/[0.05]";

export default function AppSidebar({
  collapsed,
  mobileOpen,
  onToggleCollapsed,
  onCloseMobile,
  onOpenSearch,
}: AppSidebarProps) {
  const pathname = usePathname();
  const { user, profile } = useAuth();
  const { isPremium } = useCredits();

  const activeNavId = getActiveNavigationId(pathname);
  const activeShortcutId = getActiveShortcutId(pathname);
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

  const planBadgeLabel = isPremium ? "Premium" : "Standart Plan";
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
            {/* Üst: Sade marka ikonu */}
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
              <span className="group-hover:hidden">
                <TeosferMark size={24} decorative />
              </span>
              <span className="hidden group-hover:inline-flex">
                <PanelLeftOpen size={19} strokeWidth={1.5} aria-hidden="true" />
              </span>
            </button>

            {/* Altında: Aktif sınav rozeti */}
            <div className="mt-2 w-full border-b border-[var(--ts-border)] pb-1">
              <ExamSelector compact rail />
            </div>

            {/* Ortada: Monokrom ikonlardan oluşan ana navigasyon */}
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
                      "flex h-10 w-10 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                      active ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                    ].join(" ")}
                  >
                    <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
                  </Link>
                );
              })}
            </nav>

            {/* En altta: Tema geçişi + Ayarlar + Kullanıcı Baş Harfi/Avatarı */}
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
                  "flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                  isSettingsActive ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                ].join(" ")}
              >
                <Settings size={18} strokeWidth={1.5} aria-hidden="true" />
              </Link>

              <Link
                href="/panel/profil"
                aria-current={isProfileActive ? "page" : undefined}
                aria-label={`${rawName} (${planBadgeLabel})`}
                onMouseEnter={(e) =>
                  showTooltip(`${rawName} · ${planBadgeLabel}`, e.currentTarget)
                }
                onFocus={(e) =>
                  showTooltip(`${rawName} · ${planBadgeLabel}`, e.currentTarget)
                }
                onBlur={hideTooltip}
                className={[
                  "flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                  isProfileActive
                    ? "border-[var(--ts-text)] bg-black/[0.08] text-[var(--ts-text)] dark:bg-white/[0.12]"
                    : "border-[var(--ts-border)] bg-black/[0.04] text-[var(--ts-text)] hover:border-[var(--ts-border-strong)] dark:bg-white/[0.06]",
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
            {/* Üst: Marka logosu + sağda Arama ve Kenar Çubuğu Aç/Kapat */}
            <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-3">
              <Link
                href="/panel"
                onClick={onCloseMobile}
                aria-label="TEOSFER Ana Sayfa"
                className="inline-flex items-center gap-2.5 rounded-lg px-1.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]"
              >
                <TeosferMark size={24} decorative />
                <TeosferLogo variant="wordmark" wordmarkSize={15} />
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
                  <Search size={18} strokeWidth={1.5} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Kenar çubuğunu kapat"
                  title="Kenar çubuğunu kapat"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)] lg:hidden ${INACTIVE_ITEM_CLASS}`}
                >
                  <PanelLeftClose
                    size={18}
                    strokeWidth={1.5}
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
                  <PanelLeftClose
                    size={18}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Altında: Tam genişlikte sınav seçici */}
            <div className="shrink-0 border-b border-[var(--ts-border)]">
              <ExamSelector />
            </div>

            {/* Kaydırılabilir orta menü: Ana Menü + Çalışma Kısayolları */}
            <div className="flex-1 overflow-y-auto px-2.5 py-3">
              <nav aria-label="Ana menü">
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.11em] text-[var(--ts-muted)]">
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
                          "flex min-h-10 items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                          active
                            ? `${ACTIVE_CAPSULE_CLASS} font-semibold`
                            : `${INACTIVE_ITEM_CLASS} font-medium`,
                        ].join(" ")}
                      >
                        <Icon
                          size={18}
                          strokeWidth={1.5}
                          aria-hidden="true"
                          className="shrink-0"
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </nav>

              <nav aria-label="Çalışma kısayolları" className="mt-5">
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.11em] text-[var(--ts-muted)]">
                  Çalışma Kısayolları
                </p>
                <div className="space-y-0.5">
                  {STUDY_SHORTCUTS.map((item) => {
                    const Icon = item.icon;
                    const active = activeShortcutId === item.id;

                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={onCloseMobile}
                        aria-current={active ? "page" : undefined}
                        className={[
                          "flex min-h-10 items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                          active
                            ? `${ACTIVE_CAPSULE_CLASS} font-semibold`
                            : `${INACTIVE_ITEM_CLASS} font-medium`,
                        ].join(" ")}
                      >
                        <Icon
                          size={18}
                          strokeWidth={1.5}
                          aria-hidden="true"
                          className="shrink-0"
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </nav>
            </div>

            {/* En altta: Avatar + Kullanıcı Adı + Plan Rozeti + ThemeToggle + Ayarlar */}
            <div className="shrink-0 border-t border-[var(--ts-border)] p-2">
              <div className="flex items-center gap-1">
                <Link
                  href="/panel/profil"
                  onClick={onCloseMobile}
                  aria-current={isProfileActive ? "page" : undefined}
                  className={[
                    "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                    isProfileActive
                      ? ACTIVE_CAPSULE_CLASS
                      : "hover:bg-black/[0.04] dark:hover:bg-white/[0.05]",
                  ].join(" ")}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--ts-border)] bg-black/[0.05] text-xs font-bold text-[var(--ts-text)] dark:bg-white/[0.08]">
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

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[var(--ts-text)]">
                      {rawName}
                    </p>
                    <span className="mt-0.5 inline-flex items-center rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[var(--ts-text-secondary)] dark:bg-white/[0.08]">
                      {planBadgeLabel}
                    </span>
                  </div>
                </Link>

                <ThemeToggle variant="sidebar" />

                <Link
                  href="/panel/ayarlar"
                  onClick={onCloseMobile}
                  aria-current={isSettingsActive ? "page" : undefined}
                  aria-label="Ayarlar"
                  title="Ayarlar"
                  className={[
                    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]",
                    isSettingsActive ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                  ].join(" ")}
                >
                  <Settings size={18} strokeWidth={1.5} aria-hidden="true" />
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
