"use client";

import React from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "md" | "lg";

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
  md: "min-h-12 rounded-xl px-4 text-sm",
  lg: "min-h-12 rounded-xl px-5 text-[15px]",
};

export default function Button({
  className = "",
  variant = "primary",
  size = "md",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    />
  );
}
