"use client";

import React from "react";
import Link from "next/link";
import { LucideIcon, ArrowRight } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: React.ReactNode;
  description: React.ReactNode;
  actionHref?: string;
  actionLabel?: string;
  actionOnClick?: () => void;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionHref,
  actionLabel,
  actionOnClick,
  className = "",
}: EmptyStateProps) {
  const hasAction = actionLabel && (actionHref || actionOnClick);

  return (
    <div
      className={`
        flex
        flex-col
        items-center
        justify-center
        min-h-[320px]
        px-4
        text-center
        ${className}
      `}
    >
      <Icon className="mb-4 h-6 w-6 shrink-0 text-slate-400" strokeWidth={1.5} />

      {/* Başlık */}
      <h2
        className="
          text-xl
          font-bold
          tracking-tight
          text-slate-900 dark:text-white
        "
      >
        {title}
      </h2>

      {/* Açıklama */}
      <p
        className="
          mt-2
          max-w-sm
          text-sm
          leading-relaxed
          text-slate-500 dark:text-slate-400
        "
      >
        {description}
      </p>

      {/* İsteğe Bağlı Aksiyon (Link veya Buton) */}
      {hasAction && (
        <div className="mt-6">
          {actionHref ? (
            <Link
              href={actionHref}
              className="
                inline-flex
                h-11
                items-center
                justify-center
                gap-2
                px-5
                rounded-xl
                bg-[var(--ts-brand)]
                hover:bg-[var(--ts-brand-pressed)]
                text-[#0F1117]
                font-bold
                text-xs
                tracking-wide
                transition
                shadow-sm
                active:scale-[0.98]
              "
            >
              <span>{actionLabel}</span>
              <ArrowRight size={14} />
            </Link>
          ) : (
            <button
              type="button"
              onClick={actionOnClick}
              className="
                inline-flex
                h-11
                items-center
                justify-center
                gap-2
                px-5
                rounded-xl
                bg-[var(--ts-brand)]
                hover:bg-[var(--ts-brand-pressed)]
                text-[#0F1117]
                font-bold
                text-xs
                tracking-wide
                transition
                shadow-sm
                active:scale-[0.98]
              "
            >
              <span>{actionLabel}</span>
              <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}