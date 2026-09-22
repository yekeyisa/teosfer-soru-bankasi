"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/app/context/AuthContext";
import {
  TeosferDuelIcon,
  TeosferExploreIcon,
  TeosferHomeIcon,
  TeosferProfileIcon,
} from "@/components/icons/TeosferIcons";

const ITEMS = [
  {
    id: "bugun",
    label: "Bugün",
    href: "/panel",
    icon: TeosferHomeIcon,
  },
  {
    id: "kesfet",
    label: "Keşfet",
    href: "/panel/kesfet",
    icon: TeosferExploreIcon,
  },
  {
    id: "duello",
    label: "Düello",
    href: "/duello",
    icon: TeosferDuelIcon,
  },
  {
    id: "profil",
    label: "Profil",
    href: "/panel/profil",
    icon: TeosferProfileIcon,
  },
] as const;

function activeSection(pathname: string | null) {
  if (!pathname) {
    return "";
  }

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

  if (
    pathname === "/panel/premium" ||
    pathname.startsWith("/panel/premium/")
  ) {
    return "";
  }

  if (pathname.startsWith("/panel/")) {
    return "kesfet";
  }

  return "";
}

export default function MobileBottomNav() {
  const pathname = usePathname();
  const { user, loading } = useAuth();

  if (loading || !user) {
    return null;
  }

  const inStudentApp =
    pathname === "/panel" ||
    pathname.startsWith("/panel/") ||
    pathname === "/duello" ||
    pathname.startsWith("/duello/");

  if (!inStudentApp) {
    return null;
  }

  if (
    pathname.startsWith("/duello/") &&
    pathname !== "/duello"
  ) {
    return null;
  }

  if (pathname.startsWith("/panel/denemeler/")) {
    return null;
  }

  if (
    pathname === "/panel/gunluk-10" ||
    pathname.startsWith("/panel/calisma/bugun")
  ) {
    return null;
  }

  const current = activeSection(pathname);

  return (
    <nav
      aria-label="Mobil ana menü"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--ts-border)] bg-[color:var(--ts-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <div className="grid h-[68px] grid-cols-4">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = current === item.id;

          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="relative flex min-h-[68px] flex-col items-center justify-center gap-[5px] px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ts-brand)]/40"
            >
              <Icon
                size={22}
                isActive={active}
                className={[
                  "shrink-0 transition-colors duration-150",
                  active
                    ? "text-[var(--ts-brand)]"
                    : "text-[var(--ts-muted)]",
                ].join(" ")}
              />

              <span
                className={[
                  "text-[11px] leading-none",
                  active
                    ? "font-bold text-[var(--ts-brand)]"
                    : "font-medium text-[var(--ts-muted)]",
                ].join(" ")}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
