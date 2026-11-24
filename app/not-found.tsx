import Link from "next/link";

import TeosferLogo from "@/components/brand/TeosferLogo";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--ts-bg)] px-4 py-10 text-[var(--ts-text)]">
      <section className="w-full max-w-lg text-center">
        <TeosferLogo
          variant="mark"
          markSize={44}
          className="mx-auto"
        />
        <p className="mt-6 text-sm font-extrabold uppercase tracking-widest text-[var(--ts-brand-strong)]">
          404
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">
          Aradığınız sayfa bulunamadı
        </h1>
        <p className="mt-3 text-base leading-7 text-[var(--ts-text-secondary)]">
          Bağlantı değişmiş veya sayfa kaldırılmış olabilir.
        </p>
        <Link
          href="/"
          className="mt-7 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white hover:bg-[var(--ts-brand-pressed)]"
        >
          Ana sayfaya dön
        </Link>
      </section>
    </main>
  );
}
