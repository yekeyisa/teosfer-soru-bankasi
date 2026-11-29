"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";

export default function LandingAuthCta() {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return (
      <div className="mx-auto mt-10 flex w-full max-w-[380px] flex-col items-center gap-3">
        <Link
          href="/panel"
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white transition-colors hover:bg-[var(--ts-brand-pressed)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ts-brand)]"
        >
          Panele Devam Et
          <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
        </Link>

        <p className="text-xs font-medium text-[#52647E] dark:text-slate-400">
          Oturumun açık · Kaldığın yerden çalışmaya devam edebilirsin.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-10 flex w-full max-w-[380px] flex-col items-center gap-4">
      <Link
        href="/sign-up"
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white transition-colors hover:bg-[var(--ts-brand-pressed)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ts-brand)]"
      >
        Hesap Oluştur ve Başla
        <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
      </Link>

      <p className="text-sm text-[#52647E] dark:text-slate-300">
        Zaten hesabın var mı?{" "}
        <Link
          href="/sign-in"
          className="font-bold text-[#174078] hover:underline dark:text-[#94B5EA]"
        >
          Giriş Yap
        </Link>
      </p>
    </div>
  );
}
