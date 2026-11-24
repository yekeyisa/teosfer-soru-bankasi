"use client";

import React from "react";
import Link from "next/link";
import { 
  ArrowRight, 
  CheckCircle2 
} from "lucide-react";

export default function MarketingPage() {
  const plans = [
    {
      name: "Başlangıç",
      price: "Ücretsiz",
      desc: "Temel testler ve günlük soru çözümleri için ideal.",
      features: [
        "Günün sorusu ve motivasyon",
        "Temel branş testleri",
        "Sınırlı deneme sınavı hakkı",
        "Standart performans grafiği",
      ],
      href: "/sign-up",
      cta: "Ücretsiz Başla",
      highlight: false,
    },
    {
      name: "Teosfer Pro",
      price: "₺149 / ay",
      desc: "Tüm deneme sınavları, AI çalışma koçu ve sınırsız analiz.",
      features: [
        "Sınırsız tam deneme sınavı",
        "Yapay zekâ çalışma koçu & planı",
        "Detaylı hata defteri ve yanlış havuzu",
        "Canlı düello modunda sınırsız yarışma",
        "Öncelikli destek",
      ],
      href: "/marketing/premium",
      cta: "Pro'ya Geç",
      highlight: true,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 py-10 sm:px-6 lg:px-8">
      {/* Hero Alanı */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] px-3 py-1 text-sm font-semibold text-[var(--ts-brand-strong)]">
          Yeni Nesil Sınav Simülasyonu
        </div>
        <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-[var(--ts-text)] md:text-5xl">
          Hedeflerine Ulaşmanın En Akıllı Yolu: <span className="text-[var(--ts-brand)]">Teosfer</span>
        </h1>
        <p className="text-base text-[var(--ts-text-secondary)] md:text-lg">
          Deneme sınavları çöz, AI koçunla eksiklerini tespit et ve canlı düellolarda rakiplerinle yarış.
        </p>
        <div className="flex items-center justify-center gap-4 pt-2">
          <Link
            href="/sign-up"
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
          >
            Hemen Katıl
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/marketing/premium"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--ts-border-strong)] bg-[var(--ts-surface)] px-6 text-sm font-semibold text-[var(--ts-text)] transition-colors hover:bg-[var(--ts-surface-soft)]"
          >
            Paketleri İncele
          </Link>
        </div>
      </div>

      {/* Fiyatlandırma Kartları */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
        {plans.map((p, idx) => (
          <div
            key={idx}
            className={`p-6 rounded-2xl border flex flex-col justify-between ${
              p.highlight
                ? "border-[var(--ts-brand)] bg-[var(--ts-surface)]"
                : "border-[var(--ts-border)] bg-[var(--ts-surface)]"
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[var(--ts-text)]">{p.name}</h3>
                {p.highlight && (
                  <span className="rounded-full border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] px-2.5 py-0.5 text-sm font-semibold text-[var(--ts-brand-strong)]">
                    Önerilen
                  </span>
                )}
              </div>
              <p className="mt-3 text-2xl font-extrabold text-[var(--ts-text)]">{p.price}</p>
              <p className="mt-1 text-sm text-[var(--ts-text-secondary)]">{p.desc}</p>

              <div className="mt-6 space-y-2.5 border-t border-[var(--ts-border)] pt-5">
                {p.features.map((feat, fIdx) => (
                  <div key={fIdx} className="flex items-center gap-2.5 text-sm text-[var(--ts-text-secondary)]">
                    <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-[var(--ts-success)]" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            <Link
              href={p.href}
              className={`mt-8 w-full py-2.5 rounded-xl font-semibold text-xs text-center transition-colors block ${
                p.highlight
                  ? "bg-[var(--ts-brand)] text-white hover:bg-[var(--ts-brand-pressed)]"
                  : "border border-[var(--ts-border-strong)] bg-[var(--ts-surface-soft)] text-[var(--ts-text)] hover:bg-[var(--ts-surface-muted)]"
              }`}
            >
              {p.cta}
            </Link>
          </div>
        ))}
      </div>

      {/* Güvenlik & Sözleşme Rozetleri */}
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-6 border-t border-[var(--ts-border)] pt-8 text-sm text-[var(--ts-text-secondary)]">
        <Link href="/marketing/mesafeli-satis" className="transition-colors hover:text-[var(--ts-text)]">
          Mesafeli Satış Sözleşmesi
        </Link>
        <span>•</span>
        <Link href="/marketing/iade-kosullari" className="transition-colors hover:text-[var(--ts-text)]">
          İade ve İptal Koşulları
        </Link>
        <span>•</span>
        <Link href="/marketing/gizlilik-politikasi" className="transition-colors hover:text-[var(--ts-text)]">
          Gizlilik Politikası
        </Link>
        <span>•</span>
        <Link href="/marketing/kullanim-kosullari" className="transition-colors hover:text-[var(--ts-text)]">
          Kullanım Koşulları
        </Link>
      </div>
    </div>
  );
}
