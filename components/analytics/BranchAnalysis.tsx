"use client";

import React from "react";
import { BookOpen, CheckCircle, XCircle, MinusCircle } from "lucide-react";

export interface BranchStat {
  name: string;
  correct: number;
  wrong: number;
  empty: number;
  total: number;
  successRate: number;
}

interface BranchAnalysisProps {
  branches?: BranchStat[];
}

export default function BranchAnalysis({ branches = [] }: BranchAnalysisProps) {
  const list = branches.length > 0 ? branches : [
    { name: "Kelam / Akaid", correct: 24, wrong: 4, empty: 2, total: 30, successRate: 80 },
    { name: "Fıkıh / İslam Hukuku", correct: 18, wrong: 6, empty: 6, total: 30, successRate: 60 },
    { name: "Tefsir", correct: 16, wrong: 2, empty: 2, total: 20, successRate: 80 },
    { name: "Hadis", correct: 14, wrong: 3, empty: 3, total: 20, successRate: 70 },
    { name: "Dinler Tarihi", correct: 11, wrong: 7, empty: 2, total: 20, successRate: 55 },
  ];

  return (
    <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-slate-400" strokeWidth={1.75} />
            Branş Başarı Dağılımı
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">Derslere göre soru çözüm ve isabet oranları</p>
        </div>
      </div>

      <div className="space-y-4">
        {list.map((branch, idx) => {
          const rateColor =
            branch.successRate >= 75
              ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
              : branch.successRate >= 50
              ? "text-[#8EB4FF] bg-[#1657C8]/10 border-[#1657C8]/20"
              : "text-rose-400 bg-rose-500/10 border-rose-500/20";

          const barColor =
            branch.successRate >= 75
              ? "bg-emerald-500"
              : branch.successRate >= 50
              ? "bg-[#1657C8]"
              : "bg-rose-500";

          return (
            <div key={idx} className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">{branch.name}</span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${rateColor}`}>
                  %{branch.successRate} Başarı
                </span>
              </div>

              {/* İlerleme Çubuğu */}
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                  style={{ width: `${branch.successRate}%` }}
                />
              </div>

              {/* Soru Detayları */}
              <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1 text-emerald-400 font-medium">
                    <CheckCircle className="w-3.5 h-3.5" strokeWidth={1.75} /> {branch.correct} Doğru
                  </span>
                  <span className="flex items-center gap-1 text-rose-400 font-medium">
                    <XCircle className="w-3.5 h-3.5" strokeWidth={1.75} /> {branch.wrong} Yanlış
                  </span>
                  <span className="flex items-center gap-1 text-slate-500 font-medium">
                    <MinusCircle className="w-3.5 h-3.5" strokeWidth={1.75} /> {branch.empty} Boş
                  </span>
                </div>
                <span className="font-semibold text-slate-300">{branch.total} Soru</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}