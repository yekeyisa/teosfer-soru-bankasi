"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, FilePenLine, Plus, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { examBranchDisplayName, examBranchName, normalizeExam } from "@/lib/exams";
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
}

export default function NotesPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const selectedExam = normalizeExam(profile?.exam_type);
  const [publishedNotes, setPublishedNotes] = useState<PublishedNote[]>([]);
  const [studentNotes, setStudentNotes] = useState<StudentNote[]>([]);
  const [publishedLoading, setPublishedLoading] = useState(true);
  const [personalLoading, setPersonalLoading] = useState(true);
  const [publishedError, setPublishedError] = useState(false);
  const [personalError, setPersonalError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadPublished() {
      const { data, error } = await supabase
        .from("subject_notes")
        .select("id, subject_id, title, content")
        .order("subject_id", { ascending: true })
        .order("title", { ascending: true });
      if (!cancelled) {
        setPublishedNotes(error ? [] : (data ?? []) as PublishedNote[]);
        setPublishedError(Boolean(error));
        setPublishedLoading(false);
      }
    }
    void loadPublished();
    return () => { cancelled = true; };
  }, []);

  const personalNotesUserId = user?.id;
  const personalScope = `${authLoading}:${personalNotesUserId ?? ""}:${selectedExam ?? ""}`;
  const [notesScope, setNotesScope] = useState(personalScope);
  if (notesScope !== personalScope) {
    setNotesScope(personalScope);
    setStudentNotes([]);
    setEditingId(null);
    setEditorOpen(false);
    setTitle("");
    setContent("");
    setPersonalError(null);
    setPersonalLoading(Boolean(personalNotesUserId && selectedExam));
  }

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    if (!personalNotesUserId || !selectedExam) {
      return;
    }

    async function loadPersonal() {
      const { data, error } = await supabase
        .from("student_subject_notes")
        .select("id, title, content, updated_at")
        .eq("user_id", personalNotesUserId)
        .eq("exam_type", selectedExam)
        .order("updated_at", { ascending: false });
      if (!cancelled) {
        setStudentNotes(error ? [] : (data ?? []) as StudentNote[]);
        setPersonalError(error ? "Notların yüklenemedi. Lütfen tekrar dene." : null);
        setPersonalLoading(false);
      }
    }
    void loadPersonal();
    return () => { cancelled = true; };
  }, [authLoading, personalNotesUserId, selectedExam]);

  const visiblePublished = useMemo(() => {
    if (!selectedExam) return [];
    return publishedNotes.filter(
      (note) => examBranchName(selectedExam, note.subject_id) !== null
    );
  }, [publishedNotes, selectedExam]);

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
      const fields = { title: cleanTitle, content: cleanContent, updated_at: new Date().toISOString() };
      const query = editingId
        ? supabase.from("student_subject_notes")
            .update(fields).eq("id", editingId).eq("user_id", user.id).eq("exam_type", selectedExam)
        : supabase.from("student_subject_notes")
            .insert({ ...fields, user_id: user.id, exam_type: selectedExam });
      const { data, error } = await query
        .select("id, title, content, updated_at")
        .single();
      if (error || !data) throw error ?? new Error("Not kaydedilemedi.");
      const saved = data as StudentNote;
      setStudentNotes((previous) => [saved, ...previous.filter((note) => note.id !== saved.id)]);
      closeEditor();
    } catch (error) {
      console.error("Not kaydedilemedi:", error);
      setPersonalError("Not kaydedilemedi. Lütfen tekrar dene.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteNote(note: StudentNote) {
    if (!user?.id || !selectedExam || deletingId || !window.confirm(`“${note.title}” notunu silmek istiyor musun?`)) return;
    setDeletingId(note.id);
    setPersonalError(null);
    const { error } = await supabase.from("student_subject_notes")
      .delete().eq("id", note.id).eq("user_id", user.id).eq("exam_type", selectedExam);
    if (error) {
      console.error("Not silinemedi:", error);
      setPersonalError("Not silinemedi. Lütfen tekrar dene.");
    } else {
      setStudentNotes((previous) => previous.filter((item) => item.id !== note.id));
      if (editingId === note.id) closeEditor();
    }
    setDeletingId(null);
  }

  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-3">
      <Link href="/panel/calisma" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold text-[var(--ts-text-secondary)] hover:text-[var(--ts-brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]">
        <ArrowLeft size={16} strokeWidth={1.9} aria-hidden="true" /> Çalışma
      </Link>

      <header className="mt-3">
        <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">Konu Özetleri</h1>
        <p className="mt-1.5 text-[13px] leading-[1.5] text-[var(--ts-text-secondary)]">
          Hazır özetleri oku, kendi notlarını sakla.
        </p>
      </header>

      <section aria-labelledby="student-notes-heading" className="mt-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="student-notes-heading" className="text-[17px] font-bold text-[var(--ts-text)]">Notlarım</h2>
            <p className="mt-0.5 text-[12px] text-[var(--ts-text-secondary)]">Notlarını yalnızca sen görebilirsin.</p>
          </div>
          <button type="button" disabled={!user?.id || !selectedExam || saving} onClick={() => {
            setEditingId(null); setTitle(""); setContent(""); setPersonalError(null); setEditorOpen(true);
          }} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#147AB4] px-3.5 text-[12px] font-bold text-white hover:bg-[#11689A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58C6DD] disabled:opacity-50 dark:bg-[#208DB8] dark:hover:bg-[#177BA4]">
            <Plus size={16} aria-hidden="true" /> Yeni not
          </button>
        </div>

        {editorOpen && (
          <form onSubmit={saveNote} className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4">
            <h3 className="text-[14px] font-bold text-[var(--ts-text)]">{editingId ? "Notu düzenle" : "Yeni not"}</h3>
            <label htmlFor="student-note-title" className="mt-4 block text-[12px] font-semibold text-[var(--ts-text)]">Başlık</label>
            <input id="student-note-title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} placeholder="Örn. Tecvid tekrar notları" className="mt-1.5 w-full rounded-xl border border-[var(--ts-border)] bg-[var(--ts-bg)] px-3 py-2.5 text-[14px] text-[var(--ts-text)] outline-none placeholder:text-[var(--ts-text-secondary)] focus:border-[#42B9CE]" />
            <label htmlFor="student-note-content" className="mt-4 block text-[12px] font-semibold text-[var(--ts-text)]">Notun</label>
            <textarea id="student-note-content" value={content} onChange={(event) => setContent(event.target.value)} required maxLength={5000} rows={6} placeholder="Öğrendiklerini buraya yaz..." className="mt-1.5 w-full resize-y rounded-xl border border-[var(--ts-border)] bg-[var(--ts-bg)] px-3 py-2.5 text-[14px] leading-6 text-[var(--ts-text)] outline-none placeholder:text-[var(--ts-text-secondary)] focus:border-[#42B9CE]" />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={closeEditor} disabled={saving} className="min-h-10 rounded-xl border border-[var(--ts-border)] px-4 text-[12px] font-bold text-[var(--ts-text)]">Vazgeç</button>
              <button type="submit" disabled={saving} className="min-h-10 rounded-xl bg-[#147AB4] px-4 text-[12px] font-bold text-white disabled:opacity-50 dark:bg-[#208DB8]">{saving ? "Kaydediliyor..." : "Notu kaydet"}</button>
            </div>
          </form>
        )}

        {personalError && <p role="alert" className="mt-3 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-[12px] text-red-600 dark:text-red-300">{personalError}</p>}

        {!authLoading && !selectedExam ? (
          <p className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 text-[13px] text-[var(--ts-text-secondary)]">Notlarını kaydetmek için önce profilinden sınav tercihini belirle.</p>
        ) : personalLoading || authLoading ? (
          <p className="mt-4 text-[13px] text-[var(--ts-text-secondary)]">Notların yükleniyor...</p>
        ) : studentNotes.length === 0 && !personalError ? (
          <div className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5">
            <FilePenLine size={21} className="text-[#60C9CC]" aria-hidden="true" />
            <p className="mt-2 text-[14px] font-bold text-[var(--ts-text)]">Henüz notun yok</p>
            <p className="mt-1 text-[12px] text-[var(--ts-text-secondary)]">İlk notunu ekleyerek çalışırken öğrendiklerini saklayabilirsin.</p>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {studentNotes.map((note) => (
              <article key={note.id} className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-[15px] font-bold text-[var(--ts-text)]">{note.title}</h3>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" aria-label={`${note.title} notunu düzenle`} onClick={() => { setEditingId(note.id); setTitle(note.title); setContent(note.content); setPersonalError(null); setEditorOpen(true); }} className="flex h-9 w-9 items-center justify-center rounded-lg text-[#5BBFC9] hover:bg-[#5BBFC9]/10"><Pencil size={16} aria-hidden="true" /></button>
                    <button type="button" disabled={deletingId === note.id} aria-label={`${note.title} notunu sil`} onClick={() => void deleteNote(note)} className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/10 disabled:opacity-50"><Trash2 size={16} aria-hidden="true" /></button>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-[1.7] text-[var(--ts-text-secondary)]">{note.content}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="published-heading" className="mt-8">
        <h2 id="published-heading" className="text-[17px] font-bold text-[var(--ts-text)]">Yayınlanan özetler</h2>
        {publishedLoading ? (
          <p className="mt-4 text-[13px] text-[var(--ts-text-secondary)]">Konu özetleri yükleniyor...</p>
        ) : publishedError ? (
          <p className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 text-[13px] text-[var(--ts-text-secondary)]">Konu özetleri şu anda görüntülenemiyor.</p>
        ) : visiblePublished.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5">
            <BookOpen size={21} className="text-[#8BB8F4]" aria-hidden="true" />
            <p className="mt-2 text-[14px] font-bold text-[var(--ts-text)]">Henüz yayımlanmış özet yok</p>
            <p className="mt-1 text-[12px] text-[var(--ts-text-secondary)]">Özetler eklendiğinde burada görünecek. Kendi notlarını yukarıdan ekleyebilirsin.</p>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {visiblePublished.map((note) => (
              <article key={note.id} className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4">
                <p className="text-[11px] font-bold text-[#79C8CF]">{examBranchDisplayName(selectedExam!, note.subject_id)}</p>
                <h3 className="mt-1 text-[15px] font-bold text-[var(--ts-text)]">{note.title.trim() || "Konu Özeti"}</h3>
                <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-[1.7] text-[var(--ts-text-secondary)]">{note.content}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
