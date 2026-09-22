"use client";

import React from "react";
import { Activity, Clock, Zap, Target } from "lucide-react";

interface PerformanceChartProps {
  solvedQuestions?: number;
  studyTimeHours?: number;
  avgPaceSeconds?: number;
  accuracyRate?: number;
}

export default function PerformanceChart({
  solvedQuestions = 480,
  studyTimeHours = 18.5,
  avgPaceSeconds = 72,
  accuracyRate = 78,
}: PerformanceChartProps) {
  const days = [
    { day: "Pzt", count: 70, target: 80 },
    { day: "Sal", count: 85, target: 80 },
    { day: "Çar", count: 60, target: 80 },
    { day: "Per", count: 95, target: 80 },
    { day: "Cum", count: 75, target: 80 },
    { day: "Cmt", count: 110, target: 100 },
    { day: "Paz", count: 40, target: 60 },
  ];

  const maxVal = Math.max(...days.map((d) => Math.max(d.count, d.target)), 120);

  return (
    <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm space-y-6">
      <div>
        <h3 className="text-lg font-bold text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-slate-400" strokeWidth={1.75} />
          Haftalık Çözüm & Tempo Analizi
        </h3>
        <p className="text-xs text-slate-400 mt-0.5">Günlük soru hedefleri ve gerçekleşen soru sayıları</p>
      </div>

      {/* Mini Metrik Kutuları */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800/80">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Target className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            <span>Toplam Soru</span>
          </div>
          <span className="text-lg font-bold text-white mt-1 block">{solvedQuestions}</span>
        </div>

        <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800/80">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Clock className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            <span>Çalışma Süresi</span>
          </div>
          <span className="text-lg font-bold text-white mt-1 block">{studyTimeHours}s</span>
        </div>

        <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800/80">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Zap className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            <span>Soru Hızı</span>
          </div>
          <span className="text-lg font-bold text-white mt-1 block">{avgPaceSeconds} sn/soru</span>
        </div>

        <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800/80">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Activity className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            <span>Doğruluk</span>
          </div>
          <span className="text-lg font-bold text-white mt-1 block tabular-nums">%{accuracyRate}</span>
        </div>
      </div>

      {/* Sütun Grafiği */}
      <div className="pt-2">
        <div className="flex items-end justify-between gap-2 h-44 border-b border-slate-800/80 pb-2">
          {days.map((item, idx) => {
            const heightPct = Math.round((item.count / maxVal) * 100);
            const isTargetMet = item.count >= item.target;

            return (
              <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                <span className="text-[10px] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity font-semibold">
                  {item.count}
                </span>
                <div className="w-full max-w-[28px] bg-slate-800 rounded-t-lg relative overflow-hidden flex items-end" style={{ height: "100%" }}>
                  <div
                    className={`w-full rounded-t-lg transition-all duration-300 ${
                      isTargetMet ? "bg-[#1657C8] group-hover:bg-[#1048AA]" : "bg-slate-600 group-hover:bg-slate-500"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-medium text-slate-400">{item.day}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}