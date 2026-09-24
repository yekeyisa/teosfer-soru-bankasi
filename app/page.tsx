"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, Sparkles, Swords, Target } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";

export default function Home() {
  const { user } = useAuth();

  return (
    <main className="min-h-screen bg-[#F8FAFC] px-4 py-8 text-slate-950 dark:bg-[#080b11] dark:text-slate-100 sm:px-6 lg:px-8 lg:py-12">
      <section className="relative mx-auto flex min-h-[min(760px,calc(100dvh-6rem))] max-w-7xl items-center overflow-hidden rounded-[32px] border border-slate-200 bg-white px-5 py-12 shadow-[0_30px_80px_-58px_rgba(15,23,42,0.55)] dark:border-white/[0.08] dark:bg-[#0d121c] sm:px-8 sm:py-16 lg:px-12">
        <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-40 h-[460px] w-[460px] rounded-full bg-[#C1A15D]/10 blur-3xl" />

        <div className="relative mx-auto w-full max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#C1A15D]/25 bg-[#C1A15D]/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.15em] text-[#8A6D31] dark:text-[#D8BD7C]">
            <Sparkles size={13} aria-hidden="true" /> TEOSFER sınav hazırlık sistemi
          </span>

          <h1 className="mt-6 text-balance text-4xl font-black leading-[1.05] tracking-[-0.05em] text-slate-950 dark:text-white sm:text-6xl">
            Sınavda Farkı Ölçülebilir Başarıyla Yakalayın
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm font-medium leading-7 text-slate-600 dark:text-slate-400 sm:text-base">
            DKAB, DHBT ve MBSTS için branş odaklı çalışma, denemeler, kişisel analiz ve canlı rekabet tek sistemde.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
            <span className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-xs font-bold text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-slate-300">
              <Target size={15} className="text-[#C1A15D]" aria-hidden="true" /> Branş Odaklı Çalışma
            </span>
            <span className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-xs font-bold text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-slate-300">
              <BarChart3 size={15} className="text-[#C1A15D]" aria-hidden="true" /> Kişisel Gelişim Analizi
            </span>
            <span className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-xs font-bold text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-slate-300">
              <Swords size={15} className="text-[#C1A15D]" aria-hidden="true" /> Canlı Düello
            </span>
          </div>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href={user ? "/panel" : "/sign-up"}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C1A15D] px-6 text-sm font-black text-[#0F1117] transition-colors hover:bg-[#b0914d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C1A15D] sm:w-auto"
            >
              {user ? "Çalışmaya Devam Et" : "Hesap Oluştur ve Başla"}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            {!user && (
              <Link
                href="/sign-in"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-slate-200 px-6 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C1A15D] dark:border-white/[0.14] dark:text-slate-200 dark:hover:bg-white/[0.05] sm:w-auto"
              >
                Giriş Yap
              </Link>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
