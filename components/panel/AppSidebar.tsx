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

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)]";
const ACTIVE_CAPSULE_CLASS =
  "bg-black/[0.06] text-[var(--ts-text)] dark:bg-white/[0.08]";
const INACTIVE_ITEM_CLASS =
  "text-[var(--ts-text-secondary)] hover:bg-black/[0.04] hover:text-[var(--ts-text)] dark:hover:bg-white/[0.05]";

/**
 * Alt aksiyonlar (Profil, Tema, Ayarlar) ve 64px ray ikonları için ortak 40x40 yuva.
 * Açık ve daraltılmış modda aynı boyut ve aynı sıra kullanılır;
 * böylece ikon/avatar merkezleri aynı dikey eksende (rail merkezi = 32px) kalır.
 */
const ACTION_SLOT_CLASS =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors";

/** Her iki modda kenar çizgilerine yapışmayan dengeli 28px avatar dairesi. */
const AVATAR_CLASS =
  "flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--ts-border)] bg-black/[0.05] text-[11px] font-semibold leading-none text-[var(--ts-text)] dark:bg-white/[0.08]";

const HIDDEN_SCROLLBAR_CLASS =
  "ts-scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden";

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

  const initial = rawName.charAt(0).toLocaleUpperCase("tr-TR") || "Ö";

  const avatarUrl =
    typeof profile?.avatar_url === "string" &&
    profile.avatar_url.trim().length > 0
      ? profile.avatar_url.trim()
      : null;

  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const avatarFailed = avatarUrl !== null && failedAvatarUrl === avatarUrl;
  const [tooltip, setTooltip] = useState<FloatingTooltip | null>(null);

  const showCompactDesktop = collapsed && !mobileOpen;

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
    setTooltip(null);
  }, [showCompactDesktop]);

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

  const avatarNode = (
    <span className={AVATAR_CLASS}>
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
  );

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
          "select-none fixed inset-y-0 left-0 z-50 flex h-dvh flex-col overflow-x-hidden border-r border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text)] transition-[width,transform] duration-200 ease-out",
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
          <div className="flex h-full w-full flex-col items-center">
            {/* Üst: Menü ikonlarıyla aynı görsel ağırlıkta (18px) marka simgesi */}
            <div className="flex h-14 w-full shrink-0 items-center justify-center px-3">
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
                className={`group ${ACTION_SLOT_CLASS} ${FOCUS_RING} ${INACTIVE_ITEM_CLASS}`}
              >
                <span className="inline-flex items-center justify-center group-hover:hidden group-focus-visible:hidden">
                  <TeosferMark size={18} decorative />
                </span>
                <span className="hidden items-center justify-center group-hover:inline-flex group-focus-visible:inline-flex">
                  <PanelLeftOpen
                    size={18}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
              </button>
            </div>

            {/* Altında: Taşmayan, dengeli ölçülü aktif sınav rozeti */}
            <div className="flex w-full shrink-0 items-center justify-center border-b border-[var(--ts-border)] px-2 py-2.5">
              <ExamSelector compact rail />
            </div>

            {/* Ortada: Tek kalınlıkta (1.75) sade çizgi ikonlardan oluşan ana navigasyon */}
            <nav
              aria-label="Ana menü"
              className={`flex w-full flex-1 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto px-3 py-3 ${HIDDEN_SCROLLBAR_CLASS}`}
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
                      ACTION_SLOT_CLASS,
                      FOCUS_RING,
                      active ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                    ].join(" ")}
                  >
                    <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                );
              })}
            </nav>

            {/* En altta: Profil → Tema → Ayarlar (açık moddaki sıra ve 32px ekseni ile birebir uyumlu) */}
            <div className="mt-auto flex w-full shrink-0 flex-col items-center gap-1.5 border-t border-[var(--ts-border)] px-3 py-2.5">
              <Link
                href="/panel/profil"
                aria-current={isProfileActive ? "page" : undefined}
                aria-label={rawName}
                onMouseEnter={(e) => showTooltip(rawName, e.currentTarget)}
                onFocus={(e) => showTooltip(rawName, e.currentTarget)}
                onBlur={hideTooltip}
                className={[
                  ACTION_SLOT_CLASS,
                  FOCUS_RING,
                  isProfileActive ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                ].join(" ")}
              >
                {avatarNode}
              </Link>

              <div
                className={ACTION_SLOT_CLASS}
                onMouseEnter={(e) =>
                  showTooltip("Tema değiştir", e.currentTarget)
                }
                onFocus={(e) => showTooltip("Tema değiştir", e.currentTarget)}
                onBlur={hideTooltip}
              >
                <ThemeToggle variant="sidebar" />
              </div>

              <Link
                href="/panel/ayarlar"
                aria-current={isSettingsActive ? "page" : undefined}
                aria-label="Ayarlar"
                onMouseEnter={(e) => showTooltip("Ayarlar", e.currentTarget)}
                onFocus={(e) => showTooltip("Ayarlar", e.currentTarget)}
                onBlur={hideTooltip}
                className={[
                  ACTION_SLOT_CLASS,
                  FOCUS_RING,
                  isSettingsActive ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                ].join(" ")}
              >
                <Settings size={18} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          /* =========================================================
             GENİŞLETİLMİŞ MOD (260px — masaüstü açık mod + <1024px çekmece)
             ========================================================= */
          <div className="flex h-full w-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            {/* Üst: Marka logosu + sağda Arama ve Kenar Çubuğu Aç/Kapat */}
            <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-3">
              <Link
                href="/panel"
                onClick={onCloseMobile}
                aria-label="TEOSFER Ana Sayfa"
                className={`inline-flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 ${FOCUS_RING}`}
              >
                <TeosferMark size={18} decorative />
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
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${FOCUS_RING} ${INACTIVE_ITEM_CLASS}`}
                >
                  <Search size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Kenar çubuğunu kapat"
                  title="Kenar çubuğunu kapat"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${FOCUS_RING} lg:hidden ${INACTIVE_ITEM_CLASS}`}
                >
                  <PanelLeftClose
                    size={18}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={onToggleCollapsed}
                  aria-label="Kenar çubuğunu daralt"
                  title="Kenar çubuğunu daralt"
                  className={`hidden h-9 w-9 items-center justify-center rounded-lg transition-colors ${FOCUS_RING} lg:inline-flex ${INACTIVE_ITEM_CLASS}`}
                >
                  <PanelLeftClose
                    size={18}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Altında: Yatay taşma yapmayan, dengeli iç boşluklu sınav seçici */}
            <div className="shrink-0 border-b border-[var(--ts-border)] px-3 py-2.5">
              <ExamSelector />
            </div>

            {/* Kaydırılabilir orta menü: Yalnızca Ana Menü */}
            <div
              className={`flex-1 overflow-x-hidden overflow-y-auto px-3 py-3 ${HIDDEN_SCROLLBAR_CLASS}`}
            >
              <nav aria-label="Ana menü">
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ts-muted)]">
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
                          "flex min-h-10 min-w-0 items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors",
                          FOCUS_RING,
                          active
                            ? `${ACTIVE_CAPSULE_CLASS} font-semibold`
                            : `${INACTIVE_ITEM_CLASS} font-medium`,
                        ].join(" ")}
                      >
                        <Icon
                          size={18}
                          strokeWidth={1.75}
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

            {/* En altta: Profil (plan rozeti olmadan) → Tema → Ayarlar */}
            <div className="mt-auto shrink-0 border-t border-[var(--ts-border)] px-3 py-2.5">
              <div className="flex items-center gap-1">
                <Link
                  href="/panel/profil"
                  onClick={onCloseMobile}
                  aria-current={isProfileActive ? "page" : undefined}
                  className={[
                    "flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 transition-colors",
                    FOCUS_RING,
                    isProfileActive ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                  ].join(" ")}
                >
                  {avatarNode}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold leading-none text-[var(--ts-text)]">
                    {rawName}
                  </span>
                </Link>

                <div className={ACTION_SLOT_CLASS}>
                  <ThemeToggle variant="sidebar" />
                </div>

                <Link
                  href="/panel/ayarlar"
                  onClick={onCloseMobile}
                  aria-current={isSettingsActive ? "page" : undefined}
                  aria-label="Ayarlar"
                  title="Ayarlar"
                  className={[
                    ACTION_SLOT_CLASS,
                    FOCUS_RING,
                    isSettingsActive ? ACTIVE_CAPSULE_CLASS : INACTIVE_ITEM_CLASS,
                  ].join(" ")}
                >
                  <Settings size={18} strokeWidth={1.75} aria-hidden="true" />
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
