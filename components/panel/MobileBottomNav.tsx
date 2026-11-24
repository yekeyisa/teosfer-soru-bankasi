"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/app/context/AuthContext";
import {
  APP_NAVIGATION,
  getActiveNavigationId,
} from "@/lib/app-navigation";

export default function MobileBottomNav() {
  const pathname = usePathname();
  const { user, loading } = useAuth();

  if (loading || !user) {
    return null;
  }

  const current = getActiveNavigationId(pathname);

  return (
    <nav
      aria-label="Mobil ana menü"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--ts-border)] bg-[color:var(--ts-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <div className="grid min-h-[68px] grid-cols-5">
        {APP_NAVIGATION.map((item) => {
          const Icon = item.icon;
          const active = current === item.id;

          return (
            <Link
              key={item.id}
              href={item.href}
              prefetch
              aria-current={active ? "page" : undefined}
              className="relative flex min-h-[68px] flex-col items-center justify-center gap-1 px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ts-brand)]/40"
            >
              <span
                aria-hidden="true"
                className={[
                  "absolute top-0 h-[3px] w-9 rounded-b-full transition-all duration-200",
                  active
                    ? "scale-x-100 bg-[var(--ts-brand)] opacity-100"
                    : "scale-x-0 bg-transparent opacity-0",
                ].join(" ")}
              />
              <Icon
                size={22}
                strokeWidth={active ? 2.3 : 1.9}
                aria-hidden="true"
                className={[
                  "shrink-0 transition-transform duration-150",
                  active
                    ? "-translate-y-0.5 text-[var(--ts-brand)]"
                    : "text-[var(--ts-muted)]",
                ].join(" ")}
              />

              <span
                className={[
                  "text-[10px] leading-none min-[390px]:text-[11px]",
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
