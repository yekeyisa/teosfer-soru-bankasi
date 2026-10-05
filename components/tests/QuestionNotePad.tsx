"use client";

import React, { useState } from "react";
import { Check, StickyNote, Trash2 } from "lucide-react";
import BottomSheet from "@/components/ui/BottomSheet";

type Props = {
  storageKey: string;
  onClose?: () => void;
};

const MAX_NOTE_LENGTH = 1200;

function NoteEditor({ note, setNote, saved, saveError }: {
  note: string;
  setNote: React.Dispatch<React.SetStateAction<string>>;
  saved: boolean;
  saveError: boolean;
}) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--ts-text)]">
          <StickyNote size={17} className="text-[var(--ts-brand)]" />
          Bu soruya özel not
        </div>
        <div className="flex items-center gap-2">
          {saved ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <Check size={14} /> Kaydedildi
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setNote("")}
            disabled={!note}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--ts-border)] text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-rose-500/10"
            aria-label="Notu temizle"
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>

      <textarea
        value={note}
        onChange={(event) => setNote(event.target.value.slice(0, MAX_NOTE_LENGTH))}
        rows={6}
        autoFocus
        placeholder="Kısa bir hatırlatma yaz…"
        className="w-full resize-none rounded-[14px] border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 py-3.5 text-[15px] font-medium leading-6 text-[var(--ts-text)] outline-none transition placeholder:text-[var(--ts-muted)] focus:border-[var(--ts-brand)] focus:ring-4 focus:ring-[var(--ts-brand-soft)]"
      />
      <div className="mt-2 flex items-center justify-between gap-3 text-xs font-medium text-[var(--ts-muted)]">
        <span role={saveError ? "alert" : undefined}>{saveError ? "Not kaydedilemedi; cihaz depolamasını kontrol et." : "Otomatik kaydedilir · yalnızca bu cihazda"}</span>
        <span>{note.length}/{MAX_NOTE_LENGTH}</span>
      </div>
    </div>
  );
}

function NotePadForKey({ storageKey, onClose }: Props) {
  const [note, setNote] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey) ?? "";
    } catch {
      return "";
    }
  });
  const [saved, setSaved] = useState(false);

  const [saveError, setSaveError] = useState(false);

  const updateNote: React.Dispatch<React.SetStateAction<string>> = (value) => {
    const next = (typeof value === "function" ? value(note) : value).slice(0, MAX_NOTE_LENGTH);
    setNote(next);
    try {
      if (next.trim()) window.localStorage.setItem(storageKey, next);
      else window.localStorage.removeItem(storageKey);
      setSaved(true);
      setSaveError(false);
    } catch {
      setSaved(false);
      setSaveError(true);
    }
  };

  return (
    <>
      <div className="md:hidden">
        <BottomSheet
          open
          onClose={() => onClose?.()}
          title="Soru notu"
          description="Bu soruya ait kısa hatırlatmalarını kaydet."
        >
          <NoteEditor note={note} setNote={updateNote} saved={saved} saveError={saveError} />
        </BottomSheet>
      </div>

      <section className="mt-5 hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 md:block">
        <NoteEditor note={note} setNote={updateNote} saved={saved} saveError={saveError} />
      </section>
    </>
  );
}

export default function QuestionNotePad(props: Props) {
  return <NotePadForKey key={props.storageKey} {...props} />;
}
