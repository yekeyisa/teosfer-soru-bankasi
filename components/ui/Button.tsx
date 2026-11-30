"use client";

import React from "react";
import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border border-transparent bg-[var(--ts-brand)] text-white shadow-[0_12px_28px_-20px_rgba(29,78,216,0.72)] hover:bg-[var(--ts-brand-pressed)]",
  secondary:
    "border border-[var(--ts-border-strong)] bg-[var(--ts-surface)] text-[var(--ts-text)] hover:border-[color:var(--ts-brand)] hover:bg-[var(--ts-brand-soft)]",
  ghost:
    "border border-transparent bg-transparent text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)]",
  danger:
    "border border-transparent bg-rose-600 text-white hover:bg-rose-700",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-10 rounded-lg px-3 text-[13px]",
  md: "min-h-12 rounded-xl px-4 text-sm",
  lg: "min-h-12 rounded-xl px-5 text-[15px]",
};

export default function Button({
  className = "",
  variant = "primary",
  size = "md",
  type = "button",
  onClick,
  ...props
}: ButtonProps) {
  const handleClick: React.MouseEventHandler<HTMLButtonElement> = (event) => {
    if (Capacitor.isNativePlatform()) {
      void Haptics.impact({ style: ImpactStyle.Light }).catch((error: unknown) => {
        console.error("Button haptic feedback failed:", error);
      });
    }

    onClick?.(event);
  };

  return (
    <button
      type={type}
      onClick={handleClick}
      className={`inline-flex select-none items-center justify-center gap-2 font-bold transition-[background-color,border-color,box-shadow,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ts-bg)] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    />
  );
}
