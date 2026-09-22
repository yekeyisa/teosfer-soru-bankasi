"use client";

import React from "react";
import Link from "next/link";
import { TrendingUp, Award, Check, X, ArrowUpRight } from "lucide-react";

interface PerformanceCardProps {
  correctCount?: number;
  wrongCount?: number;
  totalTimeMinutes?: number;
}

export default function PerformanceCard({
  correctCount = 380,
  wrongCount = 64,
  totalTimeMinutes = 145,
}: PerformanceCardProps) {
  const totalQuestions = correctCount + wrongCount;
  const successRate = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return (
    <div className="rounded-2xl bg-white dark:bg-[#0e131f] border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100/90 border border-slate-200/70 dark:bg-white/[0.05] dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-slate-300">
            <TrendingUp size={18} strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Genel Başarı
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Doğru/Yanlış Oranı</p>
          </div>
        </div>
        <Link
          href="/panel/gelisim/performans"
          className="text-slate-400 hover:text-slate-600 dark:hover:text-white transition"
        >
          <ArrowUpRight size={18} />
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center my-3">
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
          <span className="text-[10px] font-bold text-slate-400 uppercase">Doğru</span>
          <p className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center justify-center gap-1">
            <Check size={13} strokeWidth={1.75} /> {correctCount}
          </p>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
          <span className="text-[10px] font-bold text-slate-400 uppercase">Yanlış</span>
          <p className="text-base font-black text-rose-600 dark:text-rose-400 mt-0.5 flex items-center justify-center gap-1">
            <X size={13} strokeWidth={1.75} /> {wrongCount}
          </p>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
          <span className="text-[10px] font-bold text-slate-400 uppercase">İsabet</span>
          <p className="text-base font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
            %{successRate}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80">
        <span className="flex items-center gap-1">
          <Award size={13} strokeWidth={1.75} className="text-slate-400" /> Toplam {totalQuestions} Soru
        </span>
        <span>{totalTimeMinutes} dk çalışma</span>
      </div>
    </div>
  );
}