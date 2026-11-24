"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { useAuth } from "@/app/context/AuthContext";
import ProtectedAppProviders from "@/app/ProtectedAppProviders";
import MobileTopBar from "@/components/panel/MobileTopBar";
import MobileBottomNav from "@/components/panel/MobileBottomNav";
import PanelHeader from "@/components/panel/PanelHeader";
import PanelSidebar from "@/components/panel/PanelSidebar";
import PanelRouteLoading from "@/components/panel/PanelRouteLoading";

function isFocusRoute(pathname: string | null) {
  if (!pathname) {
    return false;
  }

  /*
   * Günlük 10 ve Bugünün çalışma oturumu
   * mevcut focus-mode davranışını korur.
   */
  if (pathname === "/panel/gunluk-10") {
    return true;
  }

  if (pathname.startsWith("/panel/calisma/bugun")) {
    return true;
  }

  /*
   * Yeni deneme katalogları normal panel shell'i
   * kullanmalıdır.
   *
   * Bunlar soru çözme oturumu değildir.
   */
  if (
    pathname === "/panel/denemeler/genel" ||
    pathname.startsWith("/panel/denemeler/genel/")
  ) {
    return false;
  }

  if (
    pathname === "/panel/denemeler/brans" ||
    pathname.startsWith("/panel/denemeler/brans/")
  ) {
    return false;
  }

  /*
   * /panel/denemeler/[id]
   *
   * Gerçek deneme çözme oturumları focus mode
   * olarak kalır.
   */
  if (pathname.startsWith("/panel/denemeler/")) {
    return true;
  }

  return false;
}

function PanelLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const {
    user,
    loading,
  } = useAuth();

  const focusMode = isFocusRoute(pathname);
  const homeMode = pathname === "/panel";

  const premiumCheckoutMode =
    pathname.startsWith("/panel/premium/odeme");

  const hideMobileTopBar =
    homeMode ||
    pathname === "/panel/kesfet" ||
    pathname === "/panel/profil" ||
    pathname === "/panel/ayarlar" ||
    pathname.startsWith("/panel/ayarlar/") ||
    pathname.startsWith("/panel/bilgiler/") ||
    pathname === "/panel/market" ||
    pathname === "/panel/premium" ||
    pathname.startsWith("/panel/premium/");

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/sign-in");
    }
  }, [
    loading,
    user,
    router,
  ]);

  if (loading || !user) {
    return <PanelRouteLoading />;
  }

  /*
   * Focus mode:
   *
   * - gerçek deneme çözme ekranı
   * - Günlük 10
   * - Bugünün aktif çalışma oturumu
   *
   * Sidebar / global header gösterilmez.
   */
  if (focusMode) {
    return (
      <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
        <main className="min-h-screen overflow-x-hidden">
          {children}
        </main>
      </div>
    );
  }

  /*
   * Standart panel shell:
   *
   * - Keşfet
   * - Genel Denemeler kataloğu
   * - Branş Denemeleri kataloğu
   * - Gelişim
   * - Profil vb.
   *
   * Mobil alt navigasyon yalnızca:
   * - /panel
   * - /panel/kesfet
   * - /panel/profil
   *
   * rotalarında yer kaplar.
   */
  const mobileBottomPadding =
    premiumCheckoutMode
      ? "pb-[calc(2rem+env(safe-area-inset-bottom))] md:pb-8"
      : "pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-8";

  return (
    <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)] md:flex">
      <div className="teosfer-sidebar-shell hidden shrink-0 md:block">
        <PanelSidebar
          isOpen={false}
          onClose={() => {}}
        />
      </div>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {!hideMobileTopBar && (
          <div className="md:hidden">
            <MobileTopBar />
          </div>
        )}

        <div className="hidden md:block">
          <PanelHeader />
        </div>

        <main
          className={[
            "flex-1 overflow-x-hidden",
            mobileBottomPadding,
            homeMode
              ? "px-0 pt-0 md:px-6 md:pt-6 xl:px-8"
              : "px-4 pt-5 sm:px-5 md:px-6 md:pt-6 xl:px-8",
          ].join(" ")}
        >
          {children}
        </main>
      </div>
      <MobileBottomNav />
    </div>
  );
}

export default function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedAppProviders>
      <PanelLayoutContent>{children}</PanelLayoutContent>
    </ProtectedAppProviders>
  );
}
