"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgePercent,
  CheckCircle2,
  Coins,
  Crown,
  FileQuestion,
} from "lucide-react";

import { supabase } from "@/lib/supabaseClient";

type PremiumPlan = {
  id: string;
  name: string;
  price_tl: number | string;
  monthly_bonus_credits: number | null;
  credit_bonus_percentage: number | null;
  duration_months: number | null;
  is_active: boolean;
};

const FALLBACK_PLANS: PremiumPlan[] = [
  {
    id: "premium_annual",
    name: "Teosfer Premium Yıllık",
    price_tl: 1599.9,
    monthly_bonus_credits: 150,
    credit_bonus_percentage: 15,
    duration_months: 12,
    is_active: true,
  },
  {
    id: "premium_monthly",
    name: "Teosfer Premium Aylık",
    price_tl: 199.9,
    monthly_bonus_credits: 150,
    credit_bonus_percentage: 15,
    duration_months: 1,
    is_active: true,
  },
];

function formatTl(value: number): string {
  return value.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function MarketingPage() {
  const [plans, setPlans] = useState<PremiumPlan[]>(FALLBACK_PLANS);

  useEffect(() => {
    let mounted = true;

    async function loadPlans() {
      try {
        const { data, error } = await supabase
          .from("premium_plans")
          .select(
            "id, name, price_tl, monthly_bonus_credits, credit_bonus_percentage, duration_months, is_active"
          )
          .eq("is_active", true)
          .order("duration_months", { ascending: false })
          .order("price_tl", { ascending: true });

        if (!mounted || error || !data || data.length === 0) {
          return;
        }

        setPlans(data as PremiumPlan[]);
      } catch {
        // Katalog sorgusu başarısız olduğunda onaylı varsayılan planlar gösterilir.
      }
    }

    void loadPlans();

    return () => {
      mounted = false;
    };
  }, []);

  const monthlyPlan = plans.find(
    (plan) => Math.max(1, Number(plan.duration_months ?? 1)) === 1
  );
  const monthlyReferencePrice = Number(monthlyPlan?.price_tl ?? 0);
  const displayedMonthlyBonus = Math.max(
    0,
    ...plans.map((plan) => Number(plan.monthly_bonus_credits ?? 0))
  );
  const displayedCreditBonus = Math.max(
    0,
    ...plans.map((plan) => Number(plan.credit_bonus_percentage ?? 0))
  );

  const standardFeatures = [
    "Günlük 10 ücretsiz çalışma sorusu ve kişisel çalışma planı",
    "Hata defteri (Leitner tekrar sistemi) ve zayıf branş analizi",
    "Canlı düello modunda günlük haklarla rekabet",
    "Krediyle açılan ders testleri ve denemelere erişim",
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 py-10 sm:px-6 lg:px-8">
      {/* Hero Alanı */}
      <div className="mx-auto max-w-3xl space-y-4 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] px-3 py-1 text-sm font-semibold text-[var(--ts-brand-strong)]">
          DKAB · DHBT · MBSTS Hazırlık Platformu
        </div>
        <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-[var(--ts-text)] md:text-5xl">
          Hedeflerine Ulaşmanın Sistemli Yolu:{" "}
          <span className="text-[var(--ts-brand)]">Teosfer</span>
        </h1>
        <p className="text-base text-[var(--ts-text-secondary)] md:text-lg">
          Branş odaklı çalışma, denemeler, kişisel gelişim analizi ve canlı
          düellolarla sınav hazırlığını tek merkezden yönet.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
          <Link
            href="/sign-up"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
          >
            Hemen Katıl
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/marketing/premium"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--ts-border-strong)] bg-[var(--ts-surface)] px-6 text-sm font-semibold text-[var(--ts-text)] transition-colors hover:bg-[var(--ts-surface-soft)]"
          >
            Premium Seçenekleri
          </Link>
        </div>
      </div>

      {/* Premium ile Kazanacakların (Panel Premium ile birebir senkron) */}
      <section aria-labelledby="premium-benefits-heading" className="mx-auto max-w-5xl">
        <h2
          id="premium-benefits-heading"
          className="text-center text-xl font-extrabold tracking-tight text-[var(--ts-text)]"
        >
          Premium ile kazanacakların
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
              <FileQuestion size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <h3 className="mt-3.5 text-sm font-extrabold text-[var(--ts-text)]">
              Günde 10 ek soru
            </h3>
            <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
              Kişisel günlük planına kaldığın yerden devam et.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
              <Coins size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <h3 className="mt-3.5 text-sm font-extrabold text-[var(--ts-text)]">
              {displayedMonthlyBonus > 0
                ? `Her ay ${displayedMonthlyBonus} kredi`
                : "Her ay bonus kredi"}
            </h3>
            <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
              Kredi gerektiren test ve denemelerde kullan.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
              <BadgePercent size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <h3 className="mt-3.5 text-sm font-extrabold text-[var(--ts-text)]">
              {displayedCreditBonus > 0
                ? `Paketlerde %${displayedCreditBonus} bonus`
                : "Paketlerde bonus"}
            </h3>
            <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
              Satın aldığın kredi paketinden daha fazla kredi al.
            </p>
          </div>
        </div>
      </section>

      {/* Üyelik ve Fiyatlandırma Kartları */}
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Standart (Ücretsiz) Kart */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-6">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[var(--ts-text)]">
                Standart
              </h3>
              <span className="rounded-full border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ts-text-secondary)]">
                Başlangıç
              </span>
            </div>

            <p className="mt-3 text-2xl font-extrabold text-[var(--ts-text)]">
              Ücretsiz
            </p>
            <p className="mt-1 text-sm text-[var(--ts-text-secondary)]">
              Günlük çalışma disiplini, hata tekrarı ve temel analizler için.
            </p>

            <div className="mt-6 space-y-2.5 border-t border-[var(--ts-border)] pt-5">
              {standardFeatures.map((feat) => (
                <div
                  key={feat}
                  className="flex items-start gap-2.5 text-sm text-[var(--ts-text-secondary)]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ts-success)]" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <Link
            href="/sign-up"
            className="mt-8 block w-full rounded-xl border border-[var(--ts-border-strong)] bg-[var(--ts-surface-soft)] py-2.5 text-center text-xs font-semibold text-[var(--ts-text)] transition-colors hover:bg-[var(--ts-surface-muted)]"
          >
            Ücretsiz Başla
          </Link>
        </div>

        {/* Aktif Premium Planları (Aylık & Yıllık) */}
        {plans.map((plan) => {
          const price = Number(plan.price_tl);
          const durationMonths = Math.max(
            1,
            Number(plan.duration_months ?? 1)
          );
          const monthlyBonus = Math.max(
            0,
            Number(plan.monthly_bonus_credits ?? 0)
          );
          const packageBonus = Math.max(
            0,
            Number(plan.credit_bonus_percentage ?? 0)
          );
          const isAnnual = durationMonths >= 12;
          const monthlyEquivalent =
            Number.isFinite(price) && durationMonths > 0
              ? price / durationMonths
              : 0;
          const referenceTotal =
            monthlyReferencePrice > 0
              ? monthlyReferencePrice * durationMonths
              : 0;
          const annualSavings =
            isAnnual && referenceTotal > price ? referenceTotal - price : 0;
          const savingsPercentage =
            annualSavings > 0 && referenceTotal > 0
              ? Math.round((annualSavings / referenceTotal) * 100)
              : 0;
          const displayPlanName = plan.name.replace(/^Teosfer\s+/i, "");

          const planFeatures = [
            "Kişisel günlük plana her gün +10 ek soru",
            `Her üyelik ayında ${monthlyBonus} bonus kredi`,
            `Kredi paketi alımlarında %${packageBonus} ekstra kredi bonusu`,
            "Mevcut kredi bakiyesiyle açılan tüm test ve denemelerde geçerli",
          ];

          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between rounded-2xl border bg-[var(--ts-surface)] p-6 ${
                isAnnual
                  ? "border-[var(--ts-brand)] shadow-[0_12px_30px_-24px_rgba(22,87,200,0.4)]"
                  : "border-[var(--ts-border)]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        isAnnual
                          ? "bg-[var(--ts-brand)] text-white"
                          : "bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]"
                      }`}
                    >
                      {isAnnual ? "En avantajlı" : "Aylık"}
                    </span>
                    <h3 className="mt-2.5 text-lg font-bold text-[var(--ts-text)]">
                      {displayPlanName}
                    </h3>
                  </div>

                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-brand-strong)]">
                    <Crown size={18} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                </div>

                <p className="mt-3 text-2xl font-extrabold text-[var(--ts-text)]">
                  {Number.isFinite(price) ? formatTl(price) : "—"}{" "}
                  <span className="text-xs font-semibold text-[var(--ts-text-secondary)]">
                    TL / {durationMonths} ay
                  </span>
                </p>

                {isAnnual && monthlyEquivalent > 0 ? (
                  <div className="mt-1">
                    <p className="text-xs font-bold text-[var(--ts-brand-strong)]">
                      {formatTl(monthlyEquivalent)} TL/ay karşılığı
                    </p>
                    {annualSavings > 0 ? (
                      <p className="mt-0.5 text-xs font-medium text-[var(--ts-text-secondary)]">
                        Aylık plana göre yılda {formatTl(annualSavings)} TL
                        tasarruf · %{savingsPercentage} avantaj
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-[var(--ts-text-secondary)]">
                    Esnek aylık yenileme ile tüm Premium avantajları.
                  </p>
                )}

                <div className="mt-6 space-y-2.5 border-t border-[var(--ts-border)] pt-5">
                  {planFeatures.map((feat) => (
                    <div
                      key={feat}
                      className="flex items-start gap-2.5 text-sm text-[var(--ts-text-secondary)]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ts-success)]" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <Link
                href={`/marketing/premium?plan=${encodeURIComponent(plan.id)}`}
                className={`mt-8 block w-full rounded-xl py-2.5 text-center text-xs font-semibold transition-colors ${
                  isAnnual
                    ? "bg-[var(--ts-brand)] text-white hover:bg-[var(--ts-brand-pressed)]"
                    : "border border-[var(--ts-border-strong)] bg-[var(--ts-surface-soft)] text-[var(--ts-text)] hover:bg-[var(--ts-surface-muted)]"
                }`}
              >
                {isAnnual ? "Yıllık Premium'u Seç" : "Aylık Premium'u Seç"}
              </Link>
            </div>
          );
        })}
      </div>

      {/* Güvenlik & Sözleşme Rozetleri */}
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-6 border-t border-[var(--ts-border)] pt-8 text-sm text-[var(--ts-text-secondary)]">
        <Link
          href="/marketing/mesafeli-satis"
          className="transition-colors hover:text-[var(--ts-text)]"
        >
          Mesafeli Satış Sözleşmesi
        </Link>
        <span>•</span>
        <Link
          href="/marketing/iade-kosullari"
          className="transition-colors hover:text-[var(--ts-text)]"
        >
          İade ve İptal Koşulları
        </Link>
        <span>•</span>
        <Link
          href="/marketing/gizlilik-politikasi"
          className="transition-colors hover:text-[var(--ts-text)]"
        >
          Gizlilik Politikası
        </Link>
        <span>•</span>
        <Link
          href="/marketing/kullanim-kosullari"
          className="transition-colors hover:text-[var(--ts-text)]"
        >
          Kullanım Koşulları
        </Link>
      </div>
    </div>
  );
}
