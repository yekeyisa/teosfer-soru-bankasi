"use client";

import React from "react";
import { LucideIcon, Sparkles } from "lucide-react";

interface FeaturePreviewProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  badgeText?: string;
  className?: string;
}

export function FeaturePreview({
  title,
  description,
  icon: Icon = Sparkles,
  badgeText = "Çok Yakında",
  className = "",
}: FeaturePreviewProps) {
  return (
    <div
      className={`
        min-h-[360px]
        flex
        items-center
        justify-center
        px-4
        ${className}
      `}
    >
      <div className="w-full max-w-md text-center">
        {/* İkon Alanı */}
        <div
          className="
            mx-auto
            mb-5
            w-9 h-9 sm:w-10 sm:h-10
            rounded-xl
            bg-slate-100/90 dark:bg-white/[0.05]
            border border-slate-200/70 dark:border-white/10
            flex items-center justify-center
            text-slate-700 dark:text-slate-300
          "
        >
          <Icon size={24} strokeWidth={1.75} />
        </div>

        {/* Başlık */}
        <h1
          className="
            text-2xl sm:text-3xl
            font-black
            tracking-tight
            text-slate-900 dark:text-white
          "
        >
          {title}
        </h1>

        {/* Açıklama */}
        <p
          className="
            mt-3
            max-w-sm
            mx-auto
            text-sm sm:text-base
            leading-relaxed
            text-slate-500 dark:text-slate-400
          "
        >
          {description}
        </p>

        {/* Rozet */}
        <div
          className="
            mt-6
            inline-flex
            items-center
            gap-2
            px-3.5 py-1.5
            rounded-full
            bg-zinc-100 dark:bg-zinc-900
            border border-zinc-200 dark:border-zinc-800
            text-xs
            font-bold
            text-zinc-600 dark:text-zinc-300
          "
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--ts-brand)] animate-pulse" />
          <span>{badgeText}</span>
        </div>
      </div>
    </div>
  );
}