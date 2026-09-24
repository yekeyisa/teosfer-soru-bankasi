"use client";

import React, {
  ChangeEvent,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  FileJson,
  FileUp,
  Loader2,
  Search,
  Upload,
  XCircle,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type JsonRecord = Record<string, unknown>;

type Subject = {
  id: string;
  name: string;
  slug: string;
};

type ParsedQuestion = {
  index: number;
  text: string;
  subject: string;
  subjectId: string | null;
  subjectSlug: string | null;
  topic: string | null;
  unitName: string | null;
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
    E: string;
  };
  correctAnswer: string;
  explanation: string | null;
  difficulty: "easy" | "medium" | "hard";
  category: string;
  tags: string[];
  isActive: boolean;
  sourceId: number | null;
  examTypes: string[];
  normalizedText: string;
  isDuplicate: boolean;
  duplicateReason: string | null;
  isValid: boolean;
  errors: string[];
};

type ImportResult = {
  imported: number;
  skipped: number;
  failed: number;
  errors: string[];
};

const SINGLE_RPC_LIMIT = 300;
const LARGE_IMPORT_THRESHOLD = 500;
const BATCH_SIZE = 200;
const DUPLICATE_QUERY_CHUNK_SIZE = 200;

const EXAM_TYPES = [
  { value: "dhbt", label: "DHBT" },
  { value: "mbsts", label: "MBSTS" },
  { value: "dkab", label: "DKAB" },
];

const EXAMPLE_JSON = [
  {
    subject: "Dinler Tarihi",
    topic: "Yahudilik",
    question: "Örnek soru metni buraya yazılır.",
    options: {
      A: "Birinci seçenek",
      B: "İkinci seçenek",
      C: "Üçüncü seçenek",
      D: "Dördüncü seçenek",
      E: "Beşinci seçenek",
    },
    correct: "A",
    explanation: "Sorunun açıklaması.",
    difficulty: "medium",
    category: "dhbt",
    exam_types: ["dhbt", "mbsts", "dkab"],
    tags: ["yahudilik", "dinler tarihi"],
    is_active: true,
  },
];

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  if (
    error &&
    typeof error === "object" &&
    "message" in error
  ) {
    const message = (error as { message?: unknown }).message;

    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  return fallback;
}

function normalizeQuestionText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("tr-TR");
}

function toNullableString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const cleaned = value.trim();

  return cleaned.length > 0 ? cleaned : null;
}

function normalizeExamTypes(value: unknown): string[] {
  let values: unknown[] = [];

  if (Array.isArray(value)) {
    values = value;
  } else if (typeof value === "string") {
    values = value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  const allowed = new Set(EXAM_TYPES.map((item) => item.value));

  return Array.from(
    new Set(
      values
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().toLocaleLowerCase("tr-TR"))
        .filter((item) => allowed.has(item))
    )
  );
}

function normalizeTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return Array.from(
      new Set(
        value
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );
  }

  if (typeof value === "string") {
    return Array.from(
      new Set(
        value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );
  }

  return [];
}

function normalizeDifficulty(value: unknown): "easy" | "medium" | "hard" {
  const normalized =
    typeof value === "string"
      ? value.trim().toLocaleLowerCase("tr-TR")
      : "";

  if (
    normalized === "easy" ||
    normalized === "kolay"
  ) {
    return "easy";
  }

  if (
    normalized === "hard" ||
    normalized === "zor"
  ) {
    return "hard";
  }

  return "medium";
}

function getOption(
  options: unknown,
  key: string
): string {
  if (!options || typeof options !== "object") {
    return "";
  }

  const record = options as Record<string, unknown>;

  const value = record[key];

  return typeof value === "string" ? value.trim() : "";
}

function getQuestionText(item: JsonRecord): string {
  const candidates = [
    item.question,
    item.text,
    item.question_text,
    item.questionText,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  return "";
}

function getCorrectAnswer(item: JsonRecord): string {
  const candidates = [
    item.correct,
    item.correct_answer,
    item.correctAnswer,
    item.answer,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string") {
      const normalized = candidate.trim().toUpperCase();

      if (["A", "B", "C", "D", "E"].includes(normalized)) {
        return normalized;
      }
    }
  }

  return "";
}

function getSourceId(item: JsonRecord): number | null {
  const value =
    item.source_id ??
    item.sourceId ??
    null;

  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);

    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return null;
}

function getIsActive(item: JsonRecord): boolean {
  const value = item.is_active ?? item.isActive;

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    return value.toLocaleLowerCase("tr-TR") !== "false";
  }

  return true;
}

function resolveSubject(
  item: JsonRecord,
  subjectMapByName: Map<string, Subject>,
  subjectMapBySlug: Map<string, Subject>
): Subject | null {
  const subjectIdValue =
    typeof item.subject_id === "string"
      ? item.subject_id.trim()
      : typeof item.subjectId === "string"
        ? item.subjectId.trim()
        : "";

  if (subjectIdValue) {
    for (const subject of subjectMapByName.values()) {
      if (subject.id === subjectIdValue) {
        return subject;
      }
    }
  }

  const subjectSlugValue =
    typeof item.subject_slug === "string"
      ? item.subject_slug.trim()
      : typeof item.subjectSlug === "string"
        ? item.subjectSlug.trim()
        : "";

  if (subjectSlugValue) {
    const bySlug = subjectMapBySlug.get(
      subjectSlugValue.toLocaleLowerCase("tr-TR")
    );

    if (bySlug) {
      return bySlug;
    }
  }

  const subjectValue =
    typeof item.subject === "string"
      ? item.subject.trim()
      : "";

  if (!subjectValue) {
    return null;
  }

  const bySlug = subjectMapBySlug.get(
    subjectValue.toLocaleLowerCase("tr-TR")
  );

  if (bySlug) {
    return bySlug;
  }

  const byName = subjectMapByName.get(
    subjectValue.toLocaleLowerCase("tr-TR")
  );

  if (byName) {
    return byName;
  }

  return null;
}

function parseQuestions(
  input: unknown,
  subjectMapByName: Map<string, Subject>,
  subjectMapBySlug: Map<string, Subject>
): ParsedQuestion[] {
  let list: unknown[] = [];

  if (Array.isArray(input)) {
    list = input;
  } else if (
    input &&
    typeof input === "object" &&
    Array.isArray((input as JsonRecord).questions)
  ) {
    list = (input as JsonRecord).questions as unknown[];
  }

  return list.map((rawItem, itemIndex) => {
    const errors: string[] = [];

    if (!rawItem || typeof rawItem !== "object") {
      return {
        index: itemIndex + 1,
        text: "",
        subject: "",
        subjectId: null,
        subjectSlug: null,
        topic: null,
        unitName: null,
        options: {
          A: "",
          B: "",
          C: "",
          D: "",
          E: "",
        },
        correctAnswer: "",
        explanation: null,
        difficulty: "medium",
        category: "dhbt",
        tags: [],
        isActive: true,
        sourceId: null,
        examTypes: [],
        normalizedText: "",
        isDuplicate: false,
        duplicateReason: null,
        isValid: false,
        errors: ["Soru kaydı geçerli bir nesne değil."],
      };
    }

    const item = rawItem as JsonRecord;

    const text = getQuestionText(item);
    const subject = resolveSubject(
      item,
      subjectMapByName,
      subjectMapBySlug
    );

    const optionsInput =
      item.options ?? item.choices ?? {};

    const options = {
      A: getOption(optionsInput, "A"),
      B: getOption(optionsInput, "B"),
      C: getOption(optionsInput, "C"),
      D: getOption(optionsInput, "D"),
      E: getOption(optionsInput, "E"),
    };

    const correctAnswer = getCorrectAnswer(item);
    const examTypes = normalizeExamTypes(
      item.exam_types ?? item.examTypes ?? item.exams
    );

    const explanation =
      toNullableString(
        item.explanation ??
          item.explain ??
          null
      );

    const topic = toNullableString(item.topic);

    const unitName = toNullableString(
      item.unit_name ?? item.unitName
    );

    const category =
      typeof item.category === "string" &&
      item.category.trim()
        ? item.category.trim()
        : examTypes[0] || "dhbt";

    const tags = normalizeTags(item.tags);

    const difficulty =
      normalizeDifficulty(item.difficulty);

    const isActive = getIsActive(item);

    const sourceId = getSourceId(item);

    if (!text) {
      errors.push("Soru metni boş.");
    }

    if (!subject) {
      errors.push(
        "Geçerli bir subject / subject_slug bulunamadı."
      );
    }

    if (!options.A) {
      errors.push("A seçeneği boş.");
    }

    if (!options.B) {
      errors.push("B seçeneği boş.");
    }

    if (!options.C) {
      errors.push("C seçeneği boş.");
    }

    if (!options.D) {
      errors.push("D seçeneği boş.");
    }

    if (!options.E) {
      errors.push("E seçeneği boş.");
    }

    if (!correctAnswer) {
      errors.push(
        "Doğru cevap A, B, C, D veya E olmalıdır."
      );
    }

    if (examTypes.length === 0) {
      errors.push(
        "En az bir exam_types değeri gerekli."
      );
    }

    return {
      index: itemIndex + 1,
      text,
      subject: subject ? subject.name : "",
      subjectId: subject ? subject.id : null,
      subjectSlug: subject ? subject.slug : null,
      topic,
      unitName,
      options,
      correctAnswer,
      explanation,
      difficulty,
      category,
      tags,
      isActive,
      sourceId,
      examTypes,
      normalizedText: normalizeQuestionText(text),
      isDuplicate: false,
      duplicateReason: null,
      isValid: errors.length === 0,
      errors,
    };
  });
}

async function chunked<T, R>(
  values: T[],
  chunkSize: number,
  callback: (chunk: T[]) => Promise<R[]>
): Promise<R[]> {
  const results: R[] = [];

  for (
    let start = 0;
    start < values.length;
    start += chunkSize
  ) {
    const chunk = values.slice(
      start,
      start + chunkSize
    );

    const chunkResults = await callback(chunk);

    results.push(...chunkResults);
  }

  return results;
}

export default function TopluSoruYuklePage() {
  const fileInputRef =
    useRef<HTMLInputElement | null>(null);

  const [jsonText, setJsonText] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [previewRows, setPreviewRows] =
    useState<ParsedQuestion[]>([]);

  const [loadingSubjects, setLoadingSubjects] =
    useState(false);

  const [analyzing, setAnalyzing] =
    useState(false);

  const [importing, setImporting] =
    useState(false);

  const [analysisMessage, setAnalysisMessage] =
    useState<string | null>(null);

  const [analysisError, setAnalysisError] =
    useState<string | null>(null);

  const [importMessage, setImportMessage] =
    useState<string | null>(null);

  const [importError, setImportError] =
    useState<string | null>(null);

  const [importProgress, setImportProgress] =
    useState(0);

  const [importProgressMessage, setImportProgressMessage] =
    useState("");

  const [search, setSearch] = useState("");

  const [, setDuplicateRows] =
    useState<Set<number>>(new Set());

  const subjectMapByName = useMemo(() => {
    const map = new Map<string, Subject>();

    for (const subject of subjects) {
      map.set(
        subject.name
          .trim()
          .toLocaleLowerCase("tr-TR"),
        subject
      );
    }

    return map;
  }, [subjects]);

  const subjectMapBySlug = useMemo(() => {
    const map = new Map<string, Subject>();

    for (const subject of subjects) {
      map.set(
        subject.slug
          .trim()
          .toLocaleLowerCase("tr-TR"),
        subject
      );
    }

    return map;
  }, [subjects]);

  const validRows = useMemo(
    () =>
      previewRows.filter(
        (row) => row.isValid && !row.isDuplicate
      ),
    [previewRows]
  );

  const invalidRows = useMemo(
    () => previewRows.filter((row) => !row.isValid),
    [previewRows]
  );

  const duplicatePreviewRows = useMemo(
    () =>
      previewRows.filter(
        (row) => row.isDuplicate
      ),
    [previewRows]
  );

  const filteredPreviewRows = useMemo(() => {
    const q = search
      .trim()
      .toLocaleLowerCase("tr-TR");

    if (!q) {
      return previewRows;
    }

    return previewRows.filter((row) => {
      const text = row.text
        .toLocaleLowerCase("tr-TR");

      const subject = row.subject
        .toLocaleLowerCase("tr-TR");

      const topic = (row.topic || "")
        .toLocaleLowerCase("tr-TR");

      return (
        text.includes(q) ||
        subject.includes(q) ||
        topic.includes(q)
      );
    });
  }, [previewRows, search]);

  const loadSubjects = useCallback(async () => {
    setLoadingSubjects(true);

    try {
      const { data, error } = await supabase
        .from("subjects")
        .select("id,name,slug")
        .order("name", {
          ascending: true,
        });

      if (error) {
        throw error;
      }

      setSubjects(
        Array.isArray(data)
          ? (data as Subject[])
          : []
      );
    } catch (error: unknown) {
      console.error(
        "Subjects yüklenemedi:",
        error
      );

      setAnalysisError(
        "Branşlar yüklenemedi: " +
          getErrorMessage(
            error,
            "Bilinmeyen hata"
          )
      );
    } finally {
      setLoadingSubjects(false);
    }
  }, []);

  React.useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadSubjects();
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [loadSubjects]);

  const handleJsonChange = (
    event: ChangeEvent<HTMLTextAreaElement>
  ) => {
    setJsonText(event.target.value);
    setAnalysisError(null);
    setAnalysisMessage(null);
    setImportError(null);
    setImportMessage(null);
  };

  const handleFileSelect = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (
      !file.name
        .toLowerCase()
        .endsWith(".json")
    ) {
      setAnalysisError(
        "Lütfen bir JSON dosyası seçin."
      );
      return;
    }

    try {
      const content = await file.text();

      setJsonText(content);
      setPreviewRows([]);
      setDuplicateRows(new Set());
      setAnalysisMessage(
        file.name + " başarıyla yüklendi."
      );
      setAnalysisError(null);
      setImportMessage(null);
      setImportError(null);
      setImportProgress(0);
      setImportProgressMessage("");
    } catch (error: unknown) {
      console.error(
        "JSON dosyası okunamadı:",
        error
      );

      setAnalysisError(
        "JSON dosyası okunamadı: " +
          getErrorMessage(
            error,
            "Bilinmeyen hata"
          )
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const analyzeQuestions = async () => {
    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysisMessage(null);
    setImportError(null);
    setImportMessage(null);
    setDuplicateRows(new Set());

    try {
      if (!jsonText.trim()) {
        throw new Error(
          "Analiz edilecek JSON verisi bulunamadı."
        );
      }

      if (subjects.length === 0) {
        await loadSubjects();
      }

      let parsed: unknown;

      try {
        parsed = JSON.parse(jsonText);
      } catch {
        throw new Error(
          "JSON formatı geçersiz. JSON sözdizimini kontrol edin."
        );
      }

      const rows = parseQuestions(
        parsed,
        subjectMapByName,
        subjectMapBySlug
      );

      if (rows.length === 0) {
        throw new Error(
          "JSON içerisinde soru bulunamadı."
        );
      }

      const normalizedTexts = Array.from(
        new Set(
          rows
            .map((row) => row.normalizedText)
            .filter(Boolean)
        )
      );

      const sourceIds = Array.from(
        new Set(
          rows
            .map((row) => row.sourceId)
            .filter(
              (value): value is number =>
                typeof value === "number"
            )
        )
      );

      const existingDuplicates =
        await lookupExistingDuplicates(
          normalizedTexts,
          sourceIds
        );

      const duplicateIndexes = new Set<number>();

      const preparedRows = rows.map((row) => {
        const normalizedMatch =
          existingDuplicates.normalizedTexts.has(
            row.normalizedText
          );

        const sourceMatch =
          row.sourceId !== null &&
          existingDuplicates.sourceIds.has(
            row.sourceId
          );

        const isDuplicate =
          normalizedMatch || sourceMatch;

        if (isDuplicate) {
          duplicateIndexes.add(row.index);
        }

        return {
          ...row,
          isDuplicate,
          duplicateReason:
            normalizedMatch && sourceMatch
              ? "Aynı soru metni ve source_id zaten mevcut."
              : normalizedMatch
                ? "Aynı normalize edilmiş soru metni zaten mevcut."
                : sourceMatch
                  ? "Aynı source_id zaten mevcut."
                  : null,
        };
      });

      setPreviewRows(preparedRows);
      setDuplicateRows(duplicateIndexes);

      const validCount = preparedRows.filter(
        (row) =>
          row.isValid && !row.isDuplicate
      ).length;

      const invalidCount = preparedRows.filter(
        (row) => !row.isValid
      ).length;

      const duplicateCount =
        preparedRows.filter(
          (row) => row.isDuplicate
        ).length;

      setAnalysisMessage(
        "Toplam " +
          preparedRows.length +
          " soru analiz edildi. Geçerli: " +
          validCount +
          ", hatalı: " +
          invalidCount +
          ", tekrar: " +
          duplicateCount +
          "."
      );
    } catch (error: unknown) {
      console.error(
        "Soru analizi başarısız:",
        error
      );

      setPreviewRows([]);
      setDuplicateRows(new Set());

      setAnalysisError(
        getErrorMessage(
          error,
          "Soru analizi sırasında bilinmeyen bir hata oluştu."
        )
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const lookupExistingDuplicates = async (
    normalizedTexts: string[],
    sourceIds: number[]
  ): Promise<{
    normalizedTexts: Set<string>;
    sourceIds: Set<number>;
  }> => {
    const existingNormalizedTexts =
      new Set<string>();

    const existingSourceIds =
      new Set<number>();

    if (normalizedTexts.length > 0) {
      await chunked(
        normalizedTexts,
        DUPLICATE_QUERY_CHUNK_SIZE,
        async (chunk) => {
          const { data, error } = await supabase
            .from("questions")
            .select("normalized_text")
            .in("normalized_text", chunk);

          if (error) {
            throw error;
          }

          const rows = Array.isArray(data)
            ? data
            : [];

          for (const row of rows) {
            const value =
              typeof row.normalized_text ===
              "string"
                ? row.normalized_text
                : "";

            if (value) {
              existingNormalizedTexts.add(
                value
              );
            }
          }

          return rows;
        }
      );
    }

    if (sourceIds.length > 0) {
      await chunked(
        sourceIds,
        DUPLICATE_QUERY_CHUNK_SIZE,
        async (chunk) => {
          const { data, error } = await supabase
            .from("questions")
            .select("source_id")
            .in("source_id", chunk);

          if (error) {
            throw error;
          }

          const rows = Array.isArray(data)
            ? data
            : [];

          for (const row of rows) {
            if (
              typeof row.source_id === "number"
            ) {
              existingSourceIds.add(
                row.source_id
              );
            }
          }

          return rows;
        }
      );
    }

    return {
      normalizedTexts:
        existingNormalizedTexts,
      sourceIds: existingSourceIds,
    };
  };

  const buildRpcPayload = (
    rows: ParsedQuestion[]
  ) => {
    return rows.map((row) => ({
      subject_id: row.subjectId,
      subject: row.subject,
      subject_slug: row.subjectSlug,
      topic: row.topic,
      unit_name: row.unitName,
      text: row.text,
      options: row.options,
      correct_answer: row.correctAnswer,
      explanation: row.explanation,
      difficulty: row.difficulty,
      category: row.category,
      tags: row.tags,
      is_active: row.isActive,
      source_id: row.sourceId,
      exam_types: row.examTypes,
    }));
  };

  const runImportBatch = async (
    rows: ParsedQuestion[]
  ): Promise<ImportResult> => {
    const payload = buildRpcPayload(rows);

    const { data, error } = await supabase.rpc(
      "admin_bulk_import_questions",
      {
        p_questions: payload,
      }
    );

    if (error) {
      throw error;
    }

    if (!data) {
      return {
        imported: rows.length,
        skipped: 0,
        failed: 0,
        errors: [],
      };
    }

    if (Array.isArray(data)) {
      const first =
        data[0] as JsonRecord | undefined;

      if (first) {
        const imported =
          typeof first.imported === "number"
            ? first.imported
            : rows.length;

        const skipped =
          typeof first.skipped === "number"
            ? first.skipped
            : 0;

        const failed =
          typeof first.failed === "number"
            ? first.failed
            : 0;

        const errors = Array.isArray(
          first.errors
        )
          ? first.errors.filter(
              (item): item is string =>
                typeof item === "string"
            )
          : [];

        return {
          imported,
          skipped,
          failed,
          errors,
        };
      }
    }

    if (typeof data === "object") {
      const result = data as JsonRecord;

      return {
        imported:
          typeof result.imported === "number"
            ? result.imported
            : rows.length,
        skipped:
          typeof result.skipped === "number"
            ? result.skipped
            : 0,
        failed:
          typeof result.failed === "number"
            ? result.failed
            : 0,
        errors: Array.isArray(
          result.errors
        )
          ? result.errors.filter(
              (item): item is string =>
                typeof item === "string"
            )
          : [],
      };
    }

    return {
      imported: rows.length,
      skipped: 0,
      failed: 0,
      errors: [],
    };
  };

  const startImport = async () => {
    if (importing) {
      return;
    }

    setImporting(true);
    setImportError(null);
    setImportMessage(null);
    setImportProgress(0);
    setImportProgressMessage("");

    try {
      if (previewRows.length === 0) {
        throw new Error(
          "Önce soruları analiz etmelisiniz."
        );
      }

      if (invalidRows.length > 0) {
        throw new Error(
          invalidRows.length +
            " soruda hata var. Hatalı soruları düzeltmeden içe aktarma yapılamaz."
        );
      }

      if (duplicatePreviewRows.length > 0) {
        throw new Error(
          duplicatePreviewRows.length +
            " tekrar soru bulundu. Tekrar soruları JSON listesinden çıkardıktan sonra yeniden analiz edin."
        );
      }

      if (validRows.length === 0) {
        throw new Error(
          "İçe aktarılacak geçerli soru bulunamadı."
        );
      }

      const total = validRows.length;

      if (total <= SINGLE_RPC_LIMIT) {
        setImportProgress(25);
        setImportProgressMessage(
          "Tek transaction içinde içe aktarılıyor..."
        );

        const result =
          await runImportBatch(validRows);

        setImportProgress(100);
        setImportProgressMessage(
          "İçe aktarma tamamlandı."
        );

        setImportMessage(
          "İçe aktarma tamamlandı. Eklenen: " +
            result.imported +
            ", atlanan: " +
            result.skipped +
            ", başarısız: " +
            result.failed +
            "."
        );

        if (result.errors.length > 0) {
          setImportError(
            result.errors.join("\n")
          );
        }

        return;
      }

      if (total < LARGE_IMPORT_THRESHOLD) {
        throw new Error(
          "301-499 arası toplu yüklemelerde tek transaction sınırı nedeniyle işlem başlatılmadı. Soruları 300 veya daha az kayıt halinde yükleyin."
        );
      }

      let totalImported = 0;
      let totalSkipped = 0;
      let totalFailed = 0;
      const allErrors: string[] = [];

      const batches = Math.ceil(
        total / BATCH_SIZE
      );

      for (
        let batchIndex = 0;
        batchIndex < batches;
        batchIndex += 1
      ) {
        const start =
          batchIndex * BATCH_SIZE;

        const end = Math.min(
          start + BATCH_SIZE,
          total
        );

        const batchRows = validRows.slice(
          start,
          end
        );

        const progress = Math.round(
          (batchIndex / batches) * 100
        );

        setImportProgress(progress);

        setImportProgressMessage(
          "Paket " +
            (batchIndex + 1) +
            " / " +
            batches +
            " işleniyor (" +
            start +
            "-" +
            end +
            " / " +
            total +
            ")..."
        );

        const result =
          await runImportBatch(batchRows);

        totalImported += result.imported;
        totalSkipped += result.skipped;
        totalFailed += result.failed;

        if (result.errors.length > 0) {
          allErrors.push(
            ...result.errors
          );
        }
      }

      setImportProgress(100);
      setImportProgressMessage(
        "Tüm paketler tamamlandı."
      );

      setImportMessage(
        "Toplu içe aktarma tamamlandı. Eklenen: " +
          totalImported +
          ", atlanan: " +
          totalSkipped +
          ", başarısız: " +
          totalFailed +
          "."
      );

      if (allErrors.length > 0) {
        setImportError(
          allErrors.join("\n")
        );
      }
    } catch (error: unknown) {
      console.error(
        "Toplu soru içe aktarma hatası:",
        error
      );

      setImportError(
        getErrorMessage(
          error,
          "Toplu soru içe aktarma sırasında bilinmeyen bir hata oluştu."
        )
      );
    } finally {
      setImporting(false);
    }
  };

  const clearAll = () => {
    setJsonText("");
    setPreviewRows([]);
    setDuplicateRows(new Set());
    setSearch("");
    setAnalysisMessage(null);
    setAnalysisError(null);
    setImportMessage(null);
    setImportError(null);
    setImportProgress(0);
    setImportProgressMessage("");
  };

  const loadExample = () => {
    setJsonText(
      JSON.stringify(
        EXAMPLE_JSON,
        null,
        2
      )
    );

    setAnalysisMessage(
      "Örnek JSON yüklendi."
    );
    setAnalysisError(null);
    setImportError(null);
    setImportMessage(null);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              href="/admin/sorular"
              className="mb-4 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Soru Havuzuna Dön
            </Link>

            <h1 className="text-2xl font-bold">
              Toplu Soru Yükleme
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              JSON dosyasındaki soruları analiz edin,
              tekrarları kontrol edin ve güvenli şekilde
              soru havuzuna aktarın.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadExample}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <FileJson className="h-4 w-4" />
              Örnek JSON
            </button>

            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-300 transition hover:border-red-900 hover:bg-red-950/30 hover:text-red-300"
            >
              <XCircle className="h-4 w-4" />
              Temizle
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">
                  JSON Verisi
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Soru listesi veya
                  {" "}
                  {"{ questions: [...] }"}
                  {" "}
                  formatı desteklenir.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  fileInputRef.current?.click()
                }
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
              >
                <FileUp className="h-4 w-4" />
                JSON Dosyası Seç
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>

            <textarea
              value={jsonText}
              onChange={handleJsonChange}
              spellCheck={false}
              placeholder={JSON.stringify(
                EXAMPLE_JSON,
                null,
                2
              )}
              className="min-h-[520px] w-full resize-y rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-sm leading-6 text-slate-100 outline-none transition placeholder:text-slate-700 focus:border-slate-600"
            />

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={analyzeQuestions}
                disabled={
                  analyzing ||
                  loadingSubjects ||
                  !jsonText.trim()
                }
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}

                {analyzing
                  ? "Analiz ediliyor..."
                  : "Soruları Analiz Et"}
              </button>

              <button
                type="button"
                onClick={startImport}
                disabled={
                  importing ||
                  previewRows.length === 0 ||
                  validRows.length === 0 ||
                  invalidRows.length > 0 ||
                  duplicatePreviewRows.length > 0
                }
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {importing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}

                {importing
                  ? "Yükleniyor..."
                  : "Soru Havuzuna Aktar"}
              </button>
            </div>

            {(analysisMessage ||
              analysisError ||
              importMessage ||
              importError) && (
              <div className="mt-4 space-y-2">
                {analysisMessage && (
                  <div className="flex gap-2 rounded-xl border border-emerald-900/50 bg-emerald-950/30 p-3 text-sm text-emerald-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="whitespace-pre-line">
                      {analysisMessage}
                    </span>
                  </div>
                )}

                {analysisError && (
                  <div className="flex gap-2 rounded-xl border border-red-900/50 bg-red-950/30 p-3 text-sm text-red-300">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="whitespace-pre-line">
                      {analysisError}
                    </span>
                  </div>
                )}

                {importMessage && (
                  <div className="flex gap-2 rounded-xl border border-emerald-900/50 bg-emerald-950/30 p-3 text-sm text-emerald-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="whitespace-pre-line">
                      {importMessage}
                    </span>
                  </div>
                )}

                {importError && (
                  <div className="flex gap-2 rounded-xl border border-red-900/50 bg-red-950/30 p-3 text-sm text-red-300">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="whitespace-pre-line">
                      {importError}
                    </span>
                  </div>
                )}
              </div>
            )}

            {importing && (
              <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {importProgressMessage ||
                      "İşlem hazırlanıyor..."}
                  </span>

                  <span>
                    {importProgress}%
                  </span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-300"
                    style={{
                      width:
                        importProgress + "%",
                    }}
                  />
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl">
            <div className="mb-5">
              <h2 className="text-lg font-semibold">
                Kontrol Merkezi
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Yükleme öncesi durum özeti.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="text-xs text-slate-500">
                  Toplam
                </div>
                <div className="mt-2 text-2xl font-bold">
                  {previewRows.length}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-900/30 bg-emerald-950/20 p-4">
                <div className="text-xs text-emerald-500">
                  Geçerli
                </div>
                <div className="mt-2 text-2xl font-bold text-emerald-300">
                  {validRows.length}
                </div>
              </div>

              <div className="rounded-xl border border-red-900/30 bg-red-950/20 p-4">
                <div className="text-xs text-red-500">
                  Hatalı
                </div>
                <div className="mt-2 text-2xl font-bold text-red-300">
                  {invalidRows.length}
                </div>
              </div>

              <div className="rounded-xl border border-[#C1A15D]/30 bg-[#C1A15D]/20 p-4">
                <div className="text-xs text-[#C1A15D]">
                  Tekrar
                </div>
                <div className="mt-2 text-2xl font-bold text-[#C1A15D]">
                  {duplicatePreviewRows.length}
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950 p-4">
              <div className="text-sm font-medium text-slate-200">
                Sistem kuralları
              </div>

              <div className="mt-3 space-y-2 text-xs leading-5 text-slate-500">
                <p>
                  • Aynı normalize edilmiş soru metni
                  tekrar eklenmez.
                </p>

                <p>
                  • source_id aynı olan kayıtlar
                  tekrar olarak işaretlenir.
                </p>

                <p>
                  • 300 veya daha az geçerli soru tek
                  transaction ile aktarılır.
                </p>

                <p>
                  • 500 ve üzeri yüklemeler 200’lük
                  paketlere ayrılır.
                </p>

                <p>
                  • Hatalı veya tekrar kayıt bulunan
                  paket aktarma öncesinde durdurulur.
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950 p-4">
              <div className="mb-3 text-sm font-medium text-slate-200">
                Sistemde bulunan branşlar
              </div>

              {loadingSubjects ? (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Branşlar yükleniyor...
                </div>
              ) : subjects.length === 0 ? (
                <div className="text-xs text-red-400">
                  Branş bulunamadı.
                </div>
              ) : (
                <div className="flex max-h-48 flex-wrap gap-2 overflow-auto">
                  {subjects.map((subject) => (
                    <span
                      key={subject.id}
                      className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs text-slate-400"
                    >
                      {subject.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/70 shadow-xl">
          <div className="flex flex-col gap-4 border-b border-slate-800 p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold">
                Analiz Önizlemesi
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Soruları veritabanına göndermeden önce
                kontrol edin.
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />

              <input
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Soru, branş veya konu ara..."
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-slate-600"
              />
            </div>
          </div>

          {filteredPreviewRows.length === 0 ? (
            <div className="flex min-h-48 items-center justify-center p-6 text-sm text-slate-600">
              Henüz analiz edilmiş soru yok.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-4">
                      #
                    </th>
                    <th className="px-5 py-4">
                      Soru
                    </th>
                    <th className="px-5 py-4">
                      Branş
                    </th>
                    <th className="px-5 py-4">
                      Konu
                    </th>
                    <th className="px-5 py-4">
                      Doğru
                    </th>
                    <th className="px-5 py-4">
                      Sınav
                    </th>
                    <th className="px-5 py-4">
                      Durum
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredPreviewRows.map(
                    (row) => (
                      <tr
                        key={row.index}
                        className="border-b border-slate-900 align-top transition hover:bg-slate-950/60"
                      >
                        <td className="px-5 py-4 text-slate-600">
                          {row.index}
                        </td>

                        <td className="max-w-xl px-5 py-4">
                          <div className="font-medium leading-6 text-slate-200">
                            {row.text ||
                              "Soru metni yok"}
                          </div>

                          {row.errors.length >
                            0 && (
                            <div className="mt-2 space-y-1">
                              {row.errors.map(
                                (error) => (
                                  <div
                                    key={error}
                                    className="text-xs text-red-400"
                                  >
                                    {error}
                                  </div>
                                )
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-5 py-4 text-slate-400">
                          {row.subject ||
                            "-"}
                        </td>

                        <td className="px-5 py-4 text-slate-400">
                          {row.topic || "-"}
                        </td>

                        <td className="px-5 py-4 font-semibold text-slate-200">
                          {row.correctAnswer ||
                            "-"}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex flex-wrap gap-1.5">
                            {row.examTypes.map(
                              (exam) => (
                                <span
                                  key={exam}
                                  className="rounded-full border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-400"
                                >
                                  {exam.toUpperCase()}
                                </span>
                              )
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          {row.isDuplicate ? (
                            <div className="inline-flex flex-col gap-1">
                              <span className="inline-flex w-fit items-center gap-1 rounded-full border border-[#C1A15D]/50 bg-[#C1A15D]/30 px-2.5 py-1 text-xs font-medium text-[#C1A15D]">
                                Tekrar
                              </span>

                              {row.duplicateReason && (
                                <span className="max-w-48 text-[11px] leading-4 text-[#C1A15D]">
                                  {row.duplicateReason}
                                </span>
                              )}
                            </div>
                          ) : row.isValid ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-900/50 bg-emerald-950/30 px-2.5 py-1 text-xs font-medium text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Hazır
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-900/50 bg-red-950/30 px-2.5 py-1 text-xs font-medium text-red-300">
                              <XCircle className="h-3.5 w-3.5" />
                              Hatalı
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-slate-800 p-2">
              <FileJson className="h-5 w-5 text-slate-300" />
            </div>

            <div className="min-w-0">
              <h3 className="font-semibold text-slate-200">
                JSON Formatı
              </h3>

              <pre className="mt-3 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs leading-6 text-slate-400">
                {JSON.stringify(
                  EXAMPLE_JSON,
                  null,
                  2
                )}
              </pre>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}