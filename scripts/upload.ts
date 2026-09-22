import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { questions } from "../data/questions";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL bulunamadı.");
}

if (!serviceRoleKey) {
  throw new Error("SUPABASE_SERVICE_ROLE_KEY bulunamadı.");
}

const supabase = createClient(
  supabaseUrl,
  serviceRoleKey
);

/**
 * questions.ts category
 *        ↓
 * subjects.slug
 *
 * Buradaki eşleştirme merkezi tutulur.
 */
const subjectMap: Record<
  string,
  {
    name: string;
    slug: string;
  }
> = {
  "din-egitimi": {
    name: "Din Eğitimi",
    slug: "din-egitimi",
  },

  "din-felsefesi": {
    name: "Din Felsefesi",
    slug: "din-felsefesi",
  },

  "din-psikolojisi": {
    name: "Din Psikolojisi",
    slug: "din-psikolojisi",
  },

  "din-sosyolojisi": {
    name: "Din Sosyolojisi",
    slug: "din-sosyolojisi",
  },

  "dini-hitabet": {
    name: "Dini Hitabet",
    slug: "dini-hitabet",
  },

  "dinler-tarihi": {
    name: "Dinler Tarihi",
    slug: "dinler-tarihi",
  },

  "fikih": {
    name: "Fıkıh & İlmihal",
    slug: "fikih-ilmihal",
  },

  "hadis": {
    name: "Hadis & Usulü",
    slug: "hadis",
  },

  "islam-ahlaki": {
    name: "İslam Ahlakı",
    slug: "islam-ahlaki",
  },

  "islam-felsefesi": {
    name: "İslam Felsefesi",
    slug: "islam-felsefesi",
  },

  "islam-inanc-esaslari": {
    name: "İslam İnanç Esasları",
    slug: "islam-inanc-esaslari",
  },

  "islam-tarihi": {
    name: "İslam Tarihi",
    slug: "islam-tarihi",
  },

  "kelam": {
    name: "Kelam & Akait",
    slug: "kelam-akaid",
  },

  "kuran-bilgisi": {
    name: "Kur'an Bilgisi",
    slug: "kuran-bilgisi",
  },

  "mezhepler-tarihi": {
    name: "Mezhepler Tarihi",
    slug: "mezhepler-tarihi",
  },

  "siyer": {
    name: "Siyer",
    slug: "siyer",
  },

  "tefsir": {
    name: "Tefsir & Kur'an İlimleri",
    slug: "tefsir",
  },
};

async function loadSubjects() {
  const { data, error } = await supabase
    .from("subjects")
    .select("id, name, slug")
    .eq("is_active", true);

  if (error) {
    throw new Error(
      `Subjects okunamadı: ${error.message}`
    );
  }

  const subjectIds = new Map<string, string>();

  for (const subject of data ?? []) {
    subjectIds.set(subject.slug, subject.id);
  }

  return subjectIds;
}

async function uploadQuestions() {
  if (!questions || questions.length === 0) {
    console.log("⚠️ Aktarılacak soru bulunamadı.");
    return;
  }

  console.log(
    `\n📚 Kaynak dosyada ${questions.length} soru bulundu.`
  );

  // --------------------------------------------------
  // SUBJECT'LERİ YÜKLE
  // --------------------------------------------------

  const subjectIds = await loadSubjects();

  // --------------------------------------------------
  // KATEGORİLERİ KONTROL ET
  // --------------------------------------------------

  const categories = [
    ...new Set(
      questions.map((question) => question.category)
    ),
  ];

  console.log(
    `📂 ${categories.length} farklı kategori bulundu.`
  );

  for (const category of categories) {
    const mapping = subjectMap[category];

    if (!mapping) {
      throw new Error(
        `❌ Subject eşlemesi bulunamadı: "${category}"`
      );
    }

    const subjectId = subjectIds.get(mapping.slug);

    if (!subjectId) {
      throw new Error(
        `❌ subjects tablosunda bulunamadı: "${mapping.name}" (${mapping.slug})`
      );
    }
  }

  // --------------------------------------------------
  // MEVCUT SOURCE ID'LERİ KONTROL ET
  // --------------------------------------------------

  const sourceIds = questions.map(
    (question) => question.id
  );

  const { data: existingQuestions, error: existingError } =
    await supabase
      .from("questions")
      .select("id, source_id")
      .in("source_id", sourceIds);

  if (existingError) {
    throw new Error(
      `Mevcut sorular kontrol edilemedi: ${existingError.message}`
    );
  }

  const existingSourceIds = new Set(
    (existingQuestions ?? []).map(
      (question) => question.source_id
    )
  );

  const newQuestions = questions.filter(
    (question) => !existingSourceIds.has(question.id)
  );

  const skippedCount =
    questions.length - newQuestions.length;

  if (skippedCount > 0) {
    console.log(
      `⏭️ ${skippedCount} soru zaten mevcut, atlanacak.`
    );
  }

  if (newQuestions.length === 0) {
    console.log(
      "\n✅ Yeni soru yok. Veritabanında değişiklik yapılmadı."
    );
    return;
  }

  console.log(
    `⬆️ ${newQuestions.length} yeni soru aktarılacak.\n`
  );

  // --------------------------------------------------
  // SUPABASE ROW'LARINI OLUŞTUR
  // --------------------------------------------------

  const rows = newQuestions.map((question) => {
    const mapping = subjectMap[question.category];

    const subjectId = subjectIds.get(mapping.slug);

    if (!subjectId) {
      throw new Error(
        `Subject ID bulunamadı: ${mapping.slug}`
      );
    }

    return {
      source_id: question.id,

      subject: mapping.name,

      subject_id: subjectId,

      category: question.category,

      topic: null,

      unit_name:
        question.subCategory || null,

      text: question.question,

      options: question.options,

      correct_answer: question.correct,

      explanation:
        question.explanation || null,

      difficulty: "medium",

      is_active: true,

      tags: [
        question.category,
        question.subCategory,
      ].filter(Boolean),
    };
  });

  // --------------------------------------------------
  // TOPLU INSERT
  // --------------------------------------------------

  const { data, error } = await supabase
    .from("questions")
    .insert(rows)
    .select(
      "id, source_id, subject, category, unit_name"
    );

  if (error) {
    throw new Error(
      `❌ Sorular aktarılırken hata oluştu: ${error.message}`
    );
  }

  // --------------------------------------------------
  // SONUÇ
  // --------------------------------------------------

  console.log(
    `\n✅ ${data?.length ?? 0} yeni soru başarıyla aktarıldı.`
  );

  for (const question of data ?? []) {
    console.log(
      `✓ source_id=${question.source_id} | ${question.subject} | ${question.unit_name ?? "-"} | ${question.id}`
    );
  }

  if (skippedCount > 0) {
    console.log(
      `⏭️ ${skippedCount} mevcut soru tekrar eklenmedi.`
    );
  }
}

uploadQuestions().catch((error) => {
  console.error("\n❌ İŞLEM BAŞARISIZ");
  console.error(error.message);

  process.exit(1);
});