import { normalizeSolutionPresentation } from "@/lib/questions/solutionPresentation";
import { normalizeLegacySymbols, protectNameBindings } from "@/lib/questions/presentation";

type Props = {
  text: string;
  className?: string;
};

function displayText(value: string) {
  return protectNameBindings(normalizeLegacySymbols(value));
}

function ItemText({ text }: { text: string }) {
  const title = text.match(/^([^:\n]{1,55}:)\s+([\s\S]+)$/u);
  if (!title) return <>{displayText(text)}</>;
  return <><span className="font-semibold text-[var(--ts-text)]">{displayText(title[1])}</span>{" "}{displayText(title[2])}</>;
}

/** Displays trusted structure without interpreting arbitrary HTML from the database. */
export default function SolutionTextContent({ text, className = "" }: Props) {
  const blocks = normalizeSolutionPresentation(text).filter((block, index) => {
    // An imported standalone marker before the first content block is not prose.
    if (index === 0 && (block.kind === "paragraph" || block.kind === "fragment")) {
      return !/^[•-]$/u.test(block.text.trim());
    }
    return true;
  });
  return (
    <div className={`space-y-3 text-sm font-medium leading-6 text-[var(--ts-text-secondary)] ${className}`}>
      {blocks.map((block, index) => {
        if (block.kind === "list") return (
          <ul key={index} className="list-disc space-y-2 pl-5 marker:text-[var(--ts-brand)]">
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex} className="pl-1 [overflow-wrap:anywhere]"><ItemText text={item} /></li>
            ))}
          </ul>
        );
        if (block.kind === "numbered") return (
          <ol key={index} className="list-decimal space-y-2 pl-5 marker:font-semibold marker:text-[var(--ts-brand)]">
            {block.items.map((item) => <li key={item.number} value={item.number} className="pl-1 [overflow-wrap:anywhere]"><ItemText text={item.text} /></li>)}
          </ol>
        );
        if (block.kind === "heading") return block.level === 2 ? (
          <h3 key={index} className="pt-1 text-base font-bold leading-6 text-[var(--ts-text)] [overflow-wrap:anywhere]">{displayText(block.text)}</h3>
        ) : (
          <h4 key={index} className="pt-1 text-sm font-semibold leading-6 text-[var(--ts-text)] [overflow-wrap:anywhere]">{displayText(block.text)}</h4>
        );
        if (block.kind === "options") return (
          <div key={index} className="space-y-2" aria-label="Açıklamada kayıtlı seçenekler">
            {block.items.map((item, itemIndex) => (
              <div key={`${item.letter}-${itemIndex}`} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2 [overflow-wrap:anywhere]">
                <span className="font-semibold text-[var(--ts-brand-strong)]">{item.letter})</span>
                <span>{displayText(item.text)}</span>
              </div>
            ))}
          </div>
        );
        if (block.kind === "answer") return (
          <p key={index} className="rounded-lg bg-[var(--ts-brand-soft)] px-3 py-2 text-[var(--ts-brand-strong)] [overflow-wrap:anywhere]">
            <span className="font-semibold">Kayıtlı açıklamadaki cevap:</span> {displayText(block.text || "Belirtilmemiş")}
          </p>
        );
        if (block.kind === "fragment") return (
          <p key={index} className="text-xs text-[var(--ts-muted)] [overflow-wrap:anywhere]">
            <span className="font-semibold">Kaynak metinden kalan parça:</span> {displayText(block.text)}
          </p>
        );
        if (block.kind === "divider") return <hr key={index} className="border-0 border-t border-[var(--ts-border)]" />;
        return <p key={index} className="[overflow-wrap:anywhere]">{displayText(block.text)}</p>;
      })}
    </div>
  );
}
