"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import ProtectedAppProviders from "@/app/ProtectedAppProviders";
import MobileBottomNav from "@/components/panel/MobileBottomNav";
import PanelHeader from "@/components/panel/PanelHeader";
import PanelSidebar from "@/components/panel/PanelSidebar";

function isActiveDuelMatchRoute(
  pathname: string | null
) {
  if (!pathname) {
    return false;
  }

  const normalizedPath =
    pathname.length > 1
      ? pathname.replace(/\/+$/, "")
      : pathname;

  /*
   * Yalnız gerçek düello oturumu tam ekran / focus mode kullanır.
   *
   * /duello
   * /duello/siralama
   * ve gelecekte eklenecek diğer statik Düello ekranları
   * normal panel shell'i içinde kalır.
   *
   * create_duel tarafından üretilen duel_id UUID olduğundan,
   * yalnız /duello/[uuid] route'u aktif maç olarak kabul edilir.
   */
  return /^\/duello\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    normalizedPath
  );
}

function DuelloLayoutContent({
  children,
}: {
  children: ReactNode;
}) {
  const pathname =
    usePathname();

  const focusMode =
    isActiveDuelMatchRoute(
      pathname
    );

  /*
   * Aktif maç:
   * - global sidebar yok
   * - PanelHeader yok
   *
   * Soru çözme deneyimi tam ekran kalır.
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
   * Düello lobby, sıralama ve diğer statik Düello ekranları
   * standart TEOSFER panel shell'ini kullanır.
   */
  return (
    <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)] md:flex">
      <div className="teosfer-sidebar-shell hidden shrink-0 md:block">
        <PanelSidebar
          isOpen={false}
          onClose={() => {}}
        />
      </div>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <div className="hidden md:block">
          <PanelHeader />
        </div>

        <main className="min-w-0 flex-1 overflow-x-hidden">
          {children}
        </main>
      </div>
      <MobileBottomNav />
    </div>
  );
}

export default function DuelloLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <ProtectedAppProviders>
      <DuelloLayoutContent>{children}</DuelloLayoutContent>
    </ProtectedAppProviders>
  );
}
