"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";

import TeosferLogo, { TeosferMark } from "@/components/brand/TeosferLogo";
import ExamSelector from "@/components/exams/ExamSelector";
import {
  TeosferDuelIcon,
  TeosferExploreIcon,
  TeosferHomeIcon,
  TeosferProfileIcon,
} from "@/components/icons/TeosferIcons";

interface PanelSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const PRIMARY_NAV = [
  {
    id: "bugun",
    label: "Bugün",
    icon: TeosferHomeIcon,
    href: "/panel",
  },
  {
    id: "kesfet",
    label: "Keşfet",
    icon: TeosferExploreIcon,
    href: "/panel/kesfet",
  },
  {
    id: "duello",
    label: "Düello",
    icon: TeosferDuelIcon,
    href: "/duello",
  },
  {
    id: "profil",
    label: "Profil",
    icon: TeosferProfileIcon,
    href: "/panel/profil",
  },
] as const;

function getActiveSection(pathname: string | null) {
  if (!pathname) return "";

  if (
    pathname === "/panel" ||
    pathname === "/panel/gunluk-10" ||
    pathname.startsWith("/panel/calisma/bugun")
  ) {
    return "bugun";
  }

  if (
    pathname === "/duello" ||
    pathname.startsWith("/duello/")
  ) {
    return "duello";
  }

  if (
    pathname === "/panel/profil" ||
    pathname.startsWith("/panel/profil/") ||
    pathname.startsWith("/panel/ayarlar") ||
    pathname.startsWith("/panel/market")
  ) {
    return "profil";
  }

  if (pathname.startsWith("/panel/")) {
    return "kesfet";
  }

  return "";
}

export default function PanelSidebar({
  isOpen,
  onClose,
}: PanelSidebarProps) {
  const pathname = usePathname();
  const activeSection = getActiveSection(pathname);

  return (
    <>
      {isOpen ? (
        <button
          type="button"
          aria-label="Menüyü kapat"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      ) : null}

      <aside
        onCopy={(e) => e.preventDefault()}
        className={[
          "teosfer-sidebar select-none fixed left-0 top-0 z-50 h-full border-r border-slate-200 bg-white transition-[width,transform] duration-300 ease-out dark:border-white/[0.08] dark:bg-[#0F1117]",
          "md:sticky md:top-0 md:z-0 md:h-screen md:translate-x-0",
          isOpen
            ? "translate-x-0"
            : "-translate-x-full md:translate-x-0",
        ].join(" ")}
      >
        <div className="flex h-full flex-col">
          <div className="teosfer-sidebar-header flex h-[72px] shrink-0 items-center justify-between border-b border-slate-100 px-4 dark:border-white/[0.07]">
            <Link
              href="/panel"
              onClick={onClose}
              aria-label="TEOSFER Bugün"
              className="rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1657C8]/45"
            >
              <span className="teosfer-sidebar-compact">
                <TeosferLogo
                  variant="mark"
                  markSize={32}
                />
              </span>

              <span className="teosfer-sidebar-expanded">
                <span className="inline-flex items-center gap-2.5">
                  <TeosferMark size={28} decorative />
                  <TeosferLogo variant="wordmark" wordmarkSize={17} />
                </span>
              </span>
            </Link>

            <button
              type="button"
              onClick={onClose}
              className="flex md:hidden h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1657C8]/45 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
              aria-label="Menüyü kapat"
            >
              <X size={20} />
            </button>
          </div>

          <div className="teosfer-sidebar-expanded shrink-0 border-b border-slate-100 dark:border-white/[0.07]">
            <ExamSelector />
          </div>

          <nav
            aria-label="Ana menü"
            className="teosfer-sidebar-nav flex-1 overflow-y-auto px-2 py-5"
          >
            <p className="teosfer-sidebar-expanded mb-2.5 px-3 text-[10px] font-semibold uppercase tracking-[0.17em] text-slate-400 dark:text-slate-500">
              Ana Menü
            </p>

            <div className="space-y-2 lg:space-y-1.5">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active =
                  activeSection === item.id;

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={onClose}
                    aria-current={
                      active ? "page" : undefined
                    }
                    title={item.label}
                    className={[
                      "teosfer-sidebar-link group relative flex min-h-12 items-center justify-center rounded-2xl px-2 py-2 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1657C8]/45",
                      active
                        ? "bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] dark:bg-[var(--ts-brand-soft)] dark:text-[var(--ts-brand-strong)]"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white",
                    ].join(" ")}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 h-7 w-[3px] -translate-y-1/2 rounded-r-full bg-[#1657C8]"
                      />
                    ) : null}

                    <span
                      className={[
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors",
                        active
                          ? "bg-[var(--ts-brand)] text-white shadow-[0_8px_18px_-12px_rgba(22,87,200,0.62)]"
                          : "bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-700 dark:bg-white/[0.05] dark:text-slate-400 dark:group-hover:bg-white/[0.08] dark:group-hover:text-slate-200",
                      ].join(" ")}
                    >
                      <Icon
                        size={20}
                        isActive={active}
                      />
                    </span>

                    <span
                      className={[
                        "teosfer-sidebar-expanded",
                        active
                          ? "text-sm font-extrabold"
                          : "text-sm font-semibold",
                      ].join(" ")}
                    >
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      </aside>
    </>
  );
}
