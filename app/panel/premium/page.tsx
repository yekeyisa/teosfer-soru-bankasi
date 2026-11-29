"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BadgePercent,
  CheckCircle2,
  Coins,
  Crown,
  FileQuestion,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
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

export default function PanelPremiumPage() {
  const { user, profile, loading: authLoading } = useAuth();

  const [plans, setPlans] = useState<PremiumPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [plansError, setPlansError] = useState<string | null>(null);

  const isPremium = profile?.is_premium === true;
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

  useEffect(() => {
    let mounted = true;

    async function loadPlans() {
      setPlansLoading(true);
      setPlansError(null);

      const { data, error } = await supabase
        .from("premium_plans")
        .select(
          "id, name, price_tl, monthly_bonus_credits, credit_bonus_percentage, duration_months, is_active"
        )
        .eq("is_active", true)
        .order("duration_months", { ascending: false })
        .order("price_tl", { ascending: true });

      if (!mounted) {
        return;
      }

      if (error) {
        console.error("Premium planları yüklenemedi:", error);
        setPlans([]);
        setPlansError("Premium plan bilgileri şu anda yüklenemiyor.");
      } else {
        setPlans((data ?? []) as PremiumPlan[]);
      }

      setPlansLoading(false);
    }

    void loadPlans();

    return () => {
      mounted = false;
    };
  }, []);

  /*
   * Sayfa/route geçişlerinde görünür loading UI kullanılmaz.
   * Auth hazır olana kadar içerik sessizce bekler.
   */
  if (authLoading) {
    return null;
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-sm font-medium text-[var(--ts-text-secondary)]">
          Premium alanını görüntülemek için giriş yapmalısın.
        </p>

        <Link
          href="/sign-in"
          className="inline-flex h-11 items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white hover:bg-[var(--ts-brand-pressed)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/35"
        >
          Giriş Yap
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-5 flex items-center gap-3">
        <Link
          href="/panel/profil"
          aria-label="Profile dön"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>

        <h1 className="text-[21px] font-extrabold tracking-[-0.03em] text-[var(--ts-text)]">
          Premium
        </h1>
      </header>

      <section className="relative overflow-hidden rounded-[24px] border border-white/[0.08] bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] p-5 text-white shadow-[0_18px_42px_-30px_rgba(9,58,102,0.78)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-white/[0.06] blur-3xl"
        />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.08] px-3 py-1.5 text-[11px] font-bold tracking-[0.06em] text-[#D6ECF5]">
              <Crown size={13} strokeWidth={1.7} aria-hidden="true" />
              Premium üyelik
            </div>

            <h2 className="mt-3 text-[23px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[27px]">
              {isPremium
                ? "Premium üyeliğin aktif"
                : "Premium planlarını incele"}
            </h2>

            <p className="mt-2 max-w-lg text-[13px] leading-5 text-[#C6E1EF]">
              Günlük kişisel planına 10 soru daha ekle, her ay bonus kredi
              kazan ve kredi paketlerini daha avantajlı al.
            </p>
          </div>

          <div className="flex w-full items-center gap-3 rounded-2xl border border-white/[0.1] bg-white/[0.08] px-3.5 py-3 sm:w-auto sm:min-w-[172px]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.1] text-[#D6ECF5]">
              <Crown size={17} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#BFD8E7]">
                Mevcut üyelik
              </p>
              <p className="mt-1 text-[14px] font-extrabold text-white">
                {isPremium ? "Premium" : "Standart"}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-5">
        <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-[var(--ts-text)]">
          Premium ile kazanacakların
        </h2>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          <PremiumBenefit
            icon={<FileQuestion size={18} strokeWidth={1.8} aria-hidden="true" />}
            title="Günde 10 ek soru"
            description="Kişisel günlük planına kaldığın yerden devam et."
          />
          <PremiumBenefit
            icon={<Coins size={18} strokeWidth={1.8} aria-hidden="true" />}
            title={
              displayedMonthlyBonus > 0
                ? `Her ay ${displayedMonthlyBonus} kredi`
                : "Her ay bonus kredi"
            }
            description="Kredi gerektiren test ve denemelerde kullan."
          />
          <PremiumBenefit
            icon={<BadgePercent size={18} strokeWidth={1.8} aria-hidden="true" />}
            title={
              displayedCreditBonus > 0
                ? `Paketlerde %${displayedCreditBonus} bonus`
                : "Paketlerde bonus"
            }
            description="Satın aldığın kredi paketinden daha fazla kredi al."
          />
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-end justify-between gap-4">
          <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-[var(--ts-text)]">
            Premium seçenekleri
          </h2>
        </div>

        {!plansLoading && plansError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 py-3 text-sm font-medium text-[var(--ts-text-secondary)]"
          >
            {plansError}
          </div>
        ) : null}

        {!plansLoading && !plansError && plans.length === 0 ? (
          <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-6 text-center">
            <Crown
              size={26}
              className="mx-auto text-[var(--ts-muted)]"
              aria-hidden="true"
            />

            <p className="mt-3 text-sm font-semibold text-[var(--ts-text-secondary)]">
              Şu anda aktif Premium plan bulunmuyor.
            </p>
          </div>
        ) : null}

        {!plansLoading && !plansError && plans.length > 0 ? (
          <div className="grid gap-3 lg:grid-cols-2">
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
              const monthlyEquivalent =
                Number.isFinite(price) && durationMonths > 0
                  ? price / durationMonths
                  : 0;
              const isAnnual = durationMonths >= 12;
              const referenceTotal =
                monthlyReferencePrice > 0
                  ? monthlyReferencePrice * durationMonths
                  : 0;
              const annualSavings =
                isAnnual && referenceTotal > price
                  ? referenceTotal - price
                  : 0;
              const savingsPercentage =
                annualSavings > 0 && referenceTotal > 0
                  ? Math.round((annualSavings / referenceTotal) * 100)
                  : 0;
              const displayPlanName = plan.name.replace(/^Teosfer\s+/i, "");

              return (
                <Link
                  key={plan.id}
                  href={`/panel/premium/odeme?plan=${encodeURIComponent(plan.id)}`}
                  aria-label={`${plan.name} planını seç`}
                  className={[
                    "group flex h-full flex-col rounded-[18px] border bg-[var(--ts-surface)] p-4 outline-none",
                    "hover:bg-[var(--ts-surface-soft)] focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/35",
                    isAnnual
                      ? "border-[var(--ts-brand)]/38 shadow-[0_12px_30px_-28px_rgba(76,131,230,0.45)]"
                      : "border-[var(--ts-border)]",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span
                        className={[
                          "inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold tracking-[0.03em]",
                          isAnnual
                            ? "bg-[var(--ts-brand)] text-white"
                            : "bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]",
                        ].join(" ")}
                      >
                        {isAnnual ? "En avantajlı" : "Aylık"}
                      </span>

                      <h3 className="mt-2.5 text-[15px] font-extrabold tracking-[-0.015em] text-[var(--ts-text)]">
                        {displayPlanName}
                      </h3>
                    </div>

                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-brand-strong)]">
                      <Crown
                        size={18}
                        strokeWidth={1.7}
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <p className="mt-3.5 text-[23px] font-extrabold tracking-[-0.03em] text-[var(--ts-text)]">
                    {Number.isFinite(price)
                      ? price.toLocaleString("tr-TR", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : "—"}{" "}
                    <span className="text-[11px] font-semibold tracking-normal text-[var(--ts-text-secondary)]">
                      TL / {durationMonths} ay
                    </span>
                  </p>

                  {isAnnual && monthlyEquivalent > 0 ? (
                    <div className="mt-1">
                      <p className="text-[12px] font-bold text-[var(--ts-brand-strong)]">
                        {monthlyEquivalent.toLocaleString("tr-TR", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{" "}
                        TL/ay karşılığı
                      </p>

                      {annualSavings > 0 ? (
                        <p className="mt-1 text-[11px] font-semibold text-[var(--ts-text-secondary)]">
                          Aylık plana göre yılda{" "}
                          {annualSavings.toLocaleString("tr-TR", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{" "}
                          TL tasarruf · %{savingsPercentage} avantaj
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                    <PlanMetric
                      label="Her ay bonus"
                      value={`${monthlyBonus} kredi`}
                    />
                    <PlanMetric
                      label="Kredi bonusu"
                      value={`%${packageBonus}`}
                    />
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[var(--ts-border)] pt-3.5 text-[13px] font-bold text-[var(--ts-brand-strong)]">
                    <span>
                      {isAnnual
                        ? "Yıllık Premium'u seç"
                        : "Aylık Premium'u seç"}
                    </span>
                    <ArrowRight
                      size={16}
                      strokeWidth={1.9}
                      aria-hidden="true"
                      className="transition-transform group-hover:translate-x-0.5"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        ) : null}

      </section>

      <section className="mt-5 rounded-[18px] border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 py-3.5">
        <div className="flex items-start gap-3">
          <Crown
            size={17}
            strokeWidth={1.7}
            className="mt-0.5 shrink-0 text-[var(--ts-brand-strong)]"
            aria-hidden="true"
          />

          <p className="text-[12px] leading-5 text-[var(--ts-text-secondary)]">
            Premium avantajları seçtiğin plana göre etkinleşir. Krediyle açılan
            içeriklerde mevcut bakiyen kullanılmaya devam eder.
          </p>
        </div>
      </section>
    </div>
  );
}

function PremiumBenefit({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-[16px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-3.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
        {icon}
      </span>
      <h3 className="mt-3 text-[13px] font-extrabold text-[var(--ts-text)]">
        {title}
      </h3>
      <p className="mt-1 text-[11px] leading-[17px] text-[var(--ts-text-secondary)]">
        {description}
      </p>
    </div>
  );
}

function PlanMetric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl bg-[var(--ts-surface-soft)] px-2.5 py-2.5">
      <p className="text-[11px] font-bold uppercase tracking-[0.055em] text-[var(--ts-muted)]">
        {label}
      </p>

      <p className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-[var(--ts-text)]">
        <CheckCircle2
          size={12}
          className="text-[var(--ts-teal)]"
          aria-hidden="true"
        />
        {value}
      </p>
    </div>
  );
}
