"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Menu, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";

function getPageMeta(pathname: string | null) {
  if (!pathname || pathname === "/panel") {
    return {
      eyebrow: "Çalışma Merkezi",
      title: "Bugün",
    };
  }

  if (
    pathname === "/panel/kesfet" ||
    pathname.startsWith("/panel/konu-ogren")
  ) {
    return {
      eyebrow: "Öğrenme Merkezi",
      title: "Konu Öğren",
    };
  }

  if (pathname.startsWith("/panel/icerikler")) {
    return {
      eyebrow: "Konu Öğren",
      title: "Tüm İçerikler",
    };
  }

  if (pathname.startsWith("/panel/brans-testleri")) {
    return {
      eyebrow: "Konu Öğren",
      title: "Ders ve Konu Testleri",
    };
  }

  if (
    pathname === "/panel/denemeler/genel" ||
    pathname.startsWith("/panel/denemeler/genel/")
  ) {
    return {
      eyebrow: "Denemeler",
      title: "Genel Denemeler",
    };
  }

  if (
    pathname === "/panel/denemeler/brans" ||
    pathname.startsWith("/panel/denemeler/brans/")
  ) {
    return {
      eyebrow: "Denemeler",
      title: "Branş Denemeleri",
    };
  }

  if (pathname.startsWith("/panel/denemeler")) {
    return {
      eyebrow: "Ölçme ve Değerlendirme",
      title: "Denemeler",
    };
  }

  if (pathname.startsWith("/panel/calisma/bugun")) {
    return {
      eyebrow: "Bugün",
      title: "Bugünün Programı",
    };
  }

  if (pathname.startsWith("/panel/gunluk-10")) {
    return {
      eyebrow: "Bugün",
      title: "Günlük 10",
    };
  }

  if (pathname.startsWith("/panel/calisma/hata-defteri")) {
    return {
      eyebrow: "Konu Öğren",
      title: "Hata Defteri",
    };
  }

  if (pathname.startsWith("/panel/calisma/aylik-program")) {
    return {
      eyebrow: "Konu Öğren",
      title: "Aylık Program",
    };
  }

  if (pathname.startsWith("/panel/calisma/notlar")) {
    return {
      eyebrow: "Öğrenci Gelişimi",
      title: "Notlarım",
    };
  }

  if (pathname.startsWith("/panel/gelisim")) {
    return {
      eyebrow: "Öğrenci Gelişimi",
      title: "Gelişim",
    };
  }

  if (pathname.startsWith("/panel/profil")) {
    return {
      eyebrow: "Hesabım",
      title: "Profil",
    };
  }

  if (pathname.startsWith("/panel/ayarlar")) {
    return {
      eyebrow: "Hesabım",
      title: "Ayarlar",
    };
  }

  if (pathname.startsWith("/panel/premium")) {
    return {
      eyebrow: "Hesabım",
      title: "Premium",
    };
  }

  if (pathname.startsWith("/panel/market")) {
    return {
      eyebrow: "Hesabım",
      title: "Kredi",
    };
  }

  /*
   * Düello statik ekranları standart panel shell'i içinde
   * PanelHeader kullanır. Spesifik route her zaman önce gelir.
   *
   * Aktif /duello/[uuid] maç ekranı DuelloLayout tarafından
   * focus mode'a alındığı için bu header orada render edilmez.
   */
  if (
    pathname === "/duello/oduller" ||
    pathname.startsWith("/duello/oduller/")
  ) {
    return {
      eyebrow: "Düello",
      title: "Ödüller",
    };
  }

  if (
    pathname === "/duello/siralama" ||
    pathname.startsWith("/duello/siralama/")
  ) {
    return {
      eyebrow: "Düello",
      title: "Sıralama",
    };
  }

  if (pathname === "/duello") {
    return {
      eyebrow: "Rekabet",
      title: "Düello",
    };
  }

  /*
   * Gelecekte shell kullanan başka statik Düello alt ekranları
   * eklenirse anlamsız "Öğrenci Paneli" fallback'ine düşmesin.
   */
  if (pathname.startsWith("/duello/")) {
    return {
      eyebrow: "Düello",
      title: "Düello",
    };
  }

  return {
    eyebrow: "TEOSFER",
    title: "Öğrenci Paneli",
  };
}

interface PanelHeaderProps {
  onMenuClick?: () => void;
}

export default function PanelHeader({
  onMenuClick,
}: PanelHeaderProps) {
  const pathname = usePathname();
  const pageMeta = useMemo(() => getPageMeta(pathname), [pathname]);

  return (
    <header
      onCopy={(e) => e.preventDefault()}
      className="select-none sticky top-0 z-40 border-b border-slate-200/70 bg-white/[0.94] shadow-[0_8px_24px_-22px_rgba(15,23,42,0.34)] backdrop-blur-xl transition-colors dark:border-white/[0.07] dark:bg-[#090e17]/[0.94]"
    >
      <div className="flex h-[72px] items-center justify-between gap-5 px-6 xl:px-8">
        {onMenuClick ? (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Menüyü aç"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)] dark:border-slate-800 dark:bg-white/[0.025] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white lg:hidden"
          >
            <Menu size={18} />
          </button>
        ) : null}

        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--ts-muted)]">
            {pageMeta.eyebrow}
          </p>

          <div className="mt-0.5 flex min-w-0 items-center gap-3">
            <h1 className="truncate text-2xl font-extrabold tracking-tight text-[var(--ts-text)]">
              {pageMeta.title}
            </h1>
          </div>
        </div>

        <Link
          href="/panel/profil"
          aria-label="Profil ve hesap"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]"
        >
          <UserRound size={18} aria-hidden="true" />
          <span className="hidden sm:inline">Profil</span>
        </Link>
      </div>
    </header>
  );
}
