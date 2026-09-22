"use client";

import React, { useState } from "react";
import { TrendingUp, Award } from "lucide-react";

export interface ExamDataPoint {
  id?: string;
  title: string;
  date: string;
  net: number;
  x?: number;
  y?: number;
}

interface NetChartProps {
  data?: ExamDataPoint[];
}

export default function NetChart({ data = [] }: NetChartProps) {
  const [hoveredPoint, setHoveredPoint] = useState<ExamDataPoint | null>(null);

  const chartData = data.length > 0 ? data : [
    { title: "Deneme 1", date: "10 Şub", net: 64.5 },
    { title: "Deneme 2", date: "17 Şub", net: 68.0 },
    { title: "Deneme 3", date: "24 Şub", net: 71.25 },
    { title: "Deneme 4", date: "02 Mar", net: 69.5 },
    { title: "Deneme 5", date: "09 Mar", net: 76.0 },
    { title: "Deneme 6", date: "16 Mar", net: 81.75 },
    { title: "Deneme 7", date: "23 Mar", net: 84.5 },
  ];

  const maxNet = Math.max(...chartData.map((d) => d.net), 100);
  const minNet = Math.max(0, Math.min(...chartData.map((d) => d.net)) - 10);
  const range = maxNet - minNet || 1;

  const points: ExamDataPoint[] = chartData.map((d, index) => {
    const x = (index / (chartData.length - 1 || 1)) * 100;
    const y = 100 - ((d.net - minNet) / range) * 80 - 10;
    return { ...d, x, y };
  });

  const pathD = points.reduce((acc, curr, idx) => {
    return idx === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`;
  }, "");

  const areaD = `${pathD} L 100 100 L 0 100 Z`;

  const avgNet = (chartData.reduce((acc, curr) => acc + curr.net, 0) / chartData.length).toFixed(2);
  const peakNet = Math.max(...chartData.map((d) => d.net)).toFixed(2);

  return (
    <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
            Net Gelişim Grafiği
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">Son denemelerdeki net puan seyri</p>
        </div>

        <div className="flex items-center gap-4 text-xs font-semibold">
          <div className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
            <span>Ortalama: <strong className="text-white">{avgNet}</strong></span>
          </div>
          <div className="flex items-center gap-1.5 text-emerald-400">
            <Award className="w-4 h-4" />
            <span>Zirve: <strong>{peakNet}</strong></span>
          </div>
        </div>
      </div>

      <div className="relative w-full h-56 pt-4 pb-6">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id="netGradient" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          <line x1="0" y1="20" x2="100" y2="20" stroke="#334155" strokeDasharray="2 2" strokeWidth="0.5" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="#334155" strokeDasharray="2 2" strokeWidth="0.5" />
          <line x1="0" y1="80" x2="100" y2="80" stroke="#334155" strokeDasharray="2 2" strokeWidth="0.5" />

          <path d={areaD} fill="url(#netGradient)" />
          <path d={pathD} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

          {points.map((p, idx) => (
            <circle
              key={idx}
              cx={p.x}
              cy={p.y}
              r={hoveredPoint?.title === p.title ? 4 : 2.5}
              className="fill-emerald-400 stroke-slate-950 stroke-2 cursor-pointer transition-all duration-150"
              onMouseEnter={() => setHoveredPoint(p)}
              onMouseLeave={() => setHoveredPoint(null)}
            />
          ))}
        </svg>

        {hoveredPoint && typeof hoveredPoint.x === "number" && (
          <div
            className="absolute -top-3 transform -translate-x-1/2 bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-lg shadow-xl text-center pointer-events-none transition-all z-10"
            style={{ left: `${hoveredPoint.x}%` }}
          >
            <span className="text-[10px] text-slate-400 block font-medium">
              {hoveredPoint.title} ({hoveredPoint.date})
            </span>
            <span className="text-xs font-bold text-emerald-400">{hoveredPoint.net} Net</span>
          </div>
        )}
      </div>

      <div className="flex justify-between text-[11px] font-medium text-slate-500 border-t border-slate-800/80 pt-3">
        {chartData.map((d, i) => (
          <span key={i} className="truncate max-w-[50px] text-center">
            {d.date}
          </span>
        ))}
      </div>
    </div>
  );
}