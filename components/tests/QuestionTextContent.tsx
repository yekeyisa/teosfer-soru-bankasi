"use client";

import React from "react";
import { parseQuestionPresentation, parseStructuredParagraph, protectNameBindings } from "@/lib/questions/presentation";

type QuestionTextContentProps = {
  text: string;
  options?: unknown;
  compact?: boolean;
};

// ÖSYM olumsuz ve dikkat çekici kelimeleri altı çizili vurgulayan fonksiyon
function highlightPromptKeywords(text: string) {
  if (!text) return text;
  
  const targetWords = [
    'değildir', 'ulaşılamaz', 'söylenemez', 'yanlıştır', 
    'yoktur', 'çıkarılamaz', 'beklenmez', 'kesinlikle', 
    'en az', 'en çok', 'öncelikle', 'asıl'
  ];

  const regex = new RegExp(`\\b(${targetWords.join('|')})\\b`, 'gi');
  const parts = text.split(regex);

  return parts.map((part, index) => {
    if (targetWords.includes(part.toLowerCase())) {
      return (
        <span key={index} className="underline underline-offset-[3px] decoration-2">
          {part}
        </span>
      );
    }
    return part;
  });
}

function StructuredText({ text, compact = false }: { text: string; compact?: boolean }) {
  const blocks = parseStructuredParagraph(text);
  const size = compact
    ? "text-[16px] leading-[1.72]"
    : "text-[17px] leading-[1.78] sm:text-[18px] sm:leading-[1.8]";
  return (
    <div className={`space-y-3 font-normal tracking-[-0.006em] text-[var(--ts-text)] [overflow-wrap:anywhere] ${size}`}>
      {blocks.map((block, index) => {
        if (block.kind === "bullets") return (
          <ul key={index} className="list-disc space-y-2 pl-6 marker:text-[var(--ts-brand)]">
            {block.items.map((item, itemIndex) => <li key={itemIndex} className="pl-1">{protectNameBindings(item)}</li>)}
          </ul>
        );
        if (block.kind === "numbered") return (
          <ol key={index} className="list-decimal space-y-2 pl-6 marker:font-semibold marker:text-[var(--ts-brand-strong)]">
            {block.items.map((item) => <li key={item.number} value={item.number} className="pl-1">{protectNameBindings(item.text)}</li>)}
          </ol>
        );
        if (block.kind === "scenarios") return (
          <div key={index} className="space-y-3" role="list">
            {block.items.map((item, itemIndex) => (
              <div key={`${item.label}-${itemIndex}`} role="listitem" className="rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 py-3">
                <span className="font-semibold text-[var(--ts-brand-strong)]">{item.label}:</span>{" "}{protectNameBindings(item.text)}
              </div>
            ))}
          </div>
        );
        return <p key={index}>{protectNameBindings(block.text)}</p>;
      })}
    </div>
  );
}

export default function QuestionTextContent({
  text,
  options,
  compact = false,
}: QuestionTextContentProps) {
  const cleanText = text || "Soru bulunamadı.";
  const parsed = parseQuestionPresentation(cleanText, options);
  const hasBody = parsed.intro.length > 0 || parsed.premises.length > 0;

  return (
    <article className="w-full text-[var(--ts-text)]">
      {parsed.intro.length > 0 ? (
        <div className="space-y-3">
          {parsed.intro.map((paragraph, index) => (
            <StructuredText key={`intro-${index}`} text={paragraph} compact={compact} />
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

              <div className="min-w-0 pt-1">
                <StructuredText text={premise.text} compact={compact} />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {parsed.prompt ? (
        <div className={hasBody ? "mt-4" : ""}>
          <p
            className={
              compact
                ? "text-[16px] font-bold leading-[1.65] tracking-[-0.012em] [overflow-wrap:anywhere]"
                : "text-[17px] font-bold leading-[1.68] tracking-[-0.014em] [overflow-wrap:anywhere] sm:text-[18px]"
            }
          >
            {highlightPromptKeywords(protectNameBindings(parsed.prompt))}
          </p>
        </div>
      ) : null}

      {!hasBody && !parsed.prompt ? (
        <StructuredText text={cleanText} compact={compact} />
      ) : null}
    </article>
  );
}