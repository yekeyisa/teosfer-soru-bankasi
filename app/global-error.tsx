"use client";

import "./globals.css";

export default function GlobalError({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <html lang="tr">
      <body>
        <main className="flex min-h-dvh items-center justify-center bg-[var(--ts-bg)] px-4 text-[var(--ts-text)]">
          <section className="max-w-lg text-center">
            <h1 className="text-2xl font-extrabold">
              TEOSFER başlatılamadı
            </h1>
            <p className="mt-3 text-base leading-7 text-[var(--ts-text-secondary)]">
              Uygulama yüklenirken beklenmeyen bir sorun oluştu.
            </p>
            <button
              type="button"
              onClick={unstable_retry}
              className="mt-6 min-h-12 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white hover:bg-[var(--ts-brand-pressed)]"
            >
              Tekrar dene
            </button>
          </section>
        </main>
      </body>
    </html>
  );
}
