import Link from "next/link";
import TeosferLogo from "@/components/brand/TeosferLogo";

export function SiteFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="mt-auto hidden w-full border-t border-slate-200/80 bg-slate-50 py-8 transition-colors duration-300 dark:border-white/10 dark:bg-[#080c14] md:block">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:px-6 md:flex-row lg:px-8">
        {/* Sol Alan: Marka + Telif */}
        <Link
          href="/panel"
          aria-label="TEOSFER Ana Sayfa"
          className="group flex items-center gap-3 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/40"
        >
          <TeosferLogo
            variant="mark"
            markSize={34}
            className="transition-transform duration-200 group-hover:scale-[1.04]"
          />

          <p
            suppressHydrationWarning
            className="text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-300"
          >
            © {currentYear} Teosfer. Yeni Neslin Sınav Simülasyonu. Tüm hakları saklıdır.
          </p>
        </Link>

        {/* Sağ Alan: Sözleşme ve Yasal Linkler */}
        <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-400">
          <Link
            href="/panel"
            className="transition-colors hover:text-[var(--ts-brand)] dark:hover:text-[var(--ts-brand-strong)]"
          >
            Ana Sayfa
          </Link>

          <Link
            href="/marketing/kullanim-kosullari"
            className="transition-colors hover:text-[var(--ts-brand)] dark:hover:text-[var(--ts-brand-strong)]"
          >
            Kullanım Koşulları
          </Link>

          <Link
            href="/marketing/iade-kosullari"
            className="transition-colors hover:text-[var(--ts-brand)] dark:hover:text-[var(--ts-brand-strong)]"
          >
            İptal ve İade
          </Link>

          <Link
            href="/marketing/gizlilik-politikasi"
            className="transition-colors hover:text-[var(--ts-brand)] dark:hover:text-[var(--ts-brand-strong)]"
          >
            Gizlilik Politikası
          </Link>

          <Link
            href="/marketing/hesap-silme"
            className="transition-colors hover:text-[var(--ts-brand)] dark:hover:text-[var(--ts-brand-strong)]"
          >
            Hesap Silme
          </Link>

          <Link
            href="/marketing/iletisim"
            className="transition-colors hover:text-[var(--ts-brand)] dark:hover:text-[var(--ts-brand-strong)]"
          >
            İletişim &amp; Destek
          </Link>
        </div>
      </div>
    </footer>
  );
}
