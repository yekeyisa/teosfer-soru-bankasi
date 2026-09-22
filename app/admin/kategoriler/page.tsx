"use client";

import React, { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Edit3, Loader2, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
// @ts-ignore
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";

type Scope = "general_exam" | "branch_exam" | "branch_test";
type SelectionMode = "difficulty" | "tags" | "difficulty_and_tags" | "mixed";

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  scope: Scope;
  exam_type: string | null;
  is_active: boolean;
  sort_order: number;
  selection_mode: SelectionMode;
  difficulty: string | null;
  required_tags: string[] | null;
  easy_percentage: number | null;
  medium_percentage: number | null;
  hard_percentage: number | null;
}

interface CategoryForm {
  name: string;
  slug: string;
  scope: Scope;
  exam_type: string;
  sort_order: string;
  selection_mode: SelectionMode;
  difficulty: string;
  required_tags: string;
  easy_percentage: string;
  medium_percentage: string;
  hard_percentage: string;
  is_active: boolean;
}

const EMPTY_FORM: CategoryForm = {
  name: "",
  slug: "",
  scope: "branch_test",
  exam_type: "",
  sort_order: "10",
  selection_mode: "difficulty",
  difficulty: "easy",
  required_tags: "",
  easy_percentage: "30",
  medium_percentage: "50",
  hard_percentage: "20",
  is_active: true,
};

const scopeLabels: Record<Scope, string> = {
  general_exam: "Genel Deneme",
  branch_exam: "Branş Denemesi",
  branch_test: "Branş Testi",
};

const modeLabels: Record<SelectionMode, string> = {
  difficulty: "Zorluk",
  tags: "Etiket",
  difficulty_and_tags: "Zorluk + Etiket",
  mixed: "Karma dağılım",
};

function slugify(value: string) {
  return value
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function AdminCategoriesPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuth();
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [form, setForm] = useState<CategoryForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/");
      return;
    }
    // AuthContext profil bilgisini oturumdan hemen sonra ayrı bir çağrıyla yükler.
    // Profil gelmeden yönlendirme yapılırsa admin kullanıcı ana sayfaya atılır.
    if (!profile) return;
    if (profile.role !== "admin") router.replace("/");
  }, [authLoading, profile, router, user]);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: queryError } = await supabase
      .from("test_categories")
      .select("*")
      .order("scope", { ascending: true })
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (queryError) setError(queryError.message);
    else setRows((data || []) as CategoryRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!authLoading && user && profile?.role === "admin") void fetchRows();
  }, [authLoading, fetchRows, profile?.role, user]);

  const update = (key: keyof CategoryForm, value: string | boolean) => {
    setForm((current) => ({ ...current, [key]: value } as CategoryForm));
  };

  const startNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setMessage(null);
  };

  const startEdit = (row: CategoryRow) => {
    setEditingId(row.id);
    setForm({
      name: row.name,
      slug: row.slug,
      scope: row.scope,
      exam_type: row.exam_type || "",
      sort_order: String(row.sort_order ?? 10),
      selection_mode: row.selection_mode,
      difficulty: row.difficulty || "easy",
      required_tags: (row.required_tags || []).join(", "),
      easy_percentage: String(row.easy_percentage ?? 30),
      medium_percentage: String(row.medium_percentage ?? 50),
      hard_percentage: String(row.hard_percentage ?? 20),
      is_active: row.is_active,
    });
    setError(null);
    setMessage(null);
    window.setTimeout(() => {
      formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  };

  const handleDelete = async (row: CategoryRow) => {
    if (!window.confirm(`"${row.name}" kategorisini silmek istediğinize emin misiniz?`)) return;

    setError(null);
    setMessage(null);
    const { count, error: usageError } = await supabase
      .from("exam_tests")
      .select("id", { count: "exact", head: true })
      .eq("category_id", row.id);

    if (usageError) {
      setError(usageError.message);
      return;
    }
    if ((count || 0) > 0) {
      setError(`Bu kategori ${count} denemede kullanılıyor. İçerik bağlantıları bozulmaması için silinemez; pasife alabilirsiniz.`);
      return;
    }

    const { error: deleteError } = await supabase.from("test_categories").delete().eq("id", row.id);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    setMessage("Kategori silindi.");
    if (editingId === row.id) startNew();
    await fetchRows();
  };

  const needsTags = form.selection_mode === "tags" || form.selection_mode === "difficulty_and_tags";
  const needsDifficulty = form.selection_mode === "difficulty" || form.selection_mode === "difficulty_and_tags";
  const needsPercentages = form.selection_mode === "mixed";
  const percentageTotal = useMemo(
    () => [form.easy_percentage, form.medium_percentage, form.hard_percentage].reduce((sum, value) => sum + (Number(value) || 0), 0),
    [form.easy_percentage, form.medium_percentage, form.hard_percentage]
  );

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const name = form.name.trim();
    const slug = slugify(form.slug.trim() || name);
    const tags = form.required_tags.split(",").map((tag) => tag.trim()).filter(Boolean);
    if (!name || !slug) return setError("Kategori adı ve slug zorunludur.");
    if (needsTags && tags.length === 0) return setError("Bu seçim modu için en az bir etiket girin.");
    if (needsPercentages && percentageTotal !== 100) return setError("Karma dağılım yüzdeleri toplamı 100 olmalıdır.");

    setSaving(true);
    const payload = {
      name,
      slug,
      scope: form.scope,
      exam_type: form.exam_type || null,
      sort_order: Number(form.sort_order) || 0,
      selection_mode: form.selection_mode,
      difficulty: needsDifficulty ? form.difficulty : null,
      required_tags: needsTags ? tags : null,
      easy_percentage: needsPercentages ? Number(form.easy_percentage) : null,
      medium_percentage: needsPercentages ? Number(form.medium_percentage) : null,
      hard_percentage: needsPercentages ? Number(form.hard_percentage) : null,
      is_active: form.is_active,
    };
    const wasEditing = Boolean(editingId);
    const result = editingId
      ? await supabase.from("test_categories").update(payload).eq("id", editingId)
      : await supabase.from("test_categories").insert(payload);
    setSaving(false);
    if (result.error) return setError(result.error.message);
    startNew();
    await fetchRows();
    setMessage(wasEditing ? "Kategori güncellendi." : "Kategori oluşturuldu.");
  };

  if (authLoading || !user || profile?.role !== "admin") {
    return <div className="min-h-[60vh] flex items-center justify-center text-slate-400"><Loader2 className="animate-spin" /></div>;
  }

  return (
    <div className="min-h-screen bg-[#070a0f] text-white p-4 sm:p-8">
      <main className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white"><ArrowLeft size={15} /> Soru Yönetimine Dön</Link>
            <Link href="/admin/denemeler" className="inline-flex items-center gap-2 rounded-xl border border-[#C1A15D]/20 bg-[#C1A15D]/10 px-3.5 py-2 text-xs font-bold text-[#C1A15D]">Denemeler</Link>
          </div>
          <button type="button" onClick={fetchRows} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300"><RefreshCw size={14} /> Yenile</button>
        </div>

        <div>
          <div className="inline-flex rounded-full border border-[#C1A15D]/20 bg-[#C1A15D]/10 px-3 py-1 text-xs font-bold text-[#C1A15D]">ADMIN · İçerik Yapısı</div>
          <h1 className="mt-3 text-3xl font-black">Kategori Yönetimi</h1>
          <p className="mt-2 text-sm text-slate-400">Deneme ve branş testlerinde kullanılacak kategorileri oluşturun. Kategori silinmez; gerektiğinde pasife alınır.</p>
        </div>

        {(message || error) && <div className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"}`}>{error || message}</div>}

        <section ref={formSectionRef} className="rounded-2xl border border-slate-800 bg-[#0d1623] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">{editingId ? "Kategoriyi Düzenle" : "Yeni Kategori"}</h2>{editingId && <button type="button" onClick={startNew} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"><X size={14} /> Vazgeç</button>}</div>
          <form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-bold text-slate-400">Kategori adı<input value={form.name} onChange={(e) => update("name", e.target.value)} onBlur={() => !form.slug && update("slug", slugify(form.name))} placeholder="ÖSYM Tarzı" className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white outline-none focus:border-[#C1A15D]/35" /></label>
            <label className="text-xs font-bold text-slate-400">Slug<input value={form.slug} onChange={(e) => update("slug", slugify(e.target.value))} placeholder="osym-tarzi" className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white outline-none focus:border-[#C1A15D]/35" /></label>
            <label className="text-xs font-bold text-slate-400">Kapsam<select value={form.scope} onChange={(e) => update("scope", e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white"><option value="general_exam">Genel Deneme</option><option value="branch_exam">Branş Denemesi</option><option value="branch_test">Branş Testi</option></select></label>
            <label className="text-xs font-bold text-slate-400">Sınav<select value={form.exam_type} onChange={(e) => update("exam_type", e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white"><option value="">Tüm sınavlar</option><option value="dhbt">DHBT</option><option value="dkab">DKAB</option><option value="mbsts">MBSTS</option></select></label>
            <label className="text-xs font-bold text-slate-400">Seçim mantığı<select value={form.selection_mode} onChange={(e) => update("selection_mode", e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white">{Object.entries(modeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="text-xs font-bold text-slate-400">Sıra<input type="number" min="0" value={form.sort_order} onChange={(e) => update("sort_order", e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white" /></label>
            {needsDifficulty && <label className="text-xs font-bold text-slate-400">Zorluk<select value={form.difficulty} onChange={(e) => update("difficulty", e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white"><option value="easy">Kolay</option><option value="medium">Orta</option><option value="hard">Zor</option></select></label>}
            {needsTags && <label className="text-xs font-bold text-slate-400">Gerekli etiketler<input value={form.required_tags} onChange={(e) => update("required_tags", e.target.value)} placeholder="osym-tarzi, yeni" className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white" /><span className="mt-1 block text-[11px] font-normal text-slate-500">Virgülle ayırın.</span></label>}
            {needsPercentages && <div className="sm:col-span-2 grid gap-4 sm:grid-cols-3"><label className="text-xs font-bold text-slate-400">Kolay %<input type="number" min="0" max="100" value={form.easy_percentage} onChange={(e) => update("easy_percentage", e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white" /></label><label className="text-xs font-bold text-slate-400">Orta %<input type="number" min="0" max="100" value={form.medium_percentage} onChange={(e) => update("medium_percentage", e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white" /></label><label className="text-xs font-bold text-slate-400">Zor %<input type="number" min="0" max="100" value={form.hard_percentage} onChange={(e) => update("hard_percentage", e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white" /><span className={`mt-1 block text-[11px] font-normal ${percentageTotal === 100 ? "text-emerald-400" : "text-rose-400"}`}>Toplam: {percentageTotal}%</span></label></div>}
            <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={form.is_active} onChange={(e) => update("is_active", e.target.checked)} className="h-4 w-4 accent-[#C1A15D]" /> Öğrenciler için aktif</label>
            <div className="sm:col-span-2 flex justify-end"><button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#C1A15D] px-5 py-3 text-sm font-black text-slate-950 disabled:opacity-50">{saving ? <Loader2 size={16} className="animate-spin" /> : editingId ? <Save size={16} /> : <Plus size={16} />}{editingId ? "Kaydet" : "Kategori Oluştur"}</button></div>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-[#0d1623] p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">Kategoriler ({rows.length})</h2><span className="text-xs text-slate-500">Pasif kategoriler öğrencide görünmez.</span></div><div className="mt-4 space-y-3">{loading ? <div className="flex justify-center py-10 text-slate-400"><Loader2 className="animate-spin" /></div> : rows.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">Henüz kategori bulunamadı.</p> : rows.map((row) => <div key={row.id} className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#070d18] p-4 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><span className="font-bold">{row.name}</span><span className="rounded-md bg-slate-800 px-2 py-1 text-[10px] font-bold text-slate-300">{scopeLabels[row.scope]}</span><span className={`rounded-md px-2 py-1 text-[10px] font-bold ${row.is_active ? "bg-emerald-500/10 text-emerald-300" : "bg-slate-800 text-slate-500"}`}>{row.is_active ? "Aktif" : "Pasif"}</span></div><p className="mt-1 text-xs text-slate-500">{row.slug} · {row.exam_type?.toUpperCase() || "Tüm sınavlar"} · {modeLabels[row.selection_mode]}</p></div><div className="flex items-center gap-2"><button type="button" onClick={() => startEdit(row)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 hover:text-white"><Edit3 size={14} /> Düzenle</button><button type="button" onClick={() => handleDelete(row)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20"><Trash2 size={14} /> Sil</button></div></div>)}</div></section>
      </main>
    </div>
  );
}
