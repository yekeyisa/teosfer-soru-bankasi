import React from "react";

type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  elevated?: boolean;
};

export default function Card({ className = "", elevated = false, ...props }: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] transition-[border-color,box-shadow] duration-200 ${
        elevated ? "shadow-[var(--ts-shadow)]" : ""
      } ${className}`}
      {...props}
    />
  );
}
