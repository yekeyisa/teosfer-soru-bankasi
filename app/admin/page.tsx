"use client";

import React, { useState, useEffect, useCallback } from "react";
import { 
  PlusCircle, 
  UploadCloud, 
  CheckCircle2, 
  Trash2, 
  Sparkles,
  ArrowLeft,
  Search,
  Check,
  Coins,
  Crown,
  ListChecks,
  Pencil,
  AlertTriangle
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";

interface QuestionItem {
  id: string | number;
  text: string;
  subject: string;
  category: string;
  options: Array<{ key: string; text: string }> | Record<string, string>;
  correct_answer: string;
  explanation: string;
  difficulty?: string;
}

const CATEGORIES = [
  { id: "tecvid", label: "Kur'an-ı Kerim & Tecvid" },
  { id: "tefsir", label: "Tefsir & Kur'an İlimleri" },
  { id: "hadis", label: "Hadis & Usulü" },
  { id: "fikih", label: "Fıkıh & İlmihal" },
  { id: "islam-hukuku", label: "İslam Hukuku" },
  { id: "kelam", label: "Kelam & Akait" },
  { id: "mezhepler", label: "İslam Mezhepleri Tarihi" },
  { id: "siyer", label: "Siyer-i Nebi" },
  { id: "islam-tarihi", label: "İslam Tarihi & Medeniyeti" },
  { id: "dinler-tarihi", label: "Dinler Tarihi" },
  { id: "din-felsefesi", label: "Din Felsefesi" },
  { id: "islam-felsefesi", label: "İslam Felsefesi" },
  { id: "din-sosyolojisi", label: "Din Sosyolojisi" },
  { id: "din-psikolojisi", label: "Din Psikolojisi" },
  { id: "din-egitimi", label: "Din Eğitimi & İletişim" },
];

const AVAILABLE_EXAMS = [
  { id: "dhbt", label: "DHBT" },
  { id: "mbsts", label: "MBSTS" },
  { id: "dkab", label: "DKAB ÖABT" },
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

export default function AdminQuestionsPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuth();

  useEffect(() => {
    if (authLoading) return; // oturum/profil durumu henüz yükleniyor

    if (!user) {
      router.replace("/");
      return;
    }

    // Kullanıcı var ancak profil sorgusu henüz tamamlanmadıysa rol kararı verme.
    if (!profile) return;

    if (profile.role !== "admin") {
      router.replace("/");
    }
  }, [authLoading, user, profile, router]);

  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [editingId, setEditingId] = useState<string | number | null>(null);

  // Form State
  const [course, setCourse] = useState(CATEGORIES[0].id);
  const [selectedExams, setSelectedExams] = useState<string[]>(["dhbt", "dkab", "mbsts"]);
  const [text, setText] = useState("");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");
  const [optE, setOptE] = useState("");
  const [correctAnswer, setCorrectAnswer] = useState("A");
  const [explanation, setExplanation] = useState("");
  const [difficulty, setDifficulty] = useState("medium");
  const [jsonInput, setJsonInput] = useState("");

  const fetchQuestions = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("questions")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && data) {
        setQuestions(data as QuestionItem[]);
      }
    } catch (err) {
      console.error("Sorular yüklenemedi:", err);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user || profile?.role !== "admin") return;

    const timeoutId = window.setTimeout(() => {
      void fetchQuestions();
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [authLoading, user, profile?.role, fetchQuestions]);

  if (authLoading || !user || profile?.role !== "admin") {
    return null;
  }

  const toggleExam = (id: string) => {
    setSelectedExams((prev) => 
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text || !optA || !optB || !optC || !optD || !optE) {
      alert("Lütfen soru metnini ve tüm 5 şıkkı eksiksiz doldurun!");
      return;
    }

    if (editingId === null && selectedExams.length === 0) {
      alert("Lütfen en az bir hedef sınav/kategori seçin!");
      return;
    }

    setLoading(true);
    try {
      const subjectLabel = CATEGORIES.find((c) => c.id === course)?.label || course;
      
      // Standardize 5'li seçenek JSON Dizisi
      const formattedOptions = [
        { key: "A", text: optA.trim() },
        { key: "B", text: optB.trim() },
        { key: "C", text: optC.trim() },
        { key: "D", text: optD.trim() },
        { key: "E", text: optE.trim() },
      ];

      // Hem seçili sınav kategorilerine hem de branş kategorisine ekle
      const targetCategories = Array.from(new Set([...selectedExams, course]));

      if (editingId !== null) {
        // DÜZENLEME MODU: sadece o tek satırı güncelle, kategori çoğaltma yapma
        const { error } = await supabase
          .from("questions")
          .update({
            text: text.trim(),
            subject: subjectLabel,
            category: course,
            options: formattedOptions,
            correct_answer: correctAnswer,
            explanation: explanation.trim() || "Detaylı çözüm kaydedildi.",
            difficulty: difficulty,
          })
          .eq("id", editingId);

        if (error) throw error;

        setMessage("Soru başarıyla güncellendi!");
        setEditingId(null);
      } else {
        const recordsToInsert = targetCategories.map((cat) => ({
          text: text.trim(),
          subject: subjectLabel,
          category: cat,
          options: formattedOptions,
          correct_answer: correctAnswer,
          explanation: explanation.trim() || "Detaylı çözüm kaydedildi.",
          difficulty: difficulty,
          is_active: true
        }));

        const { error } = await supabase.from("questions").insert(recordsToInsert);

        if (error) throw error;

        setMessage("Soru veritabanına başarıyla eklendi ve tüm sınav havuzlarına bağlandı!");
      }

      setText("");
      setOptA("");
      setOptB("");
      setOptC("");
      setOptD("");
      setOptE("");
      setExplanation("");
      fetchQuestions();
      setTimeout(() => setMessage(null), 4000);
    } catch (err: unknown) {
      alert(
        "Kayıt Hatası: " +
          getErrorMessage(err, "Bilinmeyen hata.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEditClick = (q: QuestionItem) => {
    setEditingId(q.id);
    setMode("single");
    setText(q.text || "");
    setCourse(q.category || CATEGORIES[0].id);
    setSelectedExams([]);
    setCorrectAnswer(q.correct_answer || "A");
    setExplanation(q.explanation || "");
    setDifficulty(q.difficulty || "medium");

    let opts: Array<{ key: string; text: string }> = [];
    if (Array.isArray(q.options)) {
      opts = q.options;
    } else if (typeof q.options === "object" && q.options !== null) {
      opts = Object.entries(q.options).map(([key, val]) => ({ key, text: String(val) }));
    }
    setOptA(opts.find((o) => o.key === "A")?.text || "");
    setOptB(opts.find((o) => o.key === "B")?.text || "");
    setOptC(opts.find((o) => o.key === "C")?.text || "");
    setOptD(opts.find((o) => o.key === "D")?.text || "");
    setOptE(opts.find((o) => o.key === "E")?.text || "");

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setText("");
    setOptA("");
    setOptB("");
    setOptC("");
    setOptD("");
    setOptE("");
    setExplanation("");
    setSelectedExams(["dhbt", "dkab", "mbsts"]);
  };

  const handleBulkUpload = async () => {
    setLoading(true);
    try {
      const parsed = JSON.parse(jsonInput);
      if (!Array.isArray(parsed)) {
        alert("Lütfen geçerli bir JSON DİZİSİ ([ { ... } ]) girin!");
        return;
      }

      const formattedData = parsed.flatMap((rawItem: unknown) => {
        if (
          !rawItem ||
          typeof rawItem !== "object" ||
          Array.isArray(rawItem)
        ) {
          return [];
        }

        const item = rawItem as Record<string, unknown>;
        let opts: unknown = item.options;

        if (
          !Array.isArray(opts) &&
          opts &&
          typeof opts === "object"
        ) {
          opts = Object.entries(
            opts as Record<string, unknown>
          ).map(([k, v]) => ({
            key: k,
            text: String(v),
          }));
        }

        const branchCategory = String(
          item.category || item.exam_type || "dhbt"
        ).toLowerCase();

        // JSON'da "exam_types": ["dhbt","mbsts"] verilirse onu kullan, yoksa
        // tekli ekleme formundaki varsayılana uygun olarak 3 sınavın hepsine dağıt.
        const examTypes: string[] =
          Array.isArray(item.exam_types) &&
          item.exam_types.length > 0
            ? item.exam_types.map((exam) =>
                String(exam).toLowerCase()
              )
            : ["dhbt", "mbsts", "dkab"];

        const targetCategories = Array.from(
          new Set([branchCategory, ...examTypes])
        );

        return targetCategories.map((cat) => ({
          text: item.text || item.question,
          subject: item.subject || item.course || "İslami İlimler",
          category: cat,
          options: opts,
          correct_answer:
            item.correct_answer || item.correct || "A",
          explanation: item.explanation || "",
          difficulty: item.difficulty || "medium",
          is_active: true,
        }));
      });

      const { error } = await supabase.from("questions").insert(formattedData);

      if (error) throw error;

      setMessage(`${parsed.length} soru başarıyla işlendi ve toplam ${formattedData.length} kategoriye (havuza) dağıtıldı!`);
      setJsonInput("");
      fetchQuestions();
      setTimeout(() => setMessage(null), 4000);
    } catch (err: unknown) {
      alert(
        "Toplu Yükleme Hatası: " +
          getErrorMessage(err, "Bilinmeyen hata.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string | number) => {
    if (!confirm("Bu soruyu veritabanından kalıcı olarak silmek istediğinize emin misiniz?")) return;

    try {
      const { error } = await supabase.from("questions").delete().eq("id", id);
      if (error) throw error;
      setQuestions((prev) => prev.filter((q) => q.id !== id));
    } catch (err: unknown) {
      alert(
        "Silme hatası: " +
          getErrorMessage(err, "Bilinmeyen hata.")
      );
    }
  };

  const filteredQuestions = questions.filter(
    (q) =>
      (q.text || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (q.subject || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (q.category || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#070a0f] text-white p-4 sm:p-8">
      <main className="max-w-6xl mx-auto space-y-8">
        
        {/* Üst Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link 
              href="/panel" 
              className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-white bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-xl transition-colors"
            >
              <ArrowLeft size={15} /> Panele Dön
            </Link>
            <Link 
              href="/admin/kredi" 
              className="inline-flex items-center gap-1.5 text-xs font-black text-[#C1A15D] hover:text-[#C1A15D] bg-[#C1A15D]/10 border border-[#C1A15D]/20 px-3.5 py-2 rounded-xl transition-colors"
            >
              <Coins size={14} /> Kredi Yönetim Paneli
            </Link>
            <Link
              href="/admin/premium"
              className="inline-flex items-center gap-1.5 text-xs font-black text-[#C1A15D] hover:text-[#C1A15D] bg-[#C1A15D]/10 border border-[#C1A15D]/20 px-3.5 py-2 rounded-xl transition-colors"
            >
              <Crown size={14} /> Premium Yönetimi
            </Link>
            <Link 
              href="/admin/denemeler" 
              className="inline-flex items-center gap-1.5 text-xs font-black text-[#C1A15D] hover:text-[#C1A15D] bg-[#C1A15D]/10 border border-[#C1A15D]/20 px-3.5 py-2 rounded-xl transition-colors"
              >
                <ListChecks size={14} /> Denemeler
              </Link>
            <Link
              href="/admin/icerik"
              className="inline-flex items-center gap-1.5 text-xs font-black text-[#C1A15D] hover:text-[#C1A15D] bg-[#C1A15D]/10 border border-[#C1A15D]/20 px-3.5 py-2 rounded-xl transition-colors"
            >
              İçerik Merkezi
            </Link>
            <Link
              href="/admin/kategoriler"
              className="inline-flex items-center gap-1.5 text-xs font-black text-[#C1A15D] hover:text-[#C1A15D] bg-[#C1A15D]/10 border border-[#C1A15D]/20 px-3.5 py-2 rounded-xl transition-colors"
            >
              <ListChecks size={14} /> Kategori Yönetimi
            </Link>
            <Link 
              href="/admin/raporlar" 
              className="inline-flex items-center gap-1.5 text-xs font-black text-rose-400 hover:text-rose-300 bg-rose-500/10 border border-rose-500/20 px-3.5 py-2 rounded-xl transition-colors"
            >
              <AlertTriangle size={14} /> Bildirilen Sorular
            </Link>
          </div>

          <div className="text-xs bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl text-slate-300">
            Veritabanındaki Toplam Soru: <strong className="text-[#C1A15D] font-mono">{questions.length}</strong>
          </div>
        </div>

        {/* Başlık */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C1A15D]/10 border border-[#C1A15D]/20 text-[#C1A15D] text-xs font-bold">
            <Sparkles size={14} /> Otomatik Dağıtımlı Soru Havuzu
          </div>
          <h1 className="text-3xl font-black">Admin Soru Yönetim Merkezi</h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            Buradan eklediğiniz sorular doğrudan Supabase `questions` tablosuna işlenir ve sınav motoruna dağıtılır.
          </p>
        </div>

        {message && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 size={18} /> {message}
          </div>
        )}

        {/* Mod Seçimi */}
        <div className="flex gap-2 border-b border-slate-800 pb-3">
          <button
            onClick={() => setMode("single")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              mode === "single"
                ? "bg-[#C1A15D] text-slate-950 shadow-md shadow-[#C1A15D]/20"
                : "bg-slate-900 text-slate-400 hover:text-white"
            }`}
          >
            <PlusCircle size={15} /> Tekli Soru Ekle
          </button>
          <button
            onClick={() => setMode("bulk")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              mode === "bulk"
                ? "bg-[#C1A15D] text-slate-950 shadow-md shadow-[#C1A15D]/20"
                : "bg-slate-900 text-slate-400 hover:text-white"
            }`}
          >
            <UploadCloud size={15} /> Toplu JSON Yükleme
          </button>
        </div>

        {/* TEKLİ SORU FORMU */}
        {mode === "single" && (
          <form onSubmit={handleAddSingle} className="bg-slate-900/50 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
            {editingId !== null && (
              <div className="p-3 rounded-xl bg-[#C1A15D]/10 border border-[#C1A15D]/30 text-[#C1A15D] text-xs font-bold flex items-center gap-2">
                <Pencil size={14} /> Düzenleme Modu — mevcut bir soruyu güncelliyorsun
              </div>
            )}
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Branş */}
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">Ders / Branş</label>
                <select
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.label}</option>
                  ))}
                </select>
              </div>

              {/* Hedef Sınavlar */}
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">Dahil Edilecek Sınav Havuzları</label>
                <div className="flex flex-wrap gap-2">
                  {AVAILABLE_EXAMS.map((ex) => {
                    const isChecked = selectedExams.includes(ex.id);
                    return (
                      <button
                        type="button"
                        key={ex.id}
                        onClick={() => toggleExam(ex.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          isChecked 
                            ? "bg-[#C1A15D] text-slate-950" 
                            : "bg-slate-950 border border-slate-800 text-slate-400"
                        }`}
                      >
                        {isChecked && <Check size={13} strokeWidth={3} />}
                        {ex.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Soru Metni */}
            <div>
              <label className="text-xs font-bold text-slate-300 mb-2 block">Soru Metni</label>
              <textarea
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Soru metnini buraya yazın..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
              />
            </div>

            {/* Şıklar */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-300 block">Seçenekler (A - E)</label>
              {[
                { label: "A", val: optA, set: setOptA },
                { label: "B", val: optB, set: setOptB },
                { label: "C", val: optC, set: setOptC },
                { label: "D", val: optD, set: setOptD },
                { label: "E", val: optE, set: setOptE },
              ].map((opt) => (
                <div key={opt.label} className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-xl bg-slate-800 font-black text-xs text-[#C1A15D] flex items-center justify-center shrink-0">
                    {opt.label}
                  </span>
                  <input
                    type="text"
                    value={opt.val}
                    onChange={(e) => opt.set(e.target.value)}
                    placeholder={`${opt.label} Şıkkı metni...`}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                  />
                </div>
              ))}
            </div>

            {/* Çözüm ve Doğru Cevap */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">Doğru Cevap</label>
                <select
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-[#C1A15D] font-bold focus:outline-none focus:border-[#C1A15D]/35"
                >
                  <option value="A">A Şıkkı</option>
                  <option value="B">B Şıkkı</option>
                  <option value="C">C Şıkkı</option>
                  <option value="D">D Şıkkı</option>
                  <option value="E">E Şıkkı</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 mb-2 block">Zorluk Seviyesi</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
                >
                  <option value="easy">Kolay</option>
                  <option value="medium">Orta</option>
                  <option value="hard">Zor</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 mb-2 block">Çözüm & Akademik Açıklama</label>
              <textarea
                rows={3}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Kullanıcıya gösterilecek çözüm gerekçesi ve kaynakça..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-3.5 bg-[#C1A15D] hover:bg-[#b0914d] text-slate-950 font-black text-xs rounded-2xl shadow-lg shadow-[#C1A15D]/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {editingId !== null ? (
                  <Pencil size={16} />
                ) : (
                  <PlusCircle size={16} />
                )}
                <span>
                  {loading
                    ? "Kaydediliyor..."
                    : editingId !== null
                    ? "Değişiklikleri Kaydet"
                    : "Soruyu Kaydet ve Havuzlara Dağıt"}
                </span>
              </button>
              {editingId !== null && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="px-6 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-black text-xs rounded-2xl transition-all cursor-pointer"
                >
                  İptal
                </button>
              )}
            </div>
          </form>
        )}

        {/* TOPLU JSON YÜKLEME */}
        {mode === "bulk" && (
          <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-4">
            <div className="text-xs text-slate-400 leading-relaxed">
              Soruları toplu eklemek için JSON dizisi formatında yapıştırın:
            </div>
            <div className="text-[10px] text-slate-500 leading-relaxed">
              Her soru varsayılan olarak <strong className="text-[#C1A15D]">DHBT + MBSTS + DKAB</strong> havuzlarının hepsine ve kendi branşına otomatik dağıtılır. Sadece belirli sınavlara eklemek istersen JSON’a opsiyonel <code className="text-emerald-400">{'"exam_types": ["dhbt","mbsts"]'}</code> alanı ekleyebilirsin.
            </div>
            <textarea
              rows={10}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder={`[
  {
    "category": "tefsir",
    "subject": "Tefsir & Kur'an İlimleri",
    "text": "Kur'an-ı Kerim'in ilk toplatılması hangi halife dönemindedir?",
    "options": [
      { "key": "A", "text": "Hz. Ebu Bekir" },
      { "key": "B", "text": "Hz. Osman" },
      { "key": "C", "text": "Hz. Ali" },
      { "key": "D", "text": "Hz. Ömer" }
    ],
    "correct_answer": "A",
    "explanation": "Yemame savaşı sonrası Hz. Ebu Bekir tarafından toplatılmıştır.",
    "exam_types": ["dhbt", "mbsts", "dkab"]
  }
]`}
              className="w-full font-mono bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-emerald-400 focus:outline-none focus:border-[#C1A15D]/35"
            />
            <button
              onClick={handleBulkUpload}
              disabled={loading || !jsonInput.trim()}
              className="w-full py-3.5 bg-[#C1A15D] hover:bg-[#b0914d] text-slate-950 font-black text-xs rounded-2xl shadow-lg shadow-[#C1A15D]/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <UploadCloud size={16} />
              <span>{loading ? "Aktarılıyor..." : "Toplu Soruları Havuza Aktar"}</span>
            </button>
          </div>
        )}

        {/* LİSTELEME & ARAMA */}
        <div className="space-y-4 pt-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-white">Veritabanındaki Sorular ({filteredQuestions.length})</h2>
              <p className="text-xs text-slate-400">Supabase üzerinden anlık listelenen aktif sorular</p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Soru metni veya ders ara..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white focus:outline-none focus:border-[#C1A15D]/35"
              />
            </div>
          </div>

          <div className="space-y-3">
            {filteredQuestions.map((q, idx) => {
              // Options parse
              let renderedOptions: Array<{ key: string; text: string }> = [];
              if (Array.isArray(q.options)) {
                renderedOptions = q.options;
              } else if (typeof q.options === "object" && q.options !== null) {
                renderedOptions = Object.entries(q.options).map(([key, text]) => ({ key, text: String(text) }));
              }

              return (
                <div
                  key={q.id}
                  className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 space-y-3 relative group hover:border-slate-700 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-[#C1A15D]/10 text-[#C1A15D] border border-[#C1A15D]/20 rounded-md uppercase">
                        {q.subject || q.category}
                      </span>
                      <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded border border-slate-700 uppercase">
                        {q.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEditClick(q)}
                        className="text-slate-500 hover:text-[#C1A15D] p-1.5 rounded-lg hover:bg-[#b0914d]/10 transition-colors cursor-pointer"
                        title="Soruyu Düzenle"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(q.id)}
                        className="text-slate-500 hover:text-rose-400 p-1.5 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Veritabanından Sil"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-200 font-medium leading-relaxed">
                    <strong className="text-[#C1A15D] mr-1.5">S#{idx + 1}:</strong>
                    {q.text}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 pt-2 text-[11px]">
                    {renderedOptions.map((opt) => (
                      <div
                        key={opt.key}
                        className={`p-2 rounded-xl border ${
                          opt.key === q.correct_answer
                            ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-300 font-bold"
                            : "bg-slate-950/50 border-slate-800 text-slate-400"
                        }`}
                      >
                        <strong className="mr-1">{opt.key})</strong> {opt.text}
                      </div>
                    ))}
                  </div>

                  {q.explanation && (
                    <div className="text-[11px] text-slate-400 bg-slate-950/40 p-2.5 rounded-xl border border-white/5">
                      <strong className="text-[#C1A15D]/80">Çözüm Notu:</strong> {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </main>
    </div>
  );
}
