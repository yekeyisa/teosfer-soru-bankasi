"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  LogOut,
  RefreshCw,
} from "lucide-react";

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
  const {
    user,
    profile,
    loading,
    profileLoading,
    refreshProfile,
    signOut,
  } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [retrying, setRetrying] = useState(false);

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

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      setSigningOut(false);
    }
  };

  const handleRetryProfile = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await refreshProfile();
    } finally {
      setRetrying(false);
    }
  };

  if (loading || !user || profileLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#070a0f] px-4 text-center text-white">
        <Loader2 className="h-7 w-7 animate-spin text-[#C1A15D]" />
        <p className="text-sm font-semibold text-slate-300">
          Yönetici oturumu doğrulanıyor...
        </p>
      </div>
    );
  }

  if (profile === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070a0f] px-4 py-10 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d131f] p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
            <AlertTriangle size={24} />
          </div>
          <h1 className="mt-4 text-lg font-extrabold text-white">
            Profil Bilgileri Yüklenemedi
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Yönetici yetki doğrulaması şu anda tamamlanamadı. Bağlantınızı kontrol edip tekrar deneyebilir veya öğrenci paneline dönebilirsiniz.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => void handleRetryProfile()}
              disabled={retrying}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#C1A15D] px-4 text-xs font-extrabold text-slate-950 transition hover:bg-[#d1b474] disabled:opacity-60"
            >
              <RefreshCw
                size={15}
                className={retrying ? "animate-spin" : ""}
              />
              <span>{retrying ? "Yeniden Deneniyor..." : "Tekrar Dene"}</span>
            </button>
            <Link
              href="/panel"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-xs font-bold text-slate-200 transition hover:bg-white/[0.08]"
            >
              <ArrowLeft size={15} />
              <span>Öğrenci Paneline Dön</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-xs font-bold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-60"
            >
              <LogOut size={15} />
              <span>{signingOut ? "Çıkış Yapılıyor..." : "Çıkış Yap"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (profile.role !== "admin") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#070a0f] px-4 text-center text-white">
        <Loader2 className="h-6 w-6 animate-spin text-[#C1A15D]" />
        <p className="text-sm font-semibold text-slate-300">
          Öğrenci paneline yönlendiriliyorsunuz...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070a0f] text-white">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#070a0f]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 overflow-x-auto px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-max items-center gap-3">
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

          <div className="flex shrink-0 items-center gap-2 pl-2">
            <Link
              href="/panel"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08] hover:text-white"
            >
              <ArrowLeft size={14} />
              <span>Öğrenci Paneline Dön</span>
            </Link>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-60"
            >
              <LogOut size={14} />
              <span>{signingOut ? "Çıkış..." : "Çıkış Yap"}</span>
            </button>
          </div>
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
  return <AdminLayoutContent>{children}</AdminLayoutContent>;
}
