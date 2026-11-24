"use client";

import Link from "next/link";
import {
  BookOpenText,
  ChevronRight,
  CirclePlay,
  FileCheck2,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { examBranches, normalizeExam } from "@/lib/exams";

export default function KonuOgrenPage() {
  const { profile } = useAuth();
  const exam = normalizeExam(profile?.exam_type);
  const branches = examBranches(exam);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="max-w-3xl">
        <p className="text-sm font-bold text-[var(--ts-brand-strong)]">
          {exam === "DKAB" ? "DKAB ÖABT" : exam ?? "Aktif sınav"}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--ts-text)]">
          Konu Öğren
        </h1>
        <p className="mt-3 text-base leading-7 text-[var(--ts-text-secondary)]">
          Dersleri sistemli biçimde inceleyin; mevcut konu testleriyle
          öğrendiklerinizi pekiştirin.
        </p>
      </header>

      <section
        aria-labelledby="learning-flow-title"
        className="mt-8 border-y border-[var(--ts-border)] py-6"
      >
        <h2
          id="learning-flow-title"
          className="text-lg font-extrabold text-[var(--ts-text)]"
        >
          Öğrenme akışı
        </h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-3">
          {[
            {
              title: "Yazılı anlatım",
              text: "Konu metinleri yayınlandığında burada yer alacak.",
              icon: BookOpenText,
            },
            {
              title: "Video anlatım",
              text: "Onaylı ders videoları yayınlandığında erişilebilecek.",
              icon: CirclePlay,
            },
            {
              title: "Konu testi",
              text: "Yayınlanmış gerçek testlerle bilginizi ölçün.",
              icon: FileCheck2,
            },
          ].map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="flex gap-3 py-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-[var(--ts-text)]">
                    {index + 1}. {step.title}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-[var(--ts-text-secondary)]">
                    {step.text}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="courses-title" className="mt-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2
              id="courses-title"
              className="text-xl font-extrabold text-[var(--ts-text)]"
            >
              Dersler
            </h2>
            <p className="mt-1 text-sm text-[var(--ts-text-secondary)]">
              Aktif sınavınıza bağlı mevcut dersler
            </p>
          </div>
          <span className="text-sm font-semibold text-[var(--ts-muted)]">
            {branches.length} ders
          </span>
        </div>

        {branches.length > 0 ? (
          <div className="mt-4 divide-y divide-[var(--ts-border)] border-y border-[var(--ts-border)]">
            {branches.map((branch) => (
              <Link
                key={branch.slug}
                href={`/panel/brans-testleri/${branch.slug}`}
                className="group flex min-h-20 items-center gap-4 px-1 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-surface-muted)] text-sm font-extrabold text-[var(--ts-brand-strong)]">
                  {branch.name.charAt(0)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-bold text-[var(--ts-text)]">
                    {branch.name}
                  </span>
                  <span className="mt-1 block text-sm text-[var(--ts-text-secondary)]">
                    Ünite ve konu testlerini inceleyin
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="h-5 w-5 text-[var(--ts-muted)] transition-transform group-hover:translate-x-1"
                />
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-5 border-y border-[var(--ts-border)] py-10">
            <h3 className="text-base font-bold text-[var(--ts-text)]">
              Dersler henüz hazır değil
            </h3>
            <p className="mt-2 text-sm text-[var(--ts-text-secondary)]">
              Aktif sınavınıza bağlı yayınlanmış ders bulunamadı.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
