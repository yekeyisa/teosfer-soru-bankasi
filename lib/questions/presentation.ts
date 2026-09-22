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

const ROMAN_ORDER = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"] as const;
const ROMAN_INDEX = new Map<string, number>(ROMAN_ORDER.map((value, index) => [value, index]));
const ROMAN_MARKER = /(^|[\s:;])(VIII|VII|VI|IV|III|II|IX|X|V|I)\.\s+/g;
const ROMAN_REFERENCE = /\b(VIII|VII|VI|IV|III|II|IX|X|V|I)\b/g;

const QUESTION_CUE = /(?:hangisidir|hangileridir|hangisiyle|hangisi|hangileri|kimdir|kimlerdir|kaç|hangi|nedir|nelerdir|nasıldır|nerededir|neresidir|doğrudur|yanlıştır|değildir|verilebilir|verilemez|söylenebilir|söylenemez|ulaşılabilir|ulaşılamaz|çıkarılabilir|çıkarılamaz|ifade eder|ifade etmez|örtüşmektedir|örtüşür|uygundur|uygun değildir|ilgilidir|ilgili değildir)/i;
const QUESTION_START = /^(?:buna göre|buna dayanarak|bu durumda|bu bilgiler(?:e göre|den hareketle)?|bu açıklamalar(?:a göre)?|bu parça(?:ya göre)?|bu metin(?:e göre)?|bu karşılaştırma(?:ya göre)?|bu yargılar(?:dan|a göre)?|bu değerlendirmeler(?:den|e göre)?|bu özellikler(?:e göre|den hareketle)?|bu ifadeler(?:e göre|den hareketle)?|bu öncüller(?:e göre|den hareketle)?|bu veriler(?:e göre|den hareketle)?|bu bulgular(?:a göre|dan hareketle)?|aşağıdakilerden|aşağıdaki|yukarıdakilerden|yukarıdaki|hangisi|hangileri|hangi|kaç)(?=\s|[?.!,;:]|$)/i;

function cleanText(value: string) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*•\s*/g, "\n• ")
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
    /\b(?:Hz|Dr|Prof|Doç|Yrd|Sn|St|Bkz|vb|vd|vs|örn|No|md|s|MÖ|MS)\.$/iu.test(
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
 * Split a final premise body from a trailing question prompt without ever
 * discarding the premise. If no safe split can be proven and the whole value
 * is itself a coherent question, keep the full sentence together as prompt.
 */
function findCommaBoundariesOutsideQuotes(value: string) {
  const positions: number[] = [];
  let straightDoubleOpen = false;
  let curlyDoubleOpen = false;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];

    if (char === '"') {
      straightDoubleOpen = !straightDoubleOpen;
      continue;
    }

    if (char === "“") {
      curlyDoubleOpen = true;
      continue;
    }

    if (char === "”") {
      curlyDoubleOpen = false;
      continue;
    }

    if (char === "," && !straightDoubleOpen && !curlyDoubleOpen) {
      positions.push(index);
    }
  }

  return positions;
}

/**
 * Split the explanatory/context part of a question from its actual prompt.
 *
 * The function is deliberately conservative:
 * - explicit prompt starters ("Aşağıdaki...", "Buna göre...") are preferred;
 * - punctuation/newline boundaries are preferred over heuristics;
 * - for single-sentence stems, the last safe comma outside quoted material
 *   may be used when the trailing clause is itself unmistakably a question;
 * - if a safe split cannot be proven, the full sentence stays as the prompt.
 *
 * This keeps contextual text regular-weight while the actual question clause
 * can be emphasized by QuestionTextContent without changing stored question data.
 */
function splitPromptTail(value: string): { body: string; prompt: string | null } {
  const text = cleanSegment(value);
  if (!looksLikeQuestion(text)) return { body: text, prompt: null };

  // A direct question that already starts with an established question cue is
  // itself the prompt. Do not split it later at incidental punctuation.
  if (QUESTION_START.test(text)) {
    return { body: "", prompt: text };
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

  // Some ÖSYM-style stems are a single grammatical sentence without an
  // explicit cue boundary. As a last structural fallback, use the latest
  // comma outside quoted material only when the tail is independently
  // interrogative and both sides are substantial.
  const commaBoundaries = findCommaBoundariesOutsideQuotes(text);

  for (let index = commaBoundaries.length - 1; index >= 0; index -= 1) {
    const commaIndex = commaBoundaries[index];
    const body = cleanSegment(text.slice(0, commaIndex));
    const prompt = cleanSegment(text.slice(commaIndex + 1));

    if (
      body.length >= 20 &&
      prompt.length >= 18 &&
      looksLikeQuestion(prompt)
    ) {
      return { body, prompt };
    }
  }

  // No safe boundary could be proven. Preserve the full question rather than
  // inventing a split that could change meaning.
  return { body: "", prompt: text };
}

type Marker = {
  numeral: string;
  markerStart: number;
  contentStart: number;
};

function findAscendingMarkers(text: string) {
  const candidates: Marker[] = [];

  for (const match of text.matchAll(ROMAN_MARKER)) {
    const prefix = match[1] ?? "";
    candidates.push({
      numeral: match[2],
      markerStart: (match.index ?? 0) + prefix.length,
      contentStart: (match.index ?? 0) + match[0].length,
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
