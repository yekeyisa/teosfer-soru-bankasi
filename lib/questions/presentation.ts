export type QuestionPremise = {
  numeral: string;
  text: string;
};

export type QuestionPresentation = {
  intro: string[];
  premises: QuestionPremise[];
  prompt: string | null;
  diagnostics: {
    optionRomanReferences: string[];
    missingReferencedPremises: string[];
  };
};

export type DisplayBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "bullets"; items: string[] }
  | { kind: "numbered"; items: { number: number; text: string }[] }
  | { kind: "scenarios"; items: { label: string; text: string }[] };

/** Only known legacy TeX arrow escapes are decoded. Other markup stays text. */
export function normalizeLegacySymbols(value: string): string {
  return value.replace(/\\+\(\s*\\*(?:longrightarrow|rightarrow|→)\s*\\+\)/gu, "→");
}

/** Repair only known title/name line breaks before paragraph segmentation. */
export function joinBrokenNameLines(value: string): string {
  return value
    .replace(/\b(b\.|ibn)[ \t]*\n+[ \t]*(?=\p{L})/giu, "$1 ")
    .replace(/\b(Kral)[ \t]*\n+[ \t]*(?=[IVXLCDM]+\.)/giu, "$1 ")
    .replace(/\b([IVXLCDM]+\.)[ \t]*\n+[ \t]*(?=Mehmed\b|Henry\b)/giu, "$1 ");
}

/** U+00A0 is inserted only for display; persisted question text is untouched. */
export function protectNameBindings(value: string): string {
  return value
    .replace(/\b(b\.|ibn)\s+(?=\p{L})/giu, "$1\u00a0")
    .replace(/\b(Kral)\s+(?=[IVXLCDM]+\.)/giu, "$1\u00a0")
    .replace(/\b([IVXLCDM]+\.)\s+(?=Mehmed\b|Henry\b)/giu, "$1\u00a0");
}

/** An inline list boundary must be outside double quotes. Apostrophes in
 * Turkish names and Arabic transliterations are ordinary characters. */
function outsideQuotes(text: string, position: number): boolean {
  let straight = false;
  let curly = false;
  for (let index = 0; index < position; index++) {
    if (text[index] === '"') straight = !straight;
    else if (text[index] === "“") curly = true;
    else if (text[index] === "”") curly = false;
  }
  return !straight && !curly;
}

/** Keeps all original words; only unambiguous item separators become structure. */
export function parseStructuredParagraph(raw: string): DisplayBlock[] {
  const text = cleanText(raw);
  if (!text) return [];
  const cases = [...text.matchAll(/(?:^|\s)(Vaka)\s+(\d{1,2})\s*:/giu)]
    .filter((match) => outsideQuotes(text, match.index ?? 0));
  if (cases.length >= 2 && cases.every((match, index) => Number(match[2]) === index + 1)) {
    const starts = cases.map((match) => (match.index ?? 0) + match[0].indexOf(match[1]));
    const before = text.slice(0, starts[0]).trim();
    const items = cases.map((match, index) => ({
      label: `${match[1]} ${match[2]}`,
      text: text.slice((match.index ?? 0) + match[0].length, starts[index + 1] ?? text.length).trim(),
    }));
    return [...(before ? [{ kind: "paragraph" as const, text: before }] : []), { kind: "scenarios", items }];
  }
  const prefixedNumbers = [...text.matchAll(/(?:^|\s)-\s*(\d{1,2})\.\s+(?=\p{L})/gu)]
    .filter((match) => outsideQuotes(text, match.index ?? 0));
  if (prefixedNumbers.length >= 2 && prefixedNumbers.every(
    (match, index) => Number(match[1]) === index + 1
  )) {
    const firstStart = (prefixedNumbers[0].index ?? 0) + prefixedNumbers[0][0].indexOf("-");
    const before = text.slice(0, firstStart).trim();
    const items = prefixedNumbers.map((match, index) => ({
      number: Number(match[1]),
      text: text.slice((match.index ?? 0) + match[0].length,
        prefixedNumbers[index + 1]
          ? (prefixedNumbers[index + 1].index ?? 0) + prefixedNumbers[index + 1][0].indexOf("-")
          : text.length).trim(),
    }));
    return [...(before ? [{ kind: "paragraph" as const, text: before }] : []), { kind: "numbered", items }];
  }
  const labelled = [...text.matchAll(/(?:^|\s)(\d{1,2})\.\s+(Örnek|Madde|Durum)\s*:/giu)]
    .filter((match) => outsideQuotes(text, match.index ?? 0));
  const numbered = labelled.length >= 2 ? labelled :
    [...text.matchAll(/(?:^|\s)(\d{1,2})\.[ \t]+(?=\p{L})/gu)]
      .filter((match) => outsideQuotes(text, match.index ?? 0));
  if (numbered.length >= 2 && numbered[0][1] === "1" && numbered.every(
    (match, index) => Number(match[1]) === index + 1
  )) {
    const start = (numbered[0].index ?? 0) + numbered[0][0].indexOf(numbered[0][1]);
    const before = text.slice(0, start).trim();
    const items = numbered.map((match, index) => {
      const itemStart = (match.index ?? 0) + match[0].indexOf(match[1]);
      const next = numbered[index + 1];
      const itemEnd = next ? (next.index ?? 0) + next[0].indexOf(next[1]) : text.length;
      return { number: Number(match[1]), text: text.slice(itemStart + match[1].length + 1, itemEnd).trim() };
    });
    return [...(before ? [{ kind: "paragraph" as const, text: before }] : []), { kind: "numbered", items }];
  }

  const separators = [...text.matchAll(/(?:^|\s)(•|-)(?=\s+\S)/gu)]
    .filter((match) => {
      const start = (match.index ?? 0) + match[0].indexOf(match[1]);
      const next = text.slice(start + 1).trimStart();
      // Arithmetic, numeric ranges and Arabic-script inline expressions are
      // not reliable list boundaries, even within an existing list.
      return outsideQuotes(text, start) &&
        !(match[1] === "-" && (/^\d/u.test(next) || /^\p{Script=Arabic}/u.test(next)));
    })
    .map((match) => ({ start: (match.index ?? 0) + match[0].indexOf(match[1]), symbol: match[1] }));
  const first = separators[0];
  if (!first) return [{ kind: "paragraph", text: text.replace(/\s*\n\s*/g, " ") }];
  const prefix = text.slice(0, first.start);
  const before = prefix.trim();
  // A spaced hyphen in running prose is not automatically a list marker.
  if (first.symbol === "-" && before && !/[:;.!?]\s*$/u.test(before) && !/\n[ \t]*$/u.test(prefix)) {
    return [{ kind: "paragraph", text: text.replace(/\s*\n\s*/g, " ") }];
  }
  const items = separators.map((separator, index) =>
    text.slice(separator.start + 1, separators[index + 1]?.start ?? text.length)
      .replace(/\s*\n\s*/g, " ").trim()
  ).filter(Boolean);
  if (!items.length) return [{ kind: "paragraph", text }];
  return [...(before ? [{ kind: "paragraph" as const, text: before }] : []), { kind: "bullets", items }];
}

const ROMAN_ORDER = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"] as const;
const ROMAN_INDEX = new Map<string, number>(ROMAN_ORDER.map((value, index) => [value, index]));
const ROMAN_MARKER = /^[ \t]*(VIII|VII|VI|IV|III|II|IX|X|V|I)\.[ \t]+([^\n]*)/gm;
const ROMAN_REFERENCE = /\b(VIII|VII|VI|IV|III|II|IX|X|V|I)\b/g;

const QUESTION_CUE = /(?:ne ad verilir|hangisidir|hangileridir|hangisiyle|hangisi|hangileri|kimdir|kimlerdir|kaç|hangi|nedir|nelerdir|nasıldır|nerededir|neresidir|doğrudur|yanlıştır|değildir|verilebilir|verilemez|söylenebilir|söylenemez|ulaşılabilir|ulaşılamaz|çıkarılabilir|çıkarılamaz|ifade eder|ifade etmez|örtüşmektedir|örtüşür|uygundur|uygun değildir|ilgilidir|ilgili değildir)/i;
const QUESTION_START = /^(?:buna göre|buna dayanarak|bu durumda|bu bilgiler(?:e göre|den hareketle)?|bu açıklamalar(?:a göre)?|bu parça(?:ya göre)?|bu metin(?:e göre)?|bu karşılaştırma(?:ya göre)?|bu yargılar(?:dan|a göre)?|bu değerlendirmeler(?:den|e göre)?|bu özellikler(?:e göre|den hareketle)?|bu ifadeler(?:e göre|den hareketle)?|bu öncüller(?:e göre|den hareketle)?|bu veriler(?:e göre|den hareketle)?|bu bulgular(?:a göre|dan hareketle)?|aşağıdakilerden|aşağıdaki|yukarıdakilerden|yukarıdaki|hangisi|hangileri|hangi|kaç)(?=\s|[?.!,;:]|$)/i;

function cleanText(value: string) {
  return joinBrokenNameLines(normalizeLegacySymbols(String(value ?? "")).replace(/\r\n?/g, "\n"))
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanSegment(value: string) {
  return value
    .replace(/^\s*•\s*/g, "")
    .replace(/\s*•\s*$/g, "")
    .trim();
}

function optionTexts(options: unknown): string[] {
  if (!options) return [];

  if (Array.isArray(options)) {
    return options
      .map((value) => {
        if (typeof value === "string" || typeof value === "number") return String(value);
        if (!value || typeof value !== "object") return "";
        const item = value as { text?: unknown; value?: unknown; label?: unknown };
        return String(item.text ?? item.value ?? item.label ?? "");
      })
      .map(cleanSegment)
      .filter(Boolean);
  }

  if (typeof options === "object") {
    return Object.values(options as Record<string, unknown>)
      .map((value) => {
        if (typeof value === "string" || typeof value === "number") return String(value);
        if (!value || typeof value !== "object") return "";
        const item = value as { text?: unknown; value?: unknown; label?: unknown };
        return String(item.text ?? item.value ?? item.label ?? "");
      })
      .map(cleanSegment)
      .filter(Boolean);
  }

  return [];
}

function extractOptionRomanReferences(options: unknown) {
  const seen = new Set<string>();

  for (const text of optionTexts(options)) {
    for (const match of text.matchAll(ROMAN_REFERENCE)) {
      if (ROMAN_INDEX.has(match[1])) seen.add(match[1]);
    }
  }

  return [...seen].sort((a, b) => (ROMAN_INDEX.get(a) ?? 99) - (ROMAN_INDEX.get(b) ?? 99));
}

function isProtectedPeriodBoundary(
  text: string,
  periodIndex: number
) {
  const before = text.slice(0, periodIndex + 1);

  if (
    /\b(?:Hz|Dr|Prof|Doç|Yrd|Sn|St|Bkz|vb|vd|vs|örn|No|md|s|b|MÖ|MS|[IVXLCDM]+)\.$/iu.test(
      before
    )
  ) {
    return true;
  }

  if (/(?:M\.Ö|M\.S)\.$/iu.test(before)) {
    return true;
  }

  if (/\b\d+\.$/u.test(before)) {
    return true;
  }

  return false;
}

function splitIntoSafeSentences(value: string) {
  const sentences: string[] = [];
  let start = 0;
  const boundaryRegex = /[.!?]\s+(?=[A-ZÇĞİÖŞÜ0-9])/gu;

  for (const match of value.matchAll(boundaryRegex)) {
    const boundaryIndex = match.index ?? 0;
    const punctuation = value[boundaryIndex];

    if (
      punctuation === "." &&
      isProtectedPeriodBoundary(value, boundaryIndex)
    ) {
      continue;
    }

    const end = boundaryIndex + 1;
    const sentence = cleanSegment(value.slice(start, end));
    if (sentence) sentences.push(sentence);
    start = boundaryIndex + match[0].length;
  }

  const tail = cleanSegment(value.slice(start));
  if (tail) sentences.push(tail);

  return sentences;
}

function toReadableParagraphs(value: string) {
  const explicit = value
    .replace(/([^\n])\n(?!\n|•\s)/g, "$1 ")
    .split(/\n+/)
    .map(cleanSegment)
    .filter((item) => item && item !== "•");

  if (explicit.length > 1 || (explicit[0]?.length ?? 0) < 340) return explicit;

  const sentences = splitIntoSafeSentences(explicit[0]);

  if (sentences.length < 2) return explicit;

  const paragraphs: string[] = [];
  let buffer = "";

  for (const sentence of sentences) {
    const next = buffer ? `${buffer} ${sentence}` : sentence;
    if (buffer && next.length > 300) {
      paragraphs.push(buffer);
      buffer = sentence;
    } else {
      buffer = next;
    }
  }

  if (buffer) paragraphs.push(buffer);
  return paragraphs;
}

function looksLikeQuestion(value: string) {
  const text = cleanSegment(value);
  return text.endsWith("?") && QUESTION_CUE.test(text);
}

function looksLikePromptOnly(value: string) {
  const text = cleanSegment(value);
  if (!looksLikeQuestion(text)) return false;

  if (QUESTION_START.test(text)) return true;

  const firstCue = text.search(QUESTION_CUE);
  const firstSentenceBreak = text.search(/[.!;:]\s+/);

  return firstCue >= 0 && (firstSentenceBreak < 0 || firstCue < firstSentenceBreak);
}

/**
 * Split the explanatory/context part of a question from its actual prompt.
 * When the boundary is ambiguous, retain the text as ordinary body copy.
 */
function splitPromptTail(value: string): { body: string; prompt: string | null } {
  const text = cleanSegment(value);
  if (!looksLikeQuestion(text)) return { body: text, prompt: null };

  // Direct definition questions carry their context before the final request.
  // Emphasize only that request, e.g. "... ne ad verilir?".
  const definitionPrompt = text.match(/\s+(ne ad verilir\?)$/iu);
  if (definitionPrompt?.[1]) {
    const body = cleanSegment(text.slice(0, -definitionPrompt[1].length));
    if (body) return { body, prompt: definitionPrompt[1] };
  }

  const paragraphs = text.split(/\n\n+/);
  const finalParagraph = paragraphs[paragraphs.length - 1].trim();
  if (paragraphs.length > 1 && finalParagraph.endsWith("?") && QUESTION_CUE.test(finalParagraph)) {
    return { body: paragraphs.slice(0, -1).join("\n\n"), prompt: finalParagraph };
  }

  // A direct question that already starts with an established question cue is
  // itself the prompt. Do not split it later at incidental punctuation.
  if (QUESTION_START.test(text)) {
    // An explicit starter is sufficient only when this is one question,
    // not a quoted passage followed by another question.
    return text.includes("\n") || splitIntoSafeSentences(text).length > 1
      ? { body: text, prompt: null }
      : { body: "", prompt: text };
  }

  // Prefer explicit lexical prompt starters before sentence punctuation.
  // This is the safest path for single-sentence ÖSYM-style stems such as:
  // "... ilgili aşağıdaki yaklaşımlardan hangisi ...?"
  const promptPatterns = [
    /\s+(Buna göre[\s\S]*\?)$/i,
    /\s+(Buna dayanarak[\s\S]*\?)$/i,
    /\s+(Bu durumda[\s\S]*\?)$/i,
    /\s+(Bu bilgiler(?:e göre|den hareketle| ışığında)?[\s\S]*\?)$/i,
    /\s+(Bu açıklamalar(?:a göre)?[\s\S]*\?)$/i,
    /\s+(Bu parça(?:ya göre)?[\s\S]*\?)$/i,
    /\s+(Bu metin(?:e göre)?[\s\S]*\?)$/i,
    /\s+(Aşağıdakilerden[\s\S]*\?)$/i,
    /\s+(Aşağıdaki[\s\S]*\?)$/i,
    /\s+(Yukarıdakilerden[\s\S]*\?)$/i,
    /\s+(Yukarıdaki[\s\S]*\?)$/i,
    /\s+((?:Hangisine|Hangisinde|Hangisinden|Hangisiyle|Hangisi|Hangileri|Hangi|Kaç|Kimdir|Nedir)[\s\S]*\?)$/i,
  ];

  for (const pattern of promptPatterns) {
    const match = text.match(pattern);
    if (!match?.[1]) continue;

    const prompt = cleanSegment(match[1]);
    const start = text.length - match[1].length;
    const body = cleanSegment(text.slice(0, start));

    if (body && looksLikeQuestion(prompt)) {
      return { body, prompt };
    }
  }

  const boundaries: Array<{ start: number; separator: string }> = [];
  const boundaryRegex = /(?:[.!;:]\s+|\n+)/g;

  for (const match of text.matchAll(boundaryRegex)) {
    const separatorStart = match.index ?? 0;

    if (
      match[0].startsWith(".") &&
      isProtectedPeriodBoundary(text, separatorStart)
    ) {
      continue;
    }

    boundaries.push({
      start: separatorStart + match[0].length,
      separator: match[0],
    });
  }

  // Prefer the latest complete sentence/clause that is independently a
  // question, but only after abbreviation-safe boundaries have been built.
  for (let index = boundaries.length - 1; index >= 0; index -= 1) {
    const { start } = boundaries[index];
    const candidate = cleanSegment(text.slice(start));
    const body = cleanSegment(text.slice(0, start));

    if (body && candidate && looksLikeQuestion(candidate)) {
      return { body, prompt: candidate };
    }
  }

  // No safe boundary could be proven. Preserve the full question rather than
  // inventing a split that could change meaning.
  // Without a proven boundary, do not bold an entire long passage.
  return { body: text, prompt: null };
}

type Marker = {
  numeral: string;
  markerStart: number;
  contentStart: number;
};

function findAscendingMarkers(text: string) {
  const candidates: Marker[] = [];

  for (const match of text.matchAll(ROMAN_MARKER)) {
    const numeral = match[1];
    const remainder = match[2].trim();
    if (/^(?:ve\b|yüzyıl|yy\.?\b|asır\b|İdrîs\b|Idris\b|Elizabeth\b|Henry\b)/iu.test(remainder)) continue;
    candidates.push({
      numeral,
      markerStart: match.index ?? 0,
      contentStart: (match.index ?? 0) + match[0].length - match[2].length,
    });
  }

  const firstI = candidates.findIndex((candidate) => candidate.numeral === "I");
  if (firstI < 0) return { markers: [] as Marker[], tailStart: null as number | null };

  const markers: Marker[] = [];
  let expected = 0;
  let tailStart: number | null = null;

  for (let index = firstI; index < candidates.length; index += 1) {
    const candidate = candidates[index];
    if (candidate.numeral === ROMAN_ORDER[expected]) {
      markers.push(candidate);
      expected += 1;
      continue;
    }

    if (markers.length >= 2) {
      tailStart = candidate.markerStart;
      break;
    }
  }

  // Inconsistent numbering must be rendered as ordinary text rather than
  // grouping a subsequent premise into the previous badge.
  if (markers.length !== candidates.length || markers.length < 2) {
    return { markers: [] as Marker[], tailStart: null as number | null };
  }
  return { markers, tailStart };
}

export function parseQuestionPresentation(rawText: string, options?: unknown): QuestionPresentation {
  const text = cleanText(rawText || "Soru bulunamadı.");
  const optionRomanReferences = extractOptionRomanReferences(options);
  const { markers, tailStart } = findAscendingMarkers(text);

  if (markers.length < 2) {
    const split = splitPromptTail(text);
    return {
      intro: split.body ? toReadableParagraphs(split.body) : [],
      premises: [],
      prompt: split.prompt,
      diagnostics: {
        optionRomanReferences,
        missingReferencedPremises: optionRomanReferences,
      },
    };
  }

  const introText = cleanSegment(text.slice(0, markers[0].markerStart));
  const premises: QuestionPremise[] = [];
  let prompt: string | null = null;

  for (let index = 0; index < markers.length; index += 1) {
    const marker = markers[index];
    const isLast = index === markers.length - 1;
    const contentEnd = !isLast
      ? markers[index + 1].markerStart
      : (tailStart ?? text.length);

    let content = cleanSegment(text.slice(marker.contentStart, contentEnd));

    if (isLast) {
      const trailing = tailStart !== null ? cleanSegment(text.slice(tailStart)) : "";
      const split = splitPromptTail(content);

      if (split.prompt) {
        content = split.body;
        prompt = cleanSegment(`${split.prompt}${trailing ? ` ${trailing}` : ""}`);
      } else if (trailing) {
        // The tail can contain references such as "III. kategori" / "II. kategori"
        // inside the final question. Recombine first, then try one final safe split.
        const combined = cleanSegment(`${content} ${trailing}`);
        const combinedSplit = splitPromptTail(combined);
        if (combinedSplit.prompt) {
          content = combinedSplit.body;
          prompt = combinedSplit.prompt;
        } else {
          content = combined;
        }
      }

      // Imported data occasionally labels the actual prompt as the next Roman
      // numeral (e.g. "V. ... kaç tanesi ...?"). Treat it as prompt only when
      // the entire segment is unmistakably interrogative. Never do this for a
      // declarative premise followed by a question; that premise must survive.
      if (!prompt && looksLikePromptOnly(content)) {
        const optionMax = optionRomanReferences.reduce(
          (max, numeral) => Math.max(max, ROMAN_INDEX.get(numeral) ?? -1),
          -1
        );
        const markerIndex = ROMAN_INDEX.get(marker.numeral) ?? -1;
        const previousPremisesAreEnough = premises.length >= 2 && (optionMax < 0 || markerIndex > optionMax);

        if (previousPremisesAreEnough) {
          prompt = content;
          content = "";
        }
      }
    }

    if (content) premises.push({ numeral: marker.numeral, text: content });
  }

  // If there is trailing prose after the final accepted premise and it was not
  // safely recognized as a prompt, preserve it rather than silently dropping it.
  if (!prompt && tailStart !== null) {
    const trailing = cleanSegment(text.slice(tailStart));
    if (trailing) {
      if (looksLikeQuestion(trailing)) prompt = trailing;
      else if (premises.length > 0) {
        premises[premises.length - 1] = {
          ...premises[premises.length - 1],
          text: cleanSegment(`${premises[premises.length - 1].text} ${trailing}`),
        };
      }
    }
  }

  const premiseSet = new Set(premises.map((premise) => premise.numeral));
  const missingReferencedPremises = optionRomanReferences.filter((numeral) => !premiseSet.has(numeral));

  return {
    intro: introText ? toReadableParagraphs(introText) : [],
    premises,
    prompt,
    diagnostics: {
      optionRomanReferences,
      missingReferencedPremises,
    },
  };
}
