"use client";

import React from "react";
import Link from "next/link";
import { Target, Flag, ArrowRight, Sparkles } from "lucide-react";

interface GoalCardProps {
  currentNet?: number | null;
  targetNet?: number | null;
  examName?: string;
}

export default function GoalCard({
  currentNet = null,
  targetNet = null,
  examName = "DKAB",
}: GoalCardProps) {
  const hasTarget = typeof targetNet === "number" && targetNet > 0;
  const hasCurrent = typeof currentNet === "number";

  const safeCurrentNet = hasCurrent ? Math.max(currentNet, 0) : 0;
  const safeTargetNet = hasTarget ? targetNet : 0;

  const percentage =
    hasTarget && safeTargetNet > 0
      ? Math.min(Math.round((safeCurrentNet / safeTargetNet) * 100), 100)
      : 0;

  const remainingNet = Math.max(safeTargetNet - safeCurrentNet, 0);
  const goalReached = hasTarget && hasCurrent && safeCurrentNet >= safeTargetNet;

  return (
    <div className="rounded-2xl bg-white dark:bg-[#0e131f] border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-sm transition-all duration-200 hover:shadow-md">
      {/* ÜST: Başlık & Durum */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100/90 border border-slate-200/70 dark:bg-white/[0.05] dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
            <Target size={18} strokeWidth={1.75} />
          </div>

          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
              Sınav Hedefi ({examName})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {hasTarget ? "Hedef net durumu" : "Hedef henüz belirlenmedi"}
            </p>
          </div>
        </div>

        {hasTarget && (
          <span className="text-xs font-black text-[#9f8145] dark:text-[#d6b570] shrink-0">
            %{percentage}
          </span>
        )}
      </div>

      {/* İÇERİK: Veri Yoksa Empty State, Varsa Gösterge */}
      {!hasTarget ? (
        <div className="py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          <Sparkles size={18} strokeWidth={1.5} className="mx-auto text-slate-400 mb-1" />
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Hedef net belirlenmedi
          </p>
          <Link
            href="/panel/gelisim/hedef"
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#9f8145] dark:text-[#d6b570] hover:underline"
          >
            <span>{examName} için hedef belirle</span>
            <ArrowRight size={12} />
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <div>
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {hasCurrent ? safeCurrentNet.toFixed(1) : "—"}
              </span>
              <span className="text-xs font-bold text-slate-400 ml-1">Mevcut Net</span>
            </div>

            <div className="text-right">
              <span className="text-sm font-bold text-[#9f8145] dark:text-[#d6b570]">
                {safeTargetNet.toFixed(1)}
              </span>
              <span className="text-xs font-semibold text-slate-400 ml-1">Hedef</span>
            </div>
          </div>

          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                goalReached
                  ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                  : "bg-[#C1A15D]"
              }`}
              style={{ width: `${percentage}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span
              className={`text-[11px] font-semibold flex items-center gap-1 ${
                goalReached
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Flag size={12} strokeWidth={1.75} className="text-slate-500 shrink-0" />
              {goalReached
                ? "Hedefine ulaştın."
                : hasCurrent
                ? `Hedefe: +${remainingNet.toFixed(1)} net`
                : "İlk denemeni çöz ve netini gör"}
            </span>

            <Link
              href="/panel/gelisim/hedef"
              className="text-[11px] font-bold text-[#9f8145] dark:text-[#d6b570] hover:text-[#826936] dark:hover:text-[#e0c184] flex items-center gap-0.5 transition shrink-0"
            >
              <span>Hedefi Düzenle</span>
              <ArrowRight size={12} />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}