"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import ProtectedAppProviders from "@/app/ProtectedAppProviders";
import { useAuth } from "@/app/context/AuthContext";

const ADMIN_LINKS = [
  { href: "/admin", label: "Ana Panel" },
  { href: "/admin/sorular", label: "Sorular" },
  { href: "/admin/sorular/toplu", label: "Toplu" },
  { href: "/admin/denemeler", label: "Denemeler" },
  { href: "/admin/kategoriler", label: "Kategoriler" },
  { href: "/admin/raporlar", label: "Raporlar" },
  { href: "/admin/yillar", label: "Test Erişimi" },
  { href: "/admin/kredi", label: "Kredi" },
  { href: "/admin/premium", label: "Premium" },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin") {
    return pathname === "/admin" || pathname === "/admin/icerik";
  }

  if (href === "/admin/sorular") {
    return pathname === "/admin/sorular";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

function AdminLayoutContent({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, profile, loading } = useAuth();

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace("/sign-in");
      return;
    }

    if (profile && profile.role !== "admin") {
      router.replace("/panel");
    }
  }, [loading, user, profile, router]);

  if (loading || !user || profile?.role !== "admin") {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#070a0f] text-white">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#070a0f]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] items-center gap-3 overflow-x-auto px-4 py-3 sm:px-6 lg:px-8">
          <Link
            href="/admin"
            className="mr-2 shrink-0 text-sm font-black tracking-wide text-[#C1A15D]"
          >
            TEOSFER ADMIN
          </Link>

          <nav className="flex min-w-max items-center gap-1">
            {ADMIN_LINKS.map((item) => {
              const active = isActive(pathname, item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={[
                    "rounded-lg px-3 py-2 text-xs font-semibold transition",
                    active
                      ? "bg-[#C1A15D] text-slate-950"
                      : "text-slate-400 hover:bg-white/[0.06] hover:text-white",
                  ].join(" ")}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {children}
    </div>
  );
}

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <ProtectedAppProviders>
      <AdminLayoutContent>{children}</AdminLayoutContent>
    </ProtectedAppProviders>
  );
}
