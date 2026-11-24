"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CircleAlert } from "lucide-react";

import Button from "@/components/ui/Button";

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error("TEOSFER route error", error);
  }, [error]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--ts-bg)] px-4 py-10 text-[var(--ts-text)]">
      <section className="w-full max-w-lg text-center">
        <CircleAlert
          aria-hidden="true"
          className="mx-auto h-8 w-8 text-[var(--ts-danger)]"
        />
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">
          Bu alan şu anda açılamıyor
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-7 text-[var(--ts-text-secondary)]">
          Geçici bir sorun oluştu. Tekrar deneyebilir veya ana sayfaya
          dönebilirsiniz.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Button onClick={unstable_retry}>Tekrar dene</Button>
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--ts-border-strong)] bg-[var(--ts-surface)] px-4 text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
          >
            Ana sayfaya dön
          </Link>
        </div>
      </section>
    </main>
  );
}
