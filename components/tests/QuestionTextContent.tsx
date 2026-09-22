"use client";

import { parseQuestionPresentation } from "@/lib/questions/presentation";

type QuestionTextContentProps = {
  text: string;
  options?: unknown;
  compact?: boolean;
};

function normalizeQuestionRawText(raw: string): string {
  if (!raw) return "";

  return raw
    .replace(/\s*([•\-\*])\s*([I|V|X]+\.|\d+\.)/gi, "\n\n$2")
    .replace(/\s*([•\-\*])\s+/g, "\n\n• ")
    .replace(/([^\n])\s+([I|V|X]+\.\s*)/g, "$1\n\n$2")
    .replace(
      /([^\n])\s*(Buna göre[,:\s]|Aşağıdakilerden hangisi|Yukarıdakilerden hangisi)/gi,
      "$1\n\n$2"
    )
    .trim();
}

export default function QuestionTextContent({
  text,
  options,
  compact = false,
}: QuestionTextContentProps) {
  const cleanText = normalizeQuestionRawText(text || "Soru bulunamadı.");
  const parsed = parseQuestionPresentation(cleanText, options);
  const hasBody = parsed.intro.length > 0 || parsed.premises.length > 0;

  return (
    <article className="w-full text-[var(--ts-text)]">
      {parsed.intro.length > 0 ? (
        <div className="space-y-3">
          {parsed.intro.map((paragraph, index) => (
            <p
              key={`intro-${index}`}
              className={[
                "font-normal tracking-[-0.006em] text-[var(--ts-text)]",
                compact
                  ? "text-[16px] leading-[1.72]"
                  : "text-[17px] leading-[1.78] sm:text-[18px] sm:leading-[1.8]",
              ].join(" ")}
            >
              {paragraph}
            </p>
          ))}
        </div>
      ) : null}

      {parsed.premises.length > 0 ? (
        <div
          className={
            parsed.intro.length > 0
              ? "mt-5 space-y-3 border-t border-[var(--ts-border)] pt-5"
              : "space-y-3"
          }
        >
          {parsed.premises.map((premise) => (
            <div
              key={`${premise.numeral}-${premise.text.slice(0, 28)}`}
              className="grid grid-cols-[36px_minmax(0,1fr)] gap-3 py-1"
            >
              <span className="flex h-9 min-w-9 items-center justify-center rounded-lg bg-[var(--ts-brand-soft)] px-1.5 text-[12px] font-extrabold text-[var(--ts-brand-strong)]">
                {premise.numeral}
              </span>

              <p
                className={
                  compact
                    ? "pt-1 text-[16px] font-medium leading-[1.7]"
                    : "pt-1 text-[17px] font-medium leading-[1.76]"
                }
              >
                {premise.text}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {parsed.prompt ? (
        <div className={hasBody ? "mt-2" : ""}>
          <p
            className={
              compact
                ? "text-[16px] font-extrabold leading-[1.58] tracking-[-0.012em]"
                : "text-[17px] font-extrabold leading-[1.62] tracking-[-0.014em] sm:text-[18px]"
            }
          >
            {parsed.prompt}
          </p>
        </div>
      ) : null}

      {!hasBody && !parsed.prompt ? (
        <p className="text-[17px] font-normal leading-[1.78] text-[var(--ts-text)] sm:text-[18px] sm:leading-[1.8]">
          {cleanText}
        </p>
      ) : null}
    </article>
  );
}
