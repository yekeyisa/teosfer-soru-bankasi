"use client";

import React, { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Edit3, Loader2, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";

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
  parent_category_id: string | null;
  subject_id: string | null;
}

interface SubjectRow {
  id: string;
  name: string;
  slug: string;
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
  subject_id: string;
  parent_category_id: string;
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
  subject_id: "",
  parent_category_id: "",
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
  const { confirm } = useAppFeedback();
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [expandedCategoryIds, setExpandedCategoryIds] =
    useState<Set<string>>(new Set());
  const [expandedScopes, setExpandedScopes] =
    useState<Set<Scope>>(new Set());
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

    const [
      categoryResult,
      subjectResult,
    ] = await Promise.all([
      supabase
        .from("test_categories")
        .select("*")
        .order("scope", { ascending: true })
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("subjects")
        .select("id,name,slug")
        .order("name", { ascending: true }),
    ]);

    const queryError =
      categoryResult.error ||
      subjectResult.error;

    if (queryError) {
      setError(queryError.message);
      setLoading(false);
      return;
    }

    setError(null);

    const nextRows =
      (categoryResult.data || []) as CategoryRow[];

    const nextSubjects =
      (subjectResult.data || []) as SubjectRow[];

    setRows(nextRows);
    setSubjects(nextSubjects);

    setSelectedSubjectId((current) => {
      if (
        current &&
        nextSubjects.some(
          (subject) =>
            subject.id === current
        )
      ) {
        return current;
      }

      const subjectIdsWithCategories =
        new Set(
          nextRows
            .filter(
              (row) =>
                row.scope === "branch_test" &&
                row.subject_id
            )
            .map(
              (row) =>
                String(row.subject_id)
            )
        );

      const firstUsedSubject =
        nextSubjects.find(
          (subject) =>
            subjectIdsWithCategories.has(
              subject.id
            )
        );

      return (
        firstUsedSubject?.id ||
        nextSubjects[0]?.id ||
        ""
      );
    });

    setLoading(false);
  }, []);

  useEffect(() => {
    if (!authLoading && user && profile?.role === "admin") void (async () => { await fetchRows(); })();
  }, [authLoading, fetchRows, profile?.role, user]);

  const update = (key: keyof CategoryForm, value: string | boolean) => {
    setForm((current) => ({ ...current, [key]: value } as CategoryForm));
  };

  const startNew = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      subject_id: selectedSubjectId,
    });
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
      subject_id: row.subject_id || "",
      parent_category_id: row.parent_category_id || "",
      is_active: row.is_active,
    });
    setError(null);
    setMessage(null);
    window.setTimeout(() => {
      formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  };

  const handleDelete = async (row: CategoryRow) => {
    const confirmed = await confirm({
      title: "Kategoriyi Sil",
      description: `"${row.name}" kategorisini silmek istediğinize emin misiniz?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      tone: "danger",
    });
    if (!confirmed) return;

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
    setLoading(true);
    await fetchRows();
  };

  const needsTags = form.selection_mode === "tags" || form.selection_mode === "difficulty_and_tags";
  const needsDifficulty = form.selection_mode === "difficulty" || form.selection_mode === "difficulty_and_tags";
  const needsPercentages = form.selection_mode === "mixed";
  const percentageTotal = useMemo(
    () => [form.easy_percentage, form.medium_percentage, form.hard_percentage].reduce((sum, value) => sum + (Number(value) || 0), 0),
    [form.easy_percentage, form.medium_percentage, form.hard_percentage]
  );

  const editingHasChildren = Boolean(
    editingId &&
      rows.some(
        (row) =>
          row.parent_category_id ===
          editingId
      )
  );

  const parentOptions = useMemo(
    () =>
      rows.filter(
        (row) =>
          row.scope === "branch_test" &&
          row.subject_id === form.subject_id &&
          !row.parent_category_id &&
          row.id !== editingId
      ),
    [
      editingId,
      form.subject_id,
      rows,
    ]
  );

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const name = form.name.trim();
    const slug = slugify(form.slug.trim() || name);
    const tags = form.required_tags.split(",").map((tag) => tag.trim()).filter(Boolean);
    if (!name || !slug) return setError("Kategori adı ve slug zorunludur.");

    const isBranchTest =
      form.scope === "branch_test";

    if (
      isBranchTest &&
      !form.subject_id
    ) {
      return setError(
        "Branş Testi kategorisi için branş seçimi zorunludur."
      );
    }

    if (needsTags && tags.length === 0) return setError("Bu seçim modu için en az bir etiket girin.");
    if (needsPercentages && percentageTotal !== 100) return setError("Karma dağılım yüzdeleri toplamı 100 olmalıdır.");

    setSaving(true);
    const payload = {
      name,
      slug,
      scope: form.scope,
      exam_type:
        isBranchTest
          ? null
          : form.exam_type || null,
      subject_id:
        isBranchTest
          ? form.subject_id
          : null,
      parent_category_id:
        isBranchTest &&
        form.parent_category_id
          ? form.parent_category_id
          : null,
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
    setLoading(true);
    await fetchRows();
    setMessage(wasEditing ? "Kategori güncellendi." : "Kategori oluşturuldu.");
  };

  const toggleScope = (
    scope: Scope
  ) => {
    setExpandedScopes(
      (current) => {
        const next =
          new Set(current);

        if (next.has(scope)) {
          next.delete(scope);
        } else {
          next.add(scope);
        }

        return next;
      }
    );
  };

  const toggleCategory = (
    categoryId: string
  ) => {
    setExpandedCategoryIds(
      (current) => {
        const next =
          new Set(current);

        if (next.has(categoryId)) {
          next.delete(categoryId);
        } else {
          next.add(categoryId);
        }

        return next;
      }
    );
  };

  const renderCategoryActions = (
    row: CategoryRow
  ) => (
    <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={() => startEdit(row)}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
      >
        <Edit3
          size={14}
          aria-hidden="true"
        />
        {"D\u00fczenle"}
      </button>

      <button
        type="button"
        onClick={() => handleDelete(row)}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 transition-colors hover:bg-rose-500/20"
      >
        <Trash2
          size={14}
          aria-hidden="true"
        />
        Sil
      </button>
    </div>
  );

  if (authLoading || !user || profile?.role !== "admin") {
    return <div className="min-h-[60vh] flex items-center justify-center text-slate-400"><Loader2 className="animate-spin" /></div>;
  }

  return (
    <div className="min-h-screen bg-[#070a0f] text-white p-4 sm:p-8">
      <main className="max-w-6xl mx-auto space-y-6">
        <div className="flex justify-end">
          <button type="button" onClick={() => { setLoading(true); setError(null); void fetchRows(); }} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300"><RefreshCw size={14} /> Yenile</button>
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
            <label className="text-xs font-bold text-slate-400">
              Kapsam
              <select
                value={form.scope}
                onChange={(e) => {
                  const nextScope =
                    e.target.value as Scope;

                  setForm((current) => ({
                    ...current,
                    scope: nextScope,
                    subject_id:
                      nextScope === "branch_test"
                        ? current.subject_id ||
                          selectedSubjectId
                        : "",
                    parent_category_id:
                      nextScope === "branch_test"
                        ? current.parent_category_id
                        : "",
                  }));
                }}
                className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white"
              >
                <option value="general_exam">
                  Genel Deneme
                </option>
                <option value="branch_exam">
                  {"Bran\u015f Denemesi"}
                </option>
                <option value="branch_test">
                  {"Bran\u015f Testi"}
                </option>
              </select>
            </label>

            {form.scope === "branch_test" ? (
              <>
                <label className="text-xs font-bold text-slate-400">
                  {"Bran\u015f"}
                  <select
                    value={form.subject_id}
                    disabled={editingHasChildren}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        subject_id:
                          e.target.value,
                        parent_category_id:
                          "",
                      }))
                    }
                    className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">
                      {"Bran\u015f se\u00e7in"}
                    </option>

                    {subjects.map(
                      (subject) => (
                        <option
                          key={subject.id}
                          value={subject.id}
                        >
                          {subject.name}
                        </option>
                      )
                    )}
                  </select>

                  {editingHasChildren ? (
                    <span className="mt-1 block text-[11px] font-normal text-slate-500">
                      {"Alt kategorileri bulunan ana kategorinin bran\u015f\u0131 de\u011fi\u015ftirilemez."}
                    </span>
                  ) : null}
                </label>

                <label className="text-xs font-bold text-slate-400">
                  {"\u00dcst kategori"}
                  <select
                    value={
                      form.parent_category_id
                    }
                    disabled={
                      !form.subject_id ||
                      editingHasChildren
                    }
                    onChange={(e) =>
                      update(
                        "parent_category_id",
                        e.target.value
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-3 text-sm text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">
                      {"Ana kategori"}
                    </option>

                    {parentOptions.map(
                      (parent) => (
                        <option
                          key={parent.id}
                          value={parent.id}
                        >
                          {parent.name}
                        </option>
                      )
                    )}
                  </select>
                </label>
              </>
            ) : null}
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

        <section className="rounded-2xl border border-slate-800 bg-[#0d1623] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Kategoriler ({rows.length})</h2>
            <span className="text-xs text-slate-500">
              {"Pasif kategoriler \u00f6\u011frencide g\u00f6r\u00fcnmez."}
            </span>
          </div>

          {loading ? (
            <div className="flex justify-center py-10 text-slate-400">
              <Loader2 className="animate-spin" />
            </div>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {"Hen\u00fcz kategori bulunamad\u0131."}
            </p>
          ) : (
            <div className="mt-5 space-y-6">
              {(["general_exam", "branch_exam", "branch_test"] as Scope[]).map(
                (scope) => {
                  const scopedRows =
                    rows.filter(
                      (row) =>
                        row.scope === scope
                    );

                  const selectedBranchRows =
                    scope === "branch_test"
                      ? scopedRows.filter(
                          (row) =>
                            row.subject_id ===
                            selectedSubjectId
                        )
                      : [];

                  const topLevelRows =
                    scope === "branch_test"
                      ? selectedBranchRows.filter(
                          (row) =>
                            !row.parent_category_id
                        )
                      : [];

                  const selectedSubject =
                    scope === "branch_test"
                      ? subjects.find(
                          (subject) =>
                            subject.id ===
                            selectedSubjectId
                        ) || null
                      : null;

                  const isScopeExpanded =
                    expandedScopes.has(scope);

                  return (
                    <div
                      key={scope}
                      className="rounded-2xl border border-slate-800 bg-[#09111d] p-4"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          toggleScope(scope)
                        }
                        aria-expanded={
                          isScopeExpanded
                        }
                        className="group flex w-full items-center justify-between gap-4 border-b border-slate-800 pb-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#C1A15D]/35"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-400 transition-colors group-hover:text-white">
                            <ChevronDown
                              size={17}
                              strokeWidth={2}
                              aria-hidden="true"
                              className={`transition-transform duration-200 ${
                                isScopeExpanded
                                  ? "rotate-180"
                                  : ""
                              }`}
                            />
                          </span>

                          <div className="min-w-0">
                            <h3 className="text-sm font-black text-white">
                              {scopeLabels[scope]}
                            </h3>

                            {scope === "branch_test" ? (
                              <p className="mt-1 text-[11px] text-slate-500">
                                {"Ana kategoriler ve alt kategoriler hiyerar\u015fik olarak g\u00f6sterilir."}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <span className="shrink-0 rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-400">
                          {scope === "branch_test"
                            ? `${topLevelRows.length} ana \u00b7 ${selectedBranchRows.length} toplam`
                            : `${scopedRows.length} kategori`}
                        </span>
                      </button>

                      <div
                        className={
                          isScopeExpanded
                            ? "block"
                            : "hidden"
                        }
                      >
                      {scope === "branch_test" ? (
                        <>
                          <div className="mt-4 rounded-xl border border-slate-800 bg-[#070d18] p-4">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                              <label className="min-w-0 flex-1 text-xs font-bold text-slate-400">
                                {"Bran\u015f se\u00e7"}
                                <select
                                  value={
                                    selectedSubjectId
                                  }
                                  onChange={(e) => {
                                    setSelectedSubjectId(
                                      e.target.value
                                    );
                                    setExpandedCategoryIds(
                                      new Set()
                                    );
                                  }}
                                  className="mt-2 w-full rounded-xl border border-slate-700 bg-[#09111d] px-3 py-3 text-sm font-bold text-white outline-none focus:border-[#C1A15D]/40"
                                >
                                  {subjects.map(
                                    (subject) => (
                                      <option
                                        key={
                                          subject.id
                                        }
                                        value={
                                          subject.id
                                        }
                                      >
                                        {
                                          subject.name
                                        }
                                      </option>
                                    )
                                  )}
                                </select>
                              </label>

                              <div className="shrink-0 text-left sm:text-right">
                                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600">
                                  {"G\u00f6r\u00fcnt\u00fclenen bran\u015f"}
                                </p>
                                <p className="mt-1 text-sm font-black text-slate-200">
                                  {selectedSubject?.name ||
                                    "-"}
                                </p>
                              </div>
                            </div>
                          </div>

                          {topLevelRows.length ===
                          0 ? (
                            <div className="mt-4 rounded-xl border border-dashed border-slate-700 bg-[#070d18] px-4 py-8 text-center">
                              <p className="text-sm font-bold text-slate-300">
                                {"Bu bran\u015f i\u00e7in hen\u00fcz kategori olu\u015fturulmad\u0131."}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {"Yeni kategori formundan bu bran\u015f\u0131 se\u00e7erek ilk ana kategoriyi olu\u015fturabilirsiniz."}
                              </p>
                            </div>
                          ) : (
                            <div className="mt-4 space-y-4">
                              {topLevelRows.map(
                            (parent) => {
                              const children =
                                selectedBranchRows.filter(
                                  (row) =>
                                    row.parent_category_id ===
                                    parent.id
                                );

                              const isExpanded =
                                expandedCategoryIds.has(
                                  parent.id
                                );

                              return (
                                <section
                                  key={parent.id}
                                  className="overflow-hidden rounded-2xl border border-slate-800 bg-[#070d18]"
                                >
                                  <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                                    {children.length > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleCategory(
                                            parent.id
                                          )
                                        }
                                        aria-expanded={
                                          isExpanded
                                        }
                                        className="group flex min-w-0 flex-1 items-start gap-3 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[#C1A15D]/35"
                                      >
                                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-400 transition-colors group-hover:text-white">
                                          <ChevronDown
                                            size={16}
                                            strokeWidth={2}
                                            aria-hidden="true"
                                            className={`transition-transform duration-200 ${
                                              isExpanded
                                                ? "rotate-180"
                                                : ""
                                            }`}
                                          />
                                        </span>

                                        <div className="min-w-0">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-black text-white">
                                              {parent.name}
                                            </span>

                                            <span
                                              className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                                                parent.is_active
                                                  ? "bg-emerald-500/10 text-emerald-300"
                                                  : "bg-slate-800 text-slate-500"
                                              }`}
                                            >
                                              {parent.is_active
                                                ? "Aktif"
                                                : "Pasif"}
                                            </span>

                                            <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-400">
                                              {children.length}{" "}
                                              {"alt kategori"}
                                            </span>
                                          </div>

                                          <p className="mt-1.5 break-all text-[11px] text-slate-500">
                                            {parent.slug}
                                          </p>
                                        </div>
                                      </button>
                                    ) : (
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="font-black text-white">
                                            {parent.name}
                                          </span>

                                          <span
                                            className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                                              parent.is_active
                                                ? "bg-emerald-500/10 text-emerald-300"
                                                : "bg-slate-800 text-slate-500"
                                            }`}
                                          >
                                            {parent.is_active
                                              ? "Aktif"
                                              : "Pasif"}
                                          </span>

                                          <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-400">
                                            {"Do\u011frudan kategori"}
                                          </span>
                                        </div>

                                        <p className="mt-1.5 break-all text-[11px] text-slate-500">
                                          {parent.slug}
                                        </p>
                                      </div>
                                    )}

                                    {renderCategoryActions(
                                      parent
                                    )}
                                  </div>

                                  {children.length > 0 ? (
                                    <div
                                      className={[
                                        "border-t border-slate-800 bg-[#0a1220] px-4 py-4",
                                        isExpanded
                                          ? "block"
                                          : "hidden",
                                      ].join(" ")}
                                    >
                                      <div className="mb-3 flex items-center justify-between gap-3">
                                        <p className="text-[11px] font-black uppercase tracking-[0.08em] text-slate-500">
                                          {"Alt Kategoriler"}
                                        </p>

                                        <span className="text-[11px] font-bold text-slate-600">
                                          {children.length}
                                        </span>
                                      </div>

                                      <div className="grid gap-2.5 lg:grid-cols-2">
                                        {children.map(
                                          (child) => (
                                            <div
                                              key={child.id}
                                              className="flex flex-col gap-3 rounded-xl border border-slate-800/90 bg-[#070d18] p-3.5"
                                            >
                                              <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                  <span className="text-sm font-bold text-slate-100">
                                                    {
                                                      child.name
                                                    }
                                                  </span>

                                                  <span
                                                    className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                                                      child.is_active
                                                        ? "bg-emerald-500/10 text-emerald-300"
                                                        : "bg-slate-800 text-slate-500"
                                                    }`}
                                                  >
                                                    {child.is_active
                                                      ? "Aktif"
                                                      : "Pasif"}
                                                  </span>
                                                </div>

                                                <p className="mt-1 break-all text-[11px] text-slate-600">
                                                  {
                                                    child.slug
                                                  }
                                                </p>
                                              </div>

                                              {renderCategoryActions(
                                                child
                                              )}
                                            </div>
                                          )
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="border-t border-slate-800 px-4 py-3">
                                      <p className="text-[11px] text-slate-500">
                                        {"Bu kategori test gruplar\u0131na do\u011frudan ba\u011flan\u0131r."}
                                      </p>
                                    </div>
                                  )}
                                </section>
                              );
                            }
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="mt-3 space-y-3">
                          {scopedRows.map(
                            (row) => (
                              <div
                                key={row.id}
                                className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#070d18] p-4 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold">
                                      {row.name}
                                    </span>

                                    <span
                                      className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                                        row.is_active
                                          ? "bg-emerald-500/10 text-emerald-300"
                                          : "bg-slate-800 text-slate-500"
                                      }`}
                                    >
                                      {row.is_active
                                        ? "Aktif"
                                        : "Pasif"}
                                    </span>
                                  </div>

                                  <p className="mt-1 text-xs text-slate-500">
                                    {row.slug}
                                    {" \u00b7 "}
                                    {row.exam_type?.toUpperCase() ||
                                      "T\u00fcm s\u0131navlar"}
                                    {" \u00b7 "}
                                    {
                                      modeLabels[
                                        row.selection_mode
                                      ]
                                    }
                                  </p>
                                </div>

                                {renderCategoryActions(
                                  row
                                )}
                              </div>
                            )
                          )}
                        </div>
                      )}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
