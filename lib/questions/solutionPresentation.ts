import { joinBrokenNameLines, normalizeLegacySymbols, parseStructuredParagraph } from "@/lib/questions/presentation";

export type SolutionBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "numbered"; items: { number: number; text: string }[] }
  | { kind: "heading"; level: 2 | 3; text: string }
  | { kind: "options"; items: { letter: string; text: string }[] }
  | { kind: "answer"; text: string }
  | { kind: "fragment"; text: string }
  | { kind: "divider" };

/** Discard only standalone marks at the start; a mark with text is content. */
function removeLeadingEmptyListMarks(value: string): string {
  return value.replace(/^(?:[ \t]*[-•][ \t]*(?:\n+|$))+/u, "").trim();
}

/** Recognizes a small, explicit subset of legacy formatting. No HTML is run. */
export function normalizeSolutionPresentation(raw: string): SolutionBlock[] {
  let text = joinBrokenNameLines(normalizeLegacySymbols(String(raw ?? "")).replace(/\r\n?/g, "\n"))
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\u00a0/g, " ")
    .trim();
  if (!text) return [];

  // Remove only empty leading list marks. A mark carrying text remains a list.
  text = removeLeadingEmptyListMarks(text);
  if (!text) return [];

  // Some legacy explanations start with a cropped question, repeated options,
  // and an answer key before the actual "Açıklama:". Hide only this *complete*
  // duplicated preamble. The stored data remains untouched.
  const label = /(?:^|\n)[ \t]*Açıklama[ \t]*:[ \t]*/giu.exec(text);
  if (label) {
    const preamble = text.slice(0, label.index);
    const options = [...preamble.matchAll(/^[ \t]*[A-E]\)[ \t]+/gm)];
    if (options.length >= 2 && (options[0].index ?? Infinity) < 40 &&
        /(?:^|\n)[ \t]*Doğru[ \t]+Cevap[ \t]*:/iu.test(preamble)) {
      text = text.slice(label.index + label[0].length).trim();
    }
  }
  text = text.replace(/^Açıklama[ \t]*:[ \t]*/iu, "").trim();
  // The label can be followed by another orphaned import marker.
  text = removeLeadingEmptyListMarks(text);
  if (!text) return [];

  const result: SolutionBlock[] = [];
  const buffer: string[] = [];
  const optionItems: { letter: string; text: string }[] = [];
  const flushOptions = () => {
    if (optionItems.length) result.push({ kind: "options", items: optionItems.splice(0) });
  };
  const flush = () => {
    const content = buffer.join("\n").trim();
    buffer.length = 0;
    if (!content) return;
    for (const paragraph of content.split(/\n\n+/)) {
      for (const block of parseStructuredParagraph(paragraph)) {
        if (block.kind === "paragraph") result.push(block);
        else if (block.kind === "bullets") result.push({ kind: "list", items: block.items });
        else if (block.kind === "scenarios") result.push({
          kind: "list", items: block.items.map((item) => `${item.label}: ${item.text}`),
        });
        else result.push(block);
      }
    }
  };

  const lines = text.split("\n");
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    const trimmed = line.trim();
    const option = trimmed.match(/^([A-E])\)\s*(.+)$/u);
    if (option) {
      flush();
      optionItems.push({ letter: option[1], text: option[2].trim() });
      continue;
    }
    if (optionItems.length && !trimmed) continue;
    flushOptions();

    const answer = trimmed.match(/^Doğru\s+Cevap\s*:\s*(.*)$/iu);
    if (answer) {
      flush();
      result.push({ kind: "answer", text: answer[1].trim() });
      continue;
    }
    const explanationLabel = trimmed.match(/^Açıklama\s*:\s*(.*)$/iu);
    if (explanationLabel) {
      flush();
      result.push({ kind: "heading", level: 3, text: "Açıklama" });
      if (explanationLabel[1].trim()) buffer.push(explanationLabel[1].trim());
      continue;
    }
    // A cropped question tail cannot be repaired from presentation alone.
    // Keep it visible but explicitly distinguish it from the explanation.
    const nextNonempty = lines.slice(lineIndex + 1).find((candidate) => candidate.trim());
    if (!result.length && !buffer.some((item) => item.trim()) &&
        /^\S{1,16}\?$/u.test(trimmed) && /^[A-E]\)\s/u.test(nextNonempty?.trim() ?? "")) {
      result.push({ kind: "fragment", text: trimmed });
      continue;
    }
    const heading = trimmed.match(/^(#{2,3})\s*(.*)$/u);
    if (heading) {
      flush();
      if (heading[2].trim()) result.push({ kind: "heading", level: heading[1].length as 2 | 3, text: heading[2].trim() });
      continue; // Discard isolated empty headings such as "###".
    }
    if (/^(?:-{3,}|\*{3,})$/u.test(trimmed)) {
      flush();
      if (result.length && result[result.length - 1].kind !== "divider") result.push({ kind: "divider" });
      continue;
    }
    buffer.push(line);
  }
  flushOptions();
  flush();
  // Never leave a dangling horizontal rule after empty legacy headings.
  while (result[result.length - 1]?.kind === "divider") result.pop();
  return result;
}
