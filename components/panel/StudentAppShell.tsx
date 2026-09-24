"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import PanelHeader from "@/components/panel/PanelHeader";
import PanelSidebar from "@/components/panel/PanelSidebar";

type StudentAppShellProps = {
  children: ReactNode;
  padded?: boolean;
};

export default function StudentAppShell({
  children,
  padded = true,
}: StudentAppShellProps) {
  const pathname = usePathname();
  const [showSidebar, setShowSidebar] = useState(false);

  const hideSharedTopBar =
    pathname === "/panel/ayarlar" ||
    pathname.startsWith("/panel/ayarlar/");

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const sync = () => setShowSidebar(media.matches);

    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-950 dark:bg-[#080b11] dark:text-slate-100 md:flex">
      <div className="teosfer-sidebar-shell hidden shrink-0 md:block">
        {showSidebar ? (
          <PanelSidebar isOpen={false} onClose={() => {}} />
        ) : null}
      </div>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {!hideSharedTopBar ? (
          <div className="hidden md:block">
            <PanelHeader />
          </div>
        ) : null}

        <main
          className={
            padded
              ? "flex-1 overflow-x-hidden px-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))] pt-4 sm:px-5 md:px-6 md:pb-8 md:pt-6 xl:px-8"
              : "min-w-0 flex-1 overflow-x-hidden"
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
