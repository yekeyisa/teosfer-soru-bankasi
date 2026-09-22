"use client";

import React from "react";
import Link from "next/link";
import { 
  Sparkles, 
  ShieldCheck, 
  Zap, 
  BookOpen, 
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
    <div className="space-y-16 py-8">
      {/* Hero Alanı */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C1A15D]/10 border border-[#C1A15D]/20 text-[#C1A15D] text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          Yeni Nesil Sınav Simülasyonu
        </div>
        <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight leading-tight">
          Hedeflerine Ulaşmanın En Akıllı Yolu: <span className="text-[#C1A15D]">Teosfer</span>
        </h1>
        <p className="text-base md:text-lg text-slate-400">
          Deneme sınavları çöz, AI koçunla eksiklerini tespit et ve canlı düellolarda rakiplerinle yarış.
        </p>
        <div className="flex items-center justify-center gap-4 pt-2">
          <Link
            href="/sign-up"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#C1A15D] px-5 text-sm font-bold text-[#0F1117] shadow-sm transition hover:bg-[#b0914d] active:scale-[0.98]"
          >
            Hemen Katıl
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/marketing/premium"
            className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm transition-colors"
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
                ? "bg-slate-900/90 border-[#C1A15D]/40 shadow-xl shadow-[#C1A15D]/10"
                : "bg-slate-900/40 border-slate-800"
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">{p.name}</h3>
                {p.highlight && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#C1A15D]/20 text-[#C1A15D] border border-[#C1A15D]/30">
                    Önerilen
                  </span>
                )}
              </div>
              <p className="text-2xl font-extrabold text-white mt-3">{p.price}</p>
              <p className="text-xs text-slate-400 mt-1">{p.desc}</p>

              <div className="space-y-2.5 mt-6 border-t border-slate-800 pt-5">
                {p.features.map((feat, fIdx) => (
                  <div key={fIdx} className="flex items-center gap-2.5 text-xs text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            <Link
              href={p.href}
              className={`mt-8 w-full py-2.5 rounded-xl font-semibold text-xs text-center transition-colors block ${
                p.highlight
                  ? "bg-[#C1A15D] hover:bg-[#b0914d] text-[#0F1117]"
                  : "bg-slate-800 hover:bg-slate-700 text-slate-200"
              }`}
            >
              {p.cta}
            </Link>
          </div>
        ))}
      </div>

      {/* Güvenlik & Sözleşme Rozetleri */}
      <div className="border-t border-slate-800/80 pt-8 max-w-4xl mx-auto flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
        <Link href="/marketing/mesafeli-satis" className="hover:text-slate-200 transition-colors">
          Mesafeli Satış Sözleşmesi
        </Link>
        <span>•</span>
        <Link href="/marketing/iade-kosullari" className="hover:text-slate-200 transition-colors">
          İade ve İptal Koşulları
        </Link>
        <span>•</span>
        <Link href="/marketing/gizlilik-politikasi" className="hover:text-slate-200 transition-colors">
          Gizlilik Politikası
        </Link>
        <span>•</span>
        <Link href="/marketing/kullanim-kosullari" className="hover:text-slate-200 transition-colors">
          Kullanım Koşulları
        </Link>
      </div>
    </div>
  );
}