"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { SidebarSimple } from "@phosphor-icons/react";

import { useAuth } from "@/app/context/AuthContext";
import AppSearchModal from "@/components/panel/AppSearchModal";
import AppSidebar from "@/components/panel/AppSidebar";
import PanelRouteLoading from "@/components/panel/PanelRouteLoading";

const SIDEBAR_COLLAPSED_STORAGE_KEY = "teosfer_sidebar_collapsed";
const SIDEBAR_COLLAPSED_EVENT = "teosfer:sidebar-collapsed-changed";

const AuthenticatedShellMountedContext = createContext(false);

function readSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

function subscribeSidebarCollapsed(onStoreChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === SIDEBAR_COLLAPSED_STORAGE_KEY
    ) {
      onStoreChange();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(SIDEBAR_COLLAPSED_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(SIDEBAR_COLLAPSED_EVENT, onStoreChange);
  };
}

export function isStudentShellRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname === "/panel" ||
    pathname.startsWith("/panel/") ||
    pathname === "/duello" ||
    pathname.startsWith("/duello/")
  );
}

export function isFocusSessionRoute(pathname: string | null): boolean {
  if (!pathname) return false;

  const normalizedPath =
    pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  if (normalizedPath === "/panel/gunluk-10") {
    return true;
  }

  if (normalizedPath.startsWith("/panel/calisma/bugun")) {
    return true;
  }

  if (
    normalizedPath === "/panel/denemeler/genel" ||
    normalizedPath.startsWith("/panel/denemeler/genel/") ||
    normalizedPath === "/panel/denemeler/brans" ||
    normalizedPath.startsWith("/panel/denemeler/brans/")
  ) {
    return false;
  }

  if (
    normalizedPath.startsWith("/panel/denemeler/") &&
    normalizedPath !== "/panel/denemeler"
  ) {
    return true;
  }

  // Active live duel match (/duello/[uuid]) uses full-screen focus mode
  if (
    /^\/duello\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      normalizedPath
    )
  ) {
    return true;
  }

  return false;
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading } = useAuth();

  const collapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    readSidebarCollapsed,
    () => false
  );

  const [mobileOpenState, setMobileOpenState] = useState<{
    open: boolean;
    path: string | null;
  }>({ open: false, path: pathname });
  const [searchOpen, setSearchOpen] = useState(false);

  const mobileOpen =
    mobileOpenState.open && mobileOpenState.path === pathname;

  const toggleCollapsed = useCallback(() => {
    try {
      const next = !readSidebarCollapsed();
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_STORAGE_KEY,
        next ? "1" : "0"
      );
      window.dispatchEvent(new Event(SIDEBAR_COLLAPSED_EVENT));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const openMobileDrawer = useCallback(() => {
    setMobileOpenState({ open: true, path: pathname });
  }, [pathname]);

  const closeMobileDrawer = useCallback(() => {
    setMobileOpenState({ open: false, path: pathname });
  }, [pathname]);

  // Global Ctrl+K / Cmd+K shortcut for quick search
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/sign-in");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return <PanelRouteLoading />;
  }

  if (isFocusSessionRoute(pathname)) {
    return (
      <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
        <main className="min-h-screen overflow-x-hidden">{children}</main>
      </div>
    );
  }

  const homeMode = pathname === "/panel";

  return (
    <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)] lg:flex">
      <AppSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggleCollapsed={toggleCollapsed}
        onCloseMobile={closeMobileDrawer}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {/* Mobil ve Tablet (< 1024px): Sol üst köşede yalnızca tek bir Kenar Çubuğu Aç butonu */}
        <div className="flex items-center px-4 pt-[calc(0.625rem+env(safe-area-inset-top))] pb-1 sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={openMobileDrawer}
            aria-label="Kenar çubuğunu aç"
            title="Kenar çubuğunu aç"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface)] text-slate-600 shadow-sm transition hover:bg-slate-900/[0.04] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-border-strong)] dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white"
          >
            <SidebarSimple size={20} weight="regular" aria-hidden="true" />
          </button>
        </div>

        <main
          className={[
            "min-w-0 flex-1 overflow-x-hidden pb-[calc(2rem+env(safe-area-inset-bottom))] lg:pb-10",
            homeMode
              ? "px-0 pt-1 lg:px-8 lg:pt-6"
              : "px-4 pt-3 sm:px-6 lg:px-8 lg:pt-7",
          ].join(" ")}
        >
          {children}
        </main>
      </div>

      <AppSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
    </div>
  );
}

export default function AuthenticatedAppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const alreadyMounted = useContext(AuthenticatedShellMountedContext);

  if (alreadyMounted) {
    return <>{children}</>;
  }

  return (
    <AuthenticatedShellMountedContext.Provider value={true}>
      <ShellInner>{children}</ShellInner>
    </AuthenticatedShellMountedContext.Provider>
  );
}

export function PersistentStudentShellBoundary({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  if (isStudentShellRoute(pathname)) {
    return <AuthenticatedAppShell>{children}</AuthenticatedAppShell>;
  }

  return <>{children}</>;
}
