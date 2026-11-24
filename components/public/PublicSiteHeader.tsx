import Link from "next/link";
import { Menu } from "lucide-react";

import TeosferLogo from "@/components/brand/TeosferLogo";

export default function PublicSiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--ts-border)] bg-[var(--ts-surface)]/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="TEOSFER ana sayfa"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]"
        >
          <TeosferLogo variant="mark" markSize={30} />
          <TeosferLogo
            variant="wordmark"
            wordmarkSize={21}
            className="hidden sm:inline-flex"
          />
        </Link>

        <nav
          aria-label="Genel bağlantılar"
          className="hidden items-center gap-1 md:flex"
        >
          <Link
            href="/marketing"
            className="rounded-lg px-3 py-2 text-sm font-semibold text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)]"
          >
            Platform
          </Link>
          <Link
            href="/marketing/premium"
            className="rounded-lg px-3 py-2 text-sm font-semibold text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)]"
          >
            Premium
          </Link>
          <Link
            href="/marketing/iletisim"
            className="rounded-lg px-3 py-2 text-sm font-semibold text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)]"
          >
            İletişim
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <details className="group relative md:hidden">
            <summary className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-xl text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] [&::-webkit-details-marker]:hidden">
              <Menu size={21} aria-hidden="true" />
              <span className="sr-only">Genel menüyü aç</span>
            </summary>
            <nav
              aria-label="Mobil genel bağlantılar"
              className="absolute right-0 top-[calc(100%+0.5rem)] z-50 grid min-w-48 overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-2 shadow-xl"
            >
              {[
                ["Platform", "/marketing"],
                ["Premium", "/marketing/premium"],
                ["İletişim", "/marketing/iletisim"],
              ].map(([label, href]) => (
                <Link
                  key={href}
                  href={href}
                  className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)]"
                >
                  {label}
                </Link>
              ))}
            </nav>
          </details>
          <Link
            href="/sign-in"
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold text-[var(--ts-brand-strong)] hover:bg-[var(--ts-brand-soft)]"
          >
            Giriş yap
          </Link>
          <Link
            href="/sign-up"
            className="hidden min-h-11 items-center justify-center rounded-xl bg-[var(--ts-brand)] px-4 text-sm font-bold text-white hover:bg-[var(--ts-brand-pressed)] sm:inline-flex"
          >
            Hesap oluştur
          </Link>
        </div>
      </div>
    </header>
  );
}
