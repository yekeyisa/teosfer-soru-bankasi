import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { parse } from "@babel/parser";

// ==================================================
// AYARLAR
// ==================================================

const DRY_RUN = process.env.DRY_RUN !== "false";
const BATCH_SIZE = 50;

const ALLOWED_EXAM_TYPES = new Set([
  "DHBT",
  "MBSTS",
  "DKAB",
]);

// Kaynak dosyada zorunlu alanlar
const REQUIRED_SOURCE_FIELDS = [
  "id",
  "category",
  "subCategory",
  "question",
  "options",
  "correct",
  "explanation",
  "examTypes",
];

// questions tablosunda kullanılacak kolonlar
const EXPECTED_QUESTION_COLUMNS = [
  "id",
  "subject",
  "topic",
  "unit_name",
  "text",
  "options",
  "correct_answer",
  "explanation",
  "difficulty",
  "is_active",
  "category",
  "source_id",
];

// eligibility tablosu kolonları
const EXPECTED_ELIGIBILITY_COLUMNS = [
  "id",
  "question_id",
  "exam_type",
];

// ==================================================
// ENV YÜKLE
// ==================================================

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;

  const content = fs.readFileSync(
    filePath,
    "utf8"
  );

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (
      !trimmed ||
      trimmed.startsWith("#")
    ) {
      continue;
    }

    const equalIndex =
      trimmed.indexOf("=");

    if (equalIndex === -1) {
      continue;
    }

    const key = trimmed
      .slice(0, equalIndex)
      .trim();

    let value = trimmed
      .slice(equalIndex + 1)
      .trim();

    if (
      value.startsWith('"') &&
      value.endsWith('"')
    ) {
      value = value.slice(1, -1);
    }

    if (
      value.startsWith("'") &&
      value.endsWith("'")
    ) {
      value = value.slice(1, -1);
    }

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(
  path.resolve(".env.local")
);

loadEnvFile(
  path.resolve(".env")
);

// ==================================================
// SUPABASE
// ==================================================

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL;

const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL bulunamadı."
  );
}

if (!supabaseKey) {
  throw new Error(
    "SUPABASE_SERVICE_ROLE_KEY bulunamadı."
  );
}

const supabase = createClient(
  supabaseUrl,
  supabaseKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

// ==================================================
// YARDIMCI FONKSİYONLAR
// ==================================================

function normalizeText(value) {
  return String(value)
    .normalize("NFKC")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("tr-TR");
}

function chunkArray(array, size) {
  const result = [];

  for (
    let i = 0;
    i < array.length;
    i += size
  ) {
    result.push(
      array.slice(i, i + size)
    );
  }

  return result;
}

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype =
    Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function assertOptionsFormat(
  options,
  questionId
) {
  if (!isPlainObject(options)) {
    throw new Error(
      `Soru #${questionId}: options object olmalı.`
    );
  }

  const keys =
    Object.keys(options);

  if (keys.length === 0) {
    throw new Error(
      `Soru #${questionId}: options boş.`
    );
  }

  for (const key of keys) {
    if (
      typeof options[key] !==
      "string"
    ) {
      throw new Error(
        `Soru #${questionId}: options.${key} string olmalı.`
      );
    }

    if (!options[key].trim()) {
      throw new Error(
        `Soru #${questionId}: options.${key} boş olamaz.`
      );
    }
  }
}

function validateCorrectAnswer(
  correct,
  options,
  questionId
) {
  if (
    typeof correct !== "string"
  ) {
    throw new Error(
      `Soru #${questionId}: correct string olmalı.`
    );
  }

  const normalizedCorrect =
    correct
      .trim()
      .toUpperCase();

  const normalizedKeys =
    Object.keys(options).map(
      (key) =>
        key
          .trim()
          .toUpperCase()
    );

  if (
    !normalizedKeys.includes(
      normalizedCorrect
    )
  ) {
    throw new Error(
      `Soru #${questionId}: correct "${correct}" options içinde bulunamadı.`
    );
  }
}

// ==================================================
// AST PARSER
// ==================================================

function getProperty(
  objectExpression,
  propertyName
) {
  return objectExpression.properties.find(
    (property) => {
      if (
        property.type !==
        "ObjectProperty"
      ) {
        return false;
      }

      if (property.computed) {
        return false;
      }

      if (
        property.key.type ===
        "Identifier"
      ) {
        return (
          property.key.name ===
          propertyName
        );
      }

      if (
        property.key.type ===
        "StringLiteral"
      ) {
        return (
          property.key.value ===
          propertyName
        );
      }

      return false;
    }
  );
}

function literalToValue(node) {
  if (!node) {
    throw new Error(
      "Boş AST node."
    );
  }

  switch (node.type) {
    case "StringLiteral":
      return node.value;

    case "NumericLiteral":
      return node.value;

    case "BooleanLiteral":
      return node.value;

    case "NullLiteral":
      return null;

    case "ObjectExpression": {
      const result = {};

      for (
        const property of
          node.properties
      ) {
        if (
          property.type !==
          "ObjectProperty"
        ) {
          throw new Error(
            "Desteklenmeyen object property."
          );
        }

        let key;

        if (
          property.key.type ===
          "Identifier"
        ) {
          key =
            property.key.name;
        } else if (
          property.key.type ===
          "StringLiteral"
        ) {
          key =
            property.key.value;
        } else {
          throw new Error(
            "Object key parse edilemedi."
          );
        }

        result[key] =
          literalToValue(
            property.value
          );
      }

      return result;
    }

    case "ArrayExpression":
      return node.elements.map(
        (element) => {
          if (!element) {
            throw new Error(
              "Array içinde boş element bulundu."
            );
          }

          return literalToValue(
            element
          );
        }
      );

    default:
      throw new Error(
        `Desteklenmeyen AST tipi: ${node.type}`
      );
  }
}

function parseQuestionsTS(
  sourceCode
) {
  const ast = parse(
    sourceCode,
    {
      sourceType: "module",
      plugins: ["typescript"],
    }
  );

  const exportDeclaration =
    ast.program.body.find(
      (node) =>
        node.type ===
          "ExportNamedDeclaration" &&
        node.declaration?.type ===
          "VariableDeclaration" &&
        node.declaration.declarations.some(
          (declarator) =>
            declarator.id.type ===
              "Identifier" &&
            declarator.id.name ===
              "questionsData"
        )
    );

  if (!exportDeclaration) {
    throw new Error(
      "questionsData export'u bulunamadı."
    );
  }

  const declarations =
    exportDeclaration
      .declaration
      .declarations;

  const declarator =
    declarations.find(
      (item) =>
        item.id.type ===
          "Identifier" &&
        item.id.name ===
          "questionsData"
    );

  if (!declarator?.init) {
    throw new Error(
      "questionsData başlangıç değeri bulunamadı."
    );
  }

  if (
    declarator.init.type !==
    "ArrayExpression"
  ) {
    throw new Error(
      "questionsData ArrayExpression değil."
    );
  }

  return declarator.init.elements.map(
    (element, index) => {
      if (!element) {
        throw new Error(
          `Soru index ${index} boş.`
        );
      }

      if (
        element.type !==
        "ObjectExpression"
      ) {
        throw new Error(
          `Soru index ${index} object değil.`
        );
      }

      const question = {};

      const fields = [
        "id",
        "category",
        "subCategory",
        "question",
        "options",
        "correct",
        "explanation",
        "isFree",
        "examTypes",
      ];

      for (const field of fields) {
        const property =
          getProperty(
            element,
            field
          );

        if (!property) {
          continue;
        }

        question[field] =
          literalToValue(
            property.value
          );
      }

      return question;
    }
  );
}

// ==================================================
// SOURCE OKU
// ==================================================

const sourcePath = path.resolve(
  "data/questions.ts"
);

if (!fs.existsSync(sourcePath)) {
  throw new Error(
    `Kaynak dosya bulunamadı: ${sourcePath}`
  );
}

const source =
  fs.readFileSync(
    sourcePath,
    "utf8"
  );

let questions;

try {
  questions =
    parseQuestionsTS(
      source
    );
} catch (error) {
  throw new Error(
    `questions.ts parse hatası: ${error.message}`
  );
}

if (!Array.isArray(questions)) {
  throw new Error(
    "questionsData array değil."
  );
}

// ==================================================
// SOURCE VALIDATION
// ==================================================

const sourceQuestionIds =
  new Set();

const sourceQuestionTexts =
  new Set();

for (const q of questions) {
  for (
    const field of
      REQUIRED_SOURCE_FIELDS
  ) {
    if (
      q[field] === undefined ||
      q[field] === null
    ) {
      throw new Error(
        `Soru #${q.id}: "${field}" alanı eksik.`
      );
    }
  }

  // ----------------------------------------------
  // ID
  // ----------------------------------------------

  if (
    !Number.isInteger(q.id)
  ) {
    throw new Error(
      `Soru #${q.id}: id integer olmalı.`
    );
  }

  if (
    sourceQuestionIds.has(
      q.id
    )
  ) {
    throw new Error(
      `Soru #${q.id}: aynı source id tekrar ediyor.`
    );
  }

  sourceQuestionIds.add(
    q.id
  );

  // ----------------------------------------------
  // CATEGORY
  // ----------------------------------------------

  if (
    typeof q.category !==
      "string" ||
    !q.category.trim()
  ) {
    throw new Error(
      `Soru #${q.id}: category boş.`
    );
  }

  // ----------------------------------------------
  // SUBCATEGORY
  // ----------------------------------------------

  if (
    typeof q.subCategory !==
      "string" ||
    !q.subCategory.trim()
  ) {
    throw new Error(
      `Soru #${q.id}: subCategory boş.`
    );
  }

  // ----------------------------------------------
  // TEXT
  // ----------------------------------------------

  if (
    typeof q.question !==
      "string" ||
    !q.question.trim()
  ) {
    throw new Error(
      `Soru #${q.id}: question boş.`
    );
  }

  const normalizedText =
    normalizeText(
      q.question
    );

  if (
    sourceQuestionTexts.has(
      normalizedText
    )
  ) {
    throw new Error(
      `Soru #${q.id}: questions.ts içinde duplicate soru metni var.`
    );
  }

  sourceQuestionTexts.add(
    normalizedText
  );

  // ----------------------------------------------
  // OPTIONS
  // ----------------------------------------------

  assertOptionsFormat(
    q.options,
    q.id
  );

  // ----------------------------------------------
  // CORRECT
  // ----------------------------------------------

  validateCorrectAnswer(
    q.correct,
    q.options,
    q.id
  );

  // ----------------------------------------------
  // EXAM TYPES
  // ----------------------------------------------

  if (
    !Array.isArray(
      q.examTypes
    ) ||
    q.examTypes.length === 0
  ) {
    throw new Error(
      `Soru #${q.id}: examTypes eksik veya boş.`
    );
  }

  const uniqueExamTypes =
    [...new Set(q.examTypes)];

  if (
    uniqueExamTypes.length !==
    q.examTypes.length
  ) {
    throw new Error(
      `Soru #${q.id}: examTypes içinde duplicate var.`
    );
  }

  for (
    const examType of
      q.examTypes
  ) {
    if (
      typeof examType !==
        "string" ||
      !ALLOWED_EXAM_TYPES.has(
        examType
      )
    ) {
      throw new Error(
        `Soru #${q.id}: geçersiz examType "${examType}".`
      );
    }
  }
}

// ==================================================
// SUBJECTS
// ==================================================

console.log(
  "\n[1/5] Subjects kontrol ediliyor..."
);

const {
  data: subjects,
  error: subjectsError,
} =
  await supabase
    .from("subjects")
    .select(
      "id,name,slug"
    );

if (subjectsError) {
  throw new Error(
    `subjects sorgusu başarısız: ${subjectsError.message}`
  );
}

if (!Array.isArray(subjects)) {
  throw new Error(
    "subjects sonucu array değil."
  );
}

const subjectsBySlug =
  new Map();

for (const subject of subjects) {
  subjectsBySlug.set(
    normalizeText(
      subject.slug
    ),
    subject
  );
}

// ==================================================
// QUESTIONS SCHEMA PREFLIGHT
// ==================================================

console.log(
  "[2/5] questions şeması kontrol ediliyor..."
);

const {
  error: questionSchemaError,
} =
  await supabase
    .from("questions")
    .select(
      EXPECTED_QUESTION_COLUMNS.join(",")
    )
    .limit(1);

if (questionSchemaError) {
  throw new Error(
    `questions şema kontrolü başarısız: ${questionSchemaError.message}`
  );
}

// ==================================================
// ELIGIBILITY SCHEMA PREFLIGHT
// ==================================================

console.log(
  "[3/5] question_exam_eligibility şeması kontrol ediliyor..."
);

const {
  error:
    eligibilitySchemaError,
} =
  await supabase
    .from(
      "question_exam_eligibility"
    )
    .select(
      EXPECTED_ELIGIBILITY_COLUMNS.join(",")
    )
    .limit(1);

if (eligibilitySchemaError) {
  throw new Error(
    `question_exam_eligibility şema kontrolü başarısız: ${eligibilitySchemaError.message}`
  );
}

// ==================================================
// MEVCUT QUESTIONS
// ==================================================

console.log(
  "[4/5] Mevcut sorular yükleniyor..."
);

const {
  data: existingQuestions,
  error:
    existingQuestionsError,
} =
  await supabase
    .from("questions")
    .select(
      "id,text,source_id"
    );

if (existingQuestionsError) {
  throw new Error(
    `Mevcut sorular alınamadı: ${existingQuestionsError.message}`
  );
}

const existingTextMap =
  new Map();

const existingSourceIdSet =
  new Set();

for (
  const row of
    existingQuestions || []
) {
  if (
    typeof row.text ===
    "string"
  ) {
    const normalizedText =
      normalizeText(
        row.text
      );

    existingTextMap.set(
      normalizedText,
      row.id
    );
  }

  if (
    Number.isInteger(
      row.source_id
    )
  ) {
    existingSourceIdSet.add(
      row.source_id
    );
  }
}

// ==================================================
// ANALİZ
// ==================================================

console.log(
  "[5/5] Import öncesi analiz yapılıyor...\n"
);

console.log(
  "=========================================="
);
console.log(
  "       TEOSFER SORU IMPORT"
);
console.log(
  "=========================================="
);
console.log(
  `Mod           : ${
    DRY_RUN
      ? "DRY-RUN"
      : "GERÇEK IMPORT"
  }`
);
console.log(
  `Kaynak soru   : ${questions.length}`
);
console.log(
  `Batch boyutu  : ${BATCH_SIZE}`
);
console.log(
  "=========================================="
);
console.log("");

let readyCount = 0;
let duplicateCount = 0;
let sourceIdDuplicateCount = 0;
let subjectErrorCount = 0;
let errorCount = 0;

const readyQuestions =
  [];

for (const q of questions) {
  try {
    const subject =
      subjectsBySlug.get(
        normalizeText(
          q.category
        )
      );

    if (!subject) {
      subjectErrorCount++;

      console.error(
        `SUBJECT-ERROR | #${q.id} | ${q.category}`
      );

      continue;
    }

    const normalizedText =
      normalizeText(
        q.question
      );

    // --------------------------------------------
    // TEXT DUPLICATE
    // --------------------------------------------

    if (
      existingTextMap.has(
        normalizedText
      )
    ) {
      duplicateCount++;

      console.log(
        `DUPLICATE     | #${q.id} | ${subject.name} | ${q.examTypes.join(", ")}`
      );

      continue;
    }

    // --------------------------------------------
    // SOURCE ID DUPLICATE
    // --------------------------------------------

    if (
      Number.isInteger(q.id) &&
      existingSourceIdSet.has(
        q.id
      )
    ) {
      sourceIdDuplicateCount++;

      console.log(
        `SOURCE-ID DUP  | #${q.id} | ${subject.name}`
      );

      continue;
    }

    // --------------------------------------------
    // READY
    // --------------------------------------------

    readyCount++;

    readyQuestions.push({
      source: q,
      subject,
    });

    console.log(
      `READY         | #${q.id} | ${subject.name} | ${q.examTypes.join(", ")}`
    );
  } catch (error) {
    errorCount++;

    console.error(
      `ERROR         | #${q.id} | ${error.message}`
    );
  }
}

// ==================================================
// ANALİZ SONUCU
// ==================================================

console.log("");
console.log(
  "=========================================="
);
console.log(
  "             ANALİZ SONUCU"
);
console.log(
  "=========================================="
);
console.log(
  `Kaynak soru         : ${questions.length}`
);
console.log(
  `Eklenecek           : ${readyCount}`
);
console.log(
  `Text duplicate      : ${duplicateCount}`
);
console.log(
  `Source ID duplicate : ${sourceIdDuplicateCount}`
);
console.log(
  `Subject hatası      : ${subjectErrorCount}`
);
console.log(
  `Diğer hata          : ${errorCount}`
);
console.log(
  "=========================================="
);
console.log("");

// ==================================================
// HATA VARSA DUR
// ==================================================

if (
  subjectErrorCount > 0 ||
  errorCount > 0
) {
  throw new Error(
    "Preflight başarısız. Import yapılmadı."
  );
}

// ==================================================
// DRY RUN SONU
// ==================================================

if (DRY_RUN) {
  console.log(
    "DRY-RUN tamamlandı."
  );

  console.log(
    "Veritabanında hiçbir INSERT / UPDATE / DELETE yapılmadı."
  );

  process.exit(0);
}

// ==================================================
// GERÇEK IMPORT
// ==================================================

console.log("");
console.log(
  "=========================================="
);
console.log(
  "          GERÇEK IMPORT BAŞLIYOR"
);
console.log(
  "=========================================="
);
console.log("");

const batches =
  chunkArray(
    readyQuestions,
    BATCH_SIZE
  );

let totalInsertedQuestions =
  0;

let totalInsertedEligibility =
  0;

for (
  let batchIndex = 0;
  batchIndex < batches.length;
  batchIndex++
) {
  const batch =
    batches[batchIndex];

  console.log(
    `Batch ${
      batchIndex + 1
    }/${batches.length} başlıyor (${batch.length} soru)...`
  );

  // ----------------------------------------------
  // QUESTIONS ROWS
  // ----------------------------------------------

  const questionRows =
    batch.map(
      ({
        source: q,
        subject,
      }) => ({
        subject:
          subject.name,
        subject_id:
          subject.id,
        topic:
          q.subCategory,
        unit_name:
          q.subCategory,
        text:
          q.question.trim(),
        options:
          q.options,
        correct_answer:
          q.correct.trim(),
        explanation:
          q.explanation,
        difficulty:
          "medium",
        is_active:
          true,
        category:
          q.category.trim(),
        source_id:
          q.id,
      })
    );

  // ----------------------------------------------
  // QUESTIONS INSERT
  // ----------------------------------------------

  const {
    data: insertedQuestions,
    error:
      insertQuestionsError,
  } =
    await supabase
      .from("questions")
      .insert(
        questionRows
      )
      .select(
        "id,text,source_id"
      );

  if (
    insertQuestionsError
  ) {
    throw new Error(
      `Batch ${
        batchIndex + 1
      } questions INSERT başarısız: ${insertQuestionsError.message}`
    );
  }

  if (
    !insertedQuestions ||
    insertedQuestions.length !==
      questionRows.length
  ) {
    throw new Error(
      `Batch ${
        batchIndex + 1
      }: beklenen ${
        questionRows.length
      } soru, dönen ${
        insertedQuestions?.length ?? 0
      } soru.`
    );
  }

  // ----------------------------------------------
  // SOURCE ID -> DB ID MAP
  // ----------------------------------------------

  const insertedBySourceId =
    new Map();

  for (
    const inserted of
      insertedQuestions
  ) {
    if (
      Number.isInteger(
        inserted.source_id
      )
    ) {
      insertedBySourceId.set(
        inserted.source_id,
        inserted.id
      );
    }
  }

  // ----------------------------------------------
  // ELIGIBILITY ROWS
  // ----------------------------------------------

  const eligibilityRows =
    [];

  for (
    const {
      source: q,
    } of batch
  ) {
    const databaseQuestionId =
      insertedBySourceId.get(
        q.id
      );

    if (!databaseQuestionId) {
      const ids =
        insertedQuestions.map(
          (row) => row.id
        );

      await supabase
        .from("questions")
        .delete()
        .in("id", ids);

      throw new Error(
        `Batch ${
          batchIndex + 1
        }: #${q.id} DB question ID eşleşmesi bulunamadı. Batch geri alındı.`
      );
    }

    for (
      const examType of
        q.examTypes
    ) {
      eligibilityRows.push({
        question_id:
          databaseQuestionId,
        exam_type:
          examType,
      });
    }
  }

  // ----------------------------------------------
  // ELIGIBILITY INSERT
  // ----------------------------------------------

  const {
    error:
      eligibilityInsertError,
  } =
    await supabase
      .from(
        "question_exam_eligibility"
      )
      .insert(
        eligibilityRows
      );

  if (
    eligibilityInsertError
  ) {
    const insertedIds =
      insertedQuestions.map(
        (row) => row.id
      );

    const {
      error:
        compensationError,
    } =
      await supabase
        .from("questions")
        .delete()
        .in(
          "id",
          insertedIds
        );

    if (
      compensationError
    ) {
      throw new Error(
        `KRİTİK HATA: eligibility INSERT başarısız ve compensation DELETE de başarısız.\n` +
        `Eligibility: ${eligibilityInsertError.message}\n` +
        `Compensation: ${compensationError.message}`
      );
    }

    throw new Error(
      `Batch ${
        batchIndex + 1
      } geri alındı. Eligibility INSERT başarısız: ${eligibilityInsertError.message}`
    );
  }

  totalInsertedQuestions +=
    insertedQuestions.length;

  totalInsertedEligibility +=
    eligibilityRows.length;

  console.log(
    `Batch ${
      batchIndex + 1
    } tamamlandı → ${insertedQuestions.length} soru / ${eligibilityRows.length} eligibility`
  );

  console.log("");
}

// ==================================================
// IMPORT SONUCU
// ==================================================

console.log("");
console.log(
  "=========================================="
);
console.log(
  "          IMPORT TAMAMLANDI"
);
console.log(
  "=========================================="
);
console.log(
  `Eklenen soru       : ${totalInsertedQuestions}`
);
console.log(
  `Eligibility kaydı : ${totalInsertedEligibility}`
);
console.log(
  `Batch sayısı       : ${batches.length}`
);
console.log(
  "=========================================="
);
console.log("");