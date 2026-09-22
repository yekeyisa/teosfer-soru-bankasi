"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import Link from "next/link";

import {
  ArrowLeft,
  BookOpen,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import {
  examBranchDisplayName,
  examBranchName,
  normalizeExam,
} from "@/lib/exams";
import { supabase } from "@/lib/supabaseClient";

interface Note {
  id: string;
  subject_id: string;
  title: string;
  content: string;
}

export default function NotesPage() {
  const {
    profile,
    loading: authLoading,
  } = useAuth();

  const [notes, setNotes] = useState<
    Note[]
  >([]);

  const [loading, setLoading] =
    useState(true);

  const [failed, setFailed] =
    useState(false);

  const selectedExam = normalizeExam(
    profile?.exam_type
  );

  useEffect(() => {
    let cancelled = false;

    async function fetchNotes() {
      try {
        setLoading(true);
        setFailed(false);

        const {
          data,
          error,
        } = await supabase
          .from("subject_notes")
          .select(
            "id, subject_id, title, content"
          )
          .order("subject_id", {
            ascending: true,
          })
          .order("title", {
            ascending: true,
          });

        if (error) {
          throw error;
        }

        if (!cancelled) {
          setNotes(
            (data ?? []) as Note[]
          );
        }
      } catch (error) {
        console.error(
          "Konu özetleri yüklenemedi:",
          error
        );

        if (!cancelled) {
          setNotes([]);
          setFailed(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!authLoading) {
      void fetchNotes();
    }

    return () => {
      cancelled = true;
    };
  }, [authLoading]);

  const visibleNotes = useMemo(() => {
    if (!selectedExam) {
      return [];
    }

    return notes.filter(
      (note) =>
        examBranchName(
          selectedExam,
          note.subject_id
        ) !== null
    );
  }, [
    notes,
    selectedExam,
  ]);

  const waiting =
    authLoading || loading;

  return (
    <div className="mx-auto max-w-3xl pb-28 md:pb-3">
      {/* Geri navigasyonu */}
      <Link
        href="/panel/calisma"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold text-[var(--ts-text-secondary)] transition-colors hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
      >
        <ArrowLeft
          size={16}
          strokeWidth={1.9}
          aria-hidden="true"
        />

        Çalışma
      </Link>

      {/* Başlık */}
      <header className="mt-3">
        <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
          Konu Özetleri
        </h1>

        <p className="mt-1.5 max-w-xl text-[13px] leading-[1.5] text-[var(--ts-text-secondary)]">
          Müfredata ait özet bilgileri
          ve kavramları branşlarına göre
          tekrar et.
        </p>
      </header>

      {/* İçerik */}
      <section
        aria-label="Konu özetleri"
        className="mt-5"
      >
        {waiting ? (
          <div className="rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 py-5">
            <p className="text-[13px] text-[var(--ts-text-secondary)]">
              Konu özetleri yükleniyor...
            </p>
          </div>
        ) : failed ? (
          <div className="rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-6 text-center shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
              <BookOpen
                size={22}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </div>

            <h2 className="mt-3 text-[15px] font-bold text-[var(--ts-text)]">
              Konu Özetleri Yüklenemedi
            </h2>

            <p className="mx-auto mt-1.5 max-w-sm text-[12px] leading-5 text-[var(--ts-text-secondary)]">
              İçerikler şu anda
              görüntülenemiyor. Daha sonra
              tekrar deneyebilirsin.
            </p>
          </div>
        ) : !selectedExam ? (
          <div className="rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-6 text-center shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
              <BookOpen
                size={22}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </div>

            <h2 className="mt-3 text-[15px] font-bold text-[var(--ts-text)]">
              Sınav Tercihi Bulunamadı
            </h2>

            <p className="mx-auto mt-1.5 max-w-sm text-[12px] leading-5 text-[var(--ts-text-secondary)]">
              Konu özetlerini görmek için
              geçerli sınav tercihin
              bulunmalıdır.
            </p>
          </div>
        ) : visibleNotes.length === 0 ? (
          <div className="rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-5 py-7 text-center shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
              <BookOpen
                size={22}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </div>

            <h2 className="mt-3 text-[15px] font-bold text-[var(--ts-text)]">
              Yayınlanmış Konu Özeti
              Bulunmuyor
            </h2>

            <p className="mx-auto mt-1.5 max-w-sm text-[12px] leading-5 text-[var(--ts-text-secondary)]">
              Müfredat özetleri
              eklendiğinde burada
              listelenecektir.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleNotes.map(
              (note) => {
                const branchName =
                  examBranchDisplayName(
                    selectedExam,
                    note.subject_id
                  );

                return (
                  <article
                    key={note.id}
                    className="rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 shadow-[0_8px_24px_-22px_rgba(15,23,42,0.28)]"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ts-brand)]">
                      {branchName}
                    </p>

                    <h2 className="mt-1.5 text-[16px] font-bold leading-snug tracking-[-0.015em] text-[var(--ts-text)]">
                      {note.title.trim() ||
                        "Konu Özeti"}
                    </h2>

                    <p className="mt-2 whitespace-pre-line text-[13px] leading-[1.6] text-[var(--ts-text-secondary)]">
                      {note.content}
                    </p>
                  </article>
                );
              }
            )}
          </div>
        )}
      </section>
    </div>
  );
}