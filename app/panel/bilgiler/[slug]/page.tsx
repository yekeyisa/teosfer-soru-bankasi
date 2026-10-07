"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import IletisimPage from "@/app/marketing/iletisim/page";
import KullanimKosullariPage from "@/app/marketing/kullanim-kosullari/page";
import GizlilikPolitikasiPage from "@/app/marketing/gizlilik-politikasi/page";
import IadeKosullariPage from "@/app/marketing/iade-kosullari/page";
import HesapSilmePage from "@/app/marketing/hesap-silme/page";
import MesafeliSatisPage from "@/app/marketing/mesafeli-satis/page";

const pages = {
  iletisim: IletisimPage,
  "kullanim-kosullari": KullanimKosullariPage,
  "gizlilik-politikasi": GizlilikPolitikasiPage,
  "iade-kosullari": IadeKosullariPage,
  "hesap-silme": HesapSilmePage,
  "mesafeli-satis": MesafeliSatisPage,
};

export default function PanelBilgilerPage() {
  const { slug } = useParams<{ slug: string }>();
  const Content = pages[slug as keyof typeof pages];

  if (!Content) {
    return (
      <div className="mx-auto max-w-3xl">
        <p className="text-sm text-[var(--ts-text-secondary)]">Sayfa bulunamadı.</p>
        <Link href="/panel/ayarlar" className="mt-3 inline-block font-bold text-[var(--ts-brand)]">
          Ayarlara dön
        </Link>
      </div>
    );
  }

  return (
    <div className="-mx-4 -mt-5 min-w-0 [overflow-wrap:anywhere] sm:-mx-5 md:-mx-6 md:-mt-6 xl:-mx-8">
      <div className="mx-auto max-w-3xl px-4 pt-4 sm:px-6">
        <Link
          href="/panel/ayarlar"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 text-sm font-semibold text-[var(--ts-text)] transition hover:bg-[var(--ts-surface-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          Ayarlara dön
        </Link>
      </div>
      <Content />
    </div>
  );
}
