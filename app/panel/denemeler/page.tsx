import Link from "next/link";
import { ArrowRight, BookOpenCheck, ClipboardCheck } from "lucide-react";

export default function DenemelerPage() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="max-w-3xl">
        <p className="text-sm font-bold text-[var(--ts-brand-strong)]">
          Ölçme ve değerlendirme
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--ts-text)]">
          Denemeler
        </h1>
        <p className="mt-3 text-base leading-7 text-[var(--ts-text-secondary)]">
          Sınav kapsamınızı genel denemelerle, ders düzeyindeki performansınızı
          branş denemeleriyle ölçün.
        </p>
      </header>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <section className="border-t-2 border-[var(--ts-brand)] pt-5">
          <ClipboardCheck
            aria-hidden="true"
            className="h-7 w-7 text-[var(--ts-brand)]"
          />
          <h2 className="mt-5 text-xl font-extrabold text-[var(--ts-text)]">
            Genel Denemeler
          </h2>
          <p className="mt-2 min-h-14 text-base leading-7 text-[var(--ts-text-secondary)]">
            Hazırlandığınız sınavın genel dağılımına uygun tam kapsamlı
            denemeler.
          </p>
          <Link
            href="/panel/denemeler/genel"
            className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white hover:bg-[var(--ts-brand-pressed)]"
          >
            Genel denemeleri aç
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </section>

        <section className="border-t-2 border-[var(--ts-teal)] pt-5">
          <BookOpenCheck
            aria-hidden="true"
            className="h-7 w-7 text-[var(--ts-teal)]"
          />
          <h2 className="mt-5 text-xl font-extrabold text-[var(--ts-text)]">
            Branş Denemeleri
          </h2>
          <p className="mt-2 min-h-14 text-base leading-7 text-[var(--ts-text-secondary)]">
            Belirli bir ders veya branştaki kapsamlı sınav performansınızı
            değerlendirin.
          </p>
          <Link
            href="/panel/denemeler/brans"
            className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--ts-border-strong)] bg-[var(--ts-surface)] px-5 text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
          >
            Branş denemelerini aç
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
