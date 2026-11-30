"use client";

import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen, FilePenLine, Plus, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import { examBranchDisplayName, examBranches, examBranchName } from "@/lib/exams";
import { supabase } from "@/lib/supabaseClient";

interface PublishedNote {
  id: string;
  subject_id: string;
  title: string;
  content: string;
}

interface StudentNote {
  id: string;
  title: string;
  content: string;
  updated_at: string;
  subject_slug: string | null;
}

function NotesPageContent() {
  const searchParams = useSearchParams();
  const initialDersParam = searchParams.get("ders")?.trim() ?? "";
  const autoOpenNew = searchParams.get("yeni") === "1";

  const { user, loading: authLoading } = useAuth();
  const { selectedExam, examReady } = useExam();
  const { confirm, toast } = useAppFeedback();
  const [publishedNotes, setPublishedNotes] = useState<PublishedNote[]>([]);
  const [studentNotes, setStudentNotes] = useState<StudentNote[]>([]);
  const [publishedLoading, setPublishedLoading] = useState(true);
  const [personalLoading, setPersonalLoading] = useState(true);
  const [publishedError, setPublishedError] = useState(false);
  const [personalError, setPersonalError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(autoOpenNew);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedSubjectSlug, setSelectedSubjectSlug] = useState<string>(initialDersParam);
  const [syncedDersParam, setSyncedDersParam] = useState(initialDersParam);

  if (syncedDersParam !== initialDersParam) {
    setSyncedDersParam(initialDersParam);
    setSelectedSubjectSlug(initialDersParam);
  }

  useEffect(() => {
    let cancelled = false;
    async function loadPublished() {
      const { data, error } = await supabase
        .from("subject_notes")
        .select("id, subject_id, title, content")
        .order("subject_id", { ascending: true })
        .order("title", { ascending: true });
      if (!cancelled) {
        setPublishedNotes(error ? [] : ((data ?? []) as PublishedNote[]));
        setPublishedError(Boolean(error));
        setPublishedLoading(false);
      }
    }
    void loadPublished();
    return () => {
      cancelled = true;
    };
  }, []);

  const personalNotesUserId = user?.id;
  const personalScope = `${authLoading}:${examReady}:${personalNotesUserId ?? ""}:${selectedExam}`;
  const [notesScope, setNotesScope] = useState(personalScope);
  if (notesScope !== personalScope) {
    setNotesScope(personalScope);
    setStudentNotes([]);
    setEditingId(null);
    setEditorOpen(autoOpenNew);
    setTitle("");
    setContent("");
    setPersonalError(null);
    setPersonalLoading(Boolean(personalNotesUserId && examReady));
  }

  useEffect(() => {
    if (authLoading || !examReady) return;
    let cancelled = false;

    if (!personalNotesUserId || !selectedExam) {
      return;
    }

    async function loadPersonal() {
      let query = supabase
        .from("student_subject_notes")
        .select("id, title, content, updated_at, subject_slug")
        .eq("user_id", personalNotesUserId)
        .eq("exam_type", selectedExam);
      if (selectedSubjectSlug) {
        query = query.eq("subject_slug", selectedSubjectSlug);
      }
      const { data, error } = await query.order("updated_at", {
        ascending: false,
      });
      if (!cancelled) {
        setStudentNotes(error ? [] : ((data ?? []) as StudentNote[]));
        setPersonalError(error ? "Notların yüklenemedi. Lütfen tekrar dene." : null);
        setPersonalLoading(false);
      }
    }
    void loadPersonal();
    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    examReady,
    personalNotesUserId,
    selectedExam,
    selectedSubjectSlug,
  ]);

  const branches = useMemo(() => examBranches(selectedExam), [selectedExam]);

  const visiblePublished = useMemo(() => {
    if (!selectedExam) return [];
    return publishedNotes.filter((note) => {
      const branchName = examBranchName(selectedExam, note.subject_id);
      if (branchName === null) return false;
      if (!selectedSubjectSlug) return true;
      const targetBranch = branches.find((b) => b.slug === selectedSubjectSlug);
      if (!targetBranch) return true;
      return (
        note.subject_id.trim() === selectedSubjectSlug ||
        branchName === targetBranch.name
      );
    });
  }, [branches, publishedNotes, selectedExam, selectedSubjectSlug]);

  function closeEditor() {
    setEditorOpen(false);
    setEditingId(null);
    setTitle("");
    setContent("");
    setPersonalError(null);
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    if (!user?.id || !selectedExam || saving) return;
    if (!cleanTitle || !cleanContent) {
      setPersonalError("Not başlığını ve içeriğini doldur.");
      return;
    }

    setSaving(true);
    setPersonalError(null);
    try {
      const fields: {
        title: string;
        content: string;
        updated_at: string;
        subject_slug?: string | null;
      } = {
        title: cleanTitle,
        content: cleanContent,
        updated_at: new Date().toISOString(),
      };
      if (selectedSubjectSlug) fields.subject_slug = selectedSubjectSlug;
      const query = editingId
        ? supabase
            .from("student_subject_notes")
            .update(fields)
            .eq("id", editingId)
            .eq("user_id", user.id)
            .eq("exam_type", selectedExam)
        : supabase
            .from("student_subject_notes")
            .insert({
              ...fields,
              subject_slug: selectedSubjectSlug || null,
              user_id: user.id,
              exam_type: selectedExam,
            });
      const { data, error } = await query
        .select("id, title, content, updated_at, subject_slug")
        .single();
      if (error || !data) throw error ?? new Error("Not kaydedilemedi.");
      const saved = data as StudentNote;
      setStudentNotes((previous) => [
        saved,
        ...previous.filter((note) => note.id !== saved.id),
      ]);
      toast({
        message: editingId ? "Notun güncellendi." : "Notun kaydedildi.",
        variant: "success",
      });
      closeEditor();
    } catch (error) {
      console.error("Not kaydedilemedi:", error);
      setPersonalError("Not kaydedilemedi. Lütfen tekrar dene.");
      toast({
        message: "Not kaydedilemedi. Lütfen tekrar dene.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function deleteNote(note: StudentNote) {
    if (!user?.id || !selectedExam || deletingId) return;
    const confirmed = await confirm({
      title: "Notu Sil",
      description: `“${note.title}” notunu silmek istiyor musun?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      tone: "danger",
    });
    if (!confirmed) return;
    setDeletingId(note.id);
    setPersonalError(null);
    const { error } = await supabase
      .from("student_subject_notes")
      .delete()
      .eq("id", note.id)
      .eq("user_id", user.id)
      .eq("exam_type", selectedExam);
    if (error) {
      console.error("Not silinemedi:", error);
      setPersonalError("Not silinemedi. Lütfen tekrar dene.");
      toast({
        message: "Not silinemedi. Lütfen tekrar dene.",
        variant: "error",
      });
    } else {
      setStudentNotes((previous) =>
        previous.filter((item) => item.id !== note.id)
      );
      if (editingId === note.id) closeEditor();
      toast({
        message: "Not silindi.",
        variant: "success",
      });
    }
    setDeletingId(null);
  }

  const activeSubjectBranch = branches.find(
    (b) => b.slug === selectedSubjectSlug
  );

  return (
    <div className="mx-auto max-w-3xl pb-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={initialDersParam ? "/panel/konu-ogren" : "/panel/calisma"}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold text-[var(--ts-text-secondary)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
        >
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          {initialDersParam ? "Konu Öğren" : "Çalışma"}
        </Link>
        {!initialDersParam ? (
          <Link
            href="/panel/konu-ogren"
            className="text-[12px] font-semibold text-[var(--ts-muted)] hover:text-[var(--foreground)]"
          >
            · Ders Listesine Git
          </Link>
        ) : null}
      </div>

      <header className="mt-3">
        <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
          Konu Özetleri ve Notlarım
        </h1>
        <p className="mt-1.5 text-[13px] leading-[1.5] text-[var(--ts-text-secondary)]">
          Hazır ders özetlerini oku, kendi çalışma notlarını sakla.
        </p>
      </header>

      <section aria-labelledby="student-notes-heading" className="mt-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="student-notes-heading"
              className="text-[17px] font-bold text-[var(--ts-text)]"
            >
              Notlarım
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--ts-text-secondary)]">
              Notlarını yalnızca sen görebilirsin.
            </p>
          </div>
          <button
            type="button"
            disabled={!user?.id || !selectedExam || saving}
            onClick={() => {
              setEditingId(null);
              setTitle(
                activeSubjectBranch ? `${activeSubjectBranch.name} — ` : ""
              );
              setContent("");
              setPersonalError(null);
              setEditorOpen(true);
            }}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--ts-brand)] px-3.5 text-[12px] font-bold text-white hover:bg-[var(--ts-brand-pressed)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] disabled:opacity-50"
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" /> Yeni not
          </button>
        </div>

        {editorOpen && (
          <form
            onSubmit={saveNote}
            className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4"
          >
            <h3 className="text-[14px] font-bold text-[var(--ts-text)]">
              {editingId ? "Notu düzenle" : "Yeni not"}
            </h3>
            <label
              htmlFor="student-note-title"
              className="mt-4 block text-[12px] font-semibold text-[var(--ts-text)]"
            >
              Başlık
            </label>
            <input
              id="student-note-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              maxLength={120}
              placeholder="Örn. Tecvid tekrar notları"
              className="mt-1.5 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-bg)] px-3 py-2.5 text-[14px] text-[var(--ts-text)] outline-none placeholder:text-[var(--ts-text-secondary)] focus:border-[var(--border-strong)]"
            />
            <label
              htmlFor="student-note-content"
              className="mt-4 block text-[12px] font-semibold text-[var(--ts-text)]"
            >
              Notun
            </label>
            <textarea
              id="student-note-content"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              required
              maxLength={5000}
              rows={6}
              placeholder="Öğrendiklerini buraya yaz..."
              className="mt-1.5 w-full resize-y rounded-xl border border-[var(--ts-border)] bg-[var(--ts-bg)] px-3 py-2.5 text-[14px] leading-6 text-[var(--ts-text)] outline-none placeholder:text-[var(--ts-text-secondary)] focus:border-[var(--border-strong)]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeEditor}
                disabled={saving}
                className="min-h-10 rounded-xl border border-[var(--ts-border)] px-4 text-[12px] font-bold text-[var(--ts-text)]"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-10 rounded-xl bg-[var(--ts-brand)] px-4 text-[12px] font-bold text-white disabled:opacity-50"
              >
                {saving ? "Kaydediliyor..." : "Notu kaydet"}
              </button>
            </div>
          </form>
        )}

        {personalError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-[12px] text-red-600 dark:text-red-300"
          >
            {personalError}
          </p>
        )}

        {!authLoading && !selectedExam ? (
          <p className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 text-[13px] text-[var(--ts-text-secondary)]">
            Notlarını kaydetmek için önce profilinden sınav tercihini belirle.
          </p>
        ) : personalLoading || authLoading ? (
          <p className="mt-4 text-[13px] text-[var(--ts-text-secondary)]">
            Notların yükleniyor...
          </p>
        ) : studentNotes.length === 0 && !personalError ? (
          <div className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5">
            <FilePenLine
              size={20}
              strokeWidth={1.5}
              className="text-[var(--ts-muted)]"
              aria-hidden="true"
            />
            <p className="mt-2 text-[14px] font-bold text-[var(--ts-text)]">
              Henüz notun yok
            </p>
            <p className="mt-1 text-[12px] text-[var(--ts-text-secondary)]">
              İlk notunu ekleyerek çalışırken öğrendiklerini saklayabilirsin.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {studentNotes.map((note) => (
              <article
                key={note.id}
                className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-[15px] font-bold text-[var(--ts-text)]">
                    {note.title}
                  </h3>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`${note.title} notunu düzenle`}
                      onClick={() => {
                        setEditingId(note.id);
                        setTitle(note.title);
                        setContent(note.content);
                        setPersonalError(null);
                        setEditorOpen(true);
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ts-text-secondary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                    >
                      <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === note.id}
                      aria-label={`${note.title} notunu sil`}
                      onClick={() => void deleteNote(note)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/10 disabled:opacity-50"
                    >
                      <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-[1.7] text-[var(--ts-text-secondary)]">
                  {note.content}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="published-heading" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="published-heading"
            className="text-[17px] font-bold text-[var(--ts-text)]"
          >
            Yayınlanan özetler
          </h2>
          {activeSubjectBranch ? (
            <Link
              href={`/panel/brans-testleri/${activeSubjectBranch.slug}`}
              className="text-[12px] font-semibold text-[var(--ts-brand)] hover:underline"
            >
              {activeSubjectBranch.name} Testlerine Git →
            </Link>
          ) : null}
        </div>

        {/* Ders filtre hapları */}
        {branches.length > 0 ? (
          <div
            role="tablist"
            aria-label="Ders filtresi"
            className="mt-3 flex flex-wrap gap-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!selectedSubjectSlug}
              onClick={() => setSelectedSubjectSlug("")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                !selectedSubjectSlug
                  ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
              }`}
            >
              Tüm Dersler
            </button>
            {branches.map((branch) => {
              const active = selectedSubjectSlug === branch.slug;
              return (
                <button
                  key={branch.slug}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedSubjectSlug(branch.slug)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ts-text-secondary)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {branch.name}
                </button>
              );
            })}
          </div>
        ) : null}

        {publishedLoading ? (
          <p className="mt-4 text-[13px] text-[var(--ts-text-secondary)]">
            Konu özetleri yükleniyor...
          </p>
        ) : publishedError ? (
          <p className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 text-[13px] text-[var(--ts-text-secondary)]">
            Konu özetleri şu anda görüntülenemiyor.
          </p>
        ) : visiblePublished.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5">
            <BookOpen
              size={20}
              strokeWidth={1.5}
              className="text-[var(--ts-muted)]"
              aria-hidden="true"
            />
            <p className="mt-2 text-[14px] font-bold text-[var(--ts-text)]">
              {activeSubjectBranch
                ? `${activeSubjectBranch.name} için henüz yayımlanmış özet yok`
                : "Henüz yayımlanmış özet yok"}
            </p>
            <p className="mt-1 text-[12px] text-[var(--ts-text-secondary)]">
              Özetler eklendiğinde burada görünecek. Kendi notlarını yukarıdan ekleyebilirsin.
            </p>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {visiblePublished.map((note) => (
              <article
                key={note.id}
                className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4"
              >
                <p className="text-[11px] font-bold text-[var(--ts-muted)]">
                  {examBranchDisplayName(selectedExam, note.subject_id)}
                </p>
                <h3 className="mt-1 text-[15px] font-bold text-[var(--ts-text)]">
                  {note.title.trim() || "Konu Özeti"}
                </h3>
                <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-[1.7] text-[var(--ts-text-secondary)]">
                  {note.content}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function NotesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl animate-pulse space-y-4 pb-8">
          <div className="h-5 w-24 rounded bg-[var(--surface-muted)]" />
          <div className="h-8 w-56 rounded bg-[var(--surface-muted)]" />
          <div className="h-32 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      }
    >
      <NotesPageContent />
    </Suspense>
  );
}
