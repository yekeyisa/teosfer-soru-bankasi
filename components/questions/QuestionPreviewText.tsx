"use client";

import { parseQuestionPresentation } from "@/lib/questions/presentation";

type QuestionPreviewTextProps = {
  text: string;
  options?: unknown;
  compact?: boolean;
};

export default function QuestionPreviewText({
  text,
  options,
  compact = false,
}: QuestionPreviewTextProps) {
  const parsed = parseQuestionPresentation(
    text || "Soru metni bulunamadı.",
    options
  );

  const intro = parsed.intro[0] ?? "";
  const premise = parsed.premises[0]?.text ?? "";
  const prompt = parsed.prompt ?? "";

  const fallbackClamp = compact ? "line-clamp-3" : "line-clamp-4";
  const introClamp = compact ? "line-clamp-1" : "line-clamp-2";
  const premiseClamp = compact ? "line-clamp-1" : "line-clamp-2";
  const promptClamp = compact ? "line-clamp-2" : "line-clamp-3";
  const spacing = compact ? "space-y-1.5" : "space-y-2.5";

  if (!intro && !premise && !prompt) {
    return (
      <p
        className={[
          fallbackClamp,
          "text-sm font-semibold leading-6 text-[var(--ts-text)]",
        ].join(" ")}
      >
        {text || "Soru metni bulunamadı."}
      </p>
    );
  }

  return (
    <div className={spacing}>
      {intro ? (
        <p
          className={[
            introClamp,
            "text-[13px] font-medium leading-5 text-[var(--ts-text-secondary)]",
          ].join(" ")}
        >
          {intro}
        </p>
      ) : null}

      {premise ? (
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-6 min-w-6 items-center justify-center rounded-md bg-[var(--ts-brand-soft)] px-1 text-[11px] font-black text-[var(--ts-brand-strong)]">
            {parsed.premises[0].numeral}
          </span>

          <p
            className={[
              premiseClamp,
              "min-w-0 flex-1 text-[13px] font-medium leading-5 text-[var(--ts-text-secondary)]",
            ].join(" ")}
          >
            {premise}
          </p>

          {parsed.premises.length > 1 ? (
            <span className="mt-0.5 shrink-0 text-[11px] font-bold text-[var(--ts-muted)]">
              +{parsed.premises.length - 1}
            </span>
          ) : null}
        </div>
      ) : null}

      {prompt ? (
        <p
          className={[
            promptClamp,
            "text-sm font-extrabold leading-6 tracking-[-0.01em] text-[var(--ts-text)]",
          ].join(" ")}
        >
          {prompt}
        </p>
      ) : !intro && premise ? null : (
        <p
          className={[
            promptClamp,
            "text-sm font-extrabold leading-6 tracking-[-0.01em] text-[var(--ts-text)]",
          ].join(" ")}
        >
          {text}
        </p>
      )}
    </div>
  );
}
