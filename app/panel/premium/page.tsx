"use client";

import { useEffect, useState } from "react";
import type { ElementType } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Coins,
  Crown,
  Loader2,
  ShieldCheck,
  Sparkles,
  WalletCards,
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
  const credits = Math.max(0, Number(profile?.credits ?? 0));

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

      if (!mounted) return;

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

  if (authLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-2 text-[var(--ts-brand)] dark:text-[var(--ts-brand-strong)]">
          <Loader2 size={20} className="animate-spin" />
          <span className="text-sm font-bold">Premium bilgileri yükleniyor...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Premium alanını görüntülemek için giriş yapmalısın.
        </p>
        <Link
          href="/sign-in"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
        >
          Giriş Yap
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl pb-8">
      <div className="mb-5 flex items-center gap-3">
        <Link
          href="/panel/profil"
          aria-label="Profile dön"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-slate-500 shadow-sm transition hover:border-[var(--ts-brand)]/60 hover:text-[var(--ts-brand-strong)] dark:border-white/10 dark:bg-[#0d141f] dark:text-slate-400"
        >
          <ArrowLeft size={18} />
        </Link>

        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[var(--ts-brand)] dark:text-[var(--ts-brand-strong)]">
            Hesabım
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-[-0.045em] text-slate-950 dark:text-white">
            Premium
          </h1>
        </div>
      </div>

      <section className="relative overflow-hidden rounded-[30px] border border-[var(--ts-brand)]/18 bg-[linear-gradient(145deg,#0f3e79_0%,#0b2d5b_52%,#0a2448_100%)] p-5 text-white shadow-[0_24px_64px_-34px_rgba(11,45,91,0.72)] ring-1 ring-white/5 sm:p-7 dark:border-white/[0.08]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[var(--ts-teal)]/20 blur-3xl"
        />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 text-white px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em]">
              <Crown size={13} strokeWidth={1.75} />
              TEOSFER Premium
            </div>

            <h2 className="mt-4 text-2xl font-extrabold tracking-[-0.04em] sm:text-3xl">
              {isPremium ? "Premium üyeliğin aktif" : "Premium durumunu ve planlarını yönet"}
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-300">
              Premium üyelik kredi sistemini kaldırmaz. Aylık ve yıllık plan aynı Premium
              avantajlarını sunar; yıllık plan daha düşük aylık maliyet sağlar.
            </p>
          </div>

          <div className="grid min-w-[210px] grid-cols-2 gap-2 rounded-[20px] border border-white/10 bg-white/[0.04] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm">
            <div className="rounded-xl bg-white/[0.08] p-3">
              <p className="text-[9px] font-black uppercase tracking-wider text-slate-300">
                Üyelik
              </p>
              <p className="mt-1 text-sm font-black">
                {isPremium ? "Aktif" : "Standart"}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.08] p-3">
              <p className="text-[9px] font-black uppercase tracking-wider text-slate-300">
                Kredi
              </p>
              <p className="mt-1 text-sm font-black">{credits.toLocaleString("tr-TR")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-5 grid gap-3 sm:grid-cols-3">
        <StatusCard
          icon={ShieldCheck}
          title="Sunucu durumu"
          description="Premium etiketi yalnız görünüm içindir; korunan özelliklerin yetkisi sunucuda doğrulanmalıdır."
        />
        <StatusCard
          icon={Coins}
          title="Kredi ekonomisi"
          description="Premium, kredi gerektiren katalog içeriklerini otomatik olarak ücretsiz yapmaz."
        />
        <StatusCard
          icon={WalletCards}
          title="Plan bazlı avantaj"
          description="Bonus kredi oranları ve plan fiyatları veritabanındaki aktif planlardan yüklenir."
        />
      </section>

      <section className="mt-7">
        <div className="mb-3 flex items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
              Planlar
            </p>
            <h2 className="mt-1 text-lg font-black text-slate-950 dark:text-white">
              Aktif Premium seçenekleri
            </h2>
          </div>

          <Link
            href="/marketing/premium"
            className="hidden items-center gap-1 text-[11px] font-black text-[var(--ts-brand-strong)] hover:underline dark:text-[var(--ts-brand-strong)] sm:inline-flex"
          >
            Satın alma ekranı <ArrowRight size={13} />
          </Link>
        </div>

        {plansLoading ? (
          <div className="flex min-h-40 items-center justify-center gap-2 rounded-[26px] border border-slate-200/80 bg-white text-[var(--ts-brand-strong)] dark:border-white/10 dark:bg-[#0d141f] dark:text-[var(--ts-brand-strong)]">
            <Loader2 size={18} className="animate-spin" />
            <span className="text-sm font-bold">Planlar yükleniyor...</span>
          </div>
        ) : plansError ? (
          <div className="rounded-[24px] border border-rose-500/20 bg-rose-500/10 p-5 text-sm font-bold text-rose-600 dark:text-rose-400">
            {plansError}
          </div>
        ) : plans.length === 0 ? (
          <div className="rounded-[26px] border border-slate-200/80 bg-white p-7 text-center dark:border-white/10 dark:bg-[#0d141f]">
            <Crown size={30} className="mx-auto text-slate-300 dark:text-slate-600" />
            <p className="mt-3 text-sm font-bold text-slate-600 dark:text-slate-300">
              Şu anda aktif Premium plan bulunmuyor.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {plans.map((plan) => {
              const price = Number(plan.price_tl);
              const durationMonths = Math.max(1, Number(plan.duration_months ?? 1));
              const monthlyBonus = Math.max(0, Number(plan.monthly_bonus_credits ?? 0));
              const packageBonus = Math.max(0, Number(plan.credit_bonus_percentage ?? 0));
              const monthlyEquivalent =
                Number.isFinite(price) && durationMonths > 0 ? price / durationMonths : 0;
              const isAnnual = durationMonths >= 12;

              return (
                <article
                  key={plan.id}
                  className={`rounded-[24px] border bg-white p-5 shadow-sm dark:bg-[#0d141f] ${
                    isAnnual
                      ? "border-[var(--ts-brand)] ring-1 ring-[var(--ts-brand)]/25 dark:border-[var(--ts-brand)]/60"
                      : "border-slate-200 dark:border-white/10"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[9px] font-black uppercase tracking-wider ${
                        isAnnual
                          ? "bg-[var(--ts-brand)] text-white"
                          : "bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] dark:text-[var(--ts-brand-strong)]"
                      }`}>
                        {isAnnual ? "En avantajlı" : "Aylık plan"}
                      </span>
                      <h3 className="mt-3 text-base font-black text-slate-950 dark:text-white">
                        {plan.name}
                      </h3>
                    </div>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] sm:h-10 sm:w-10">
                      <Crown size={19} strokeWidth={1.75} />
                    </div>
                  </div>

                  <p className="mt-4 text-2xl font-black text-slate-950 dark:text-white">
                    {Number.isFinite(price)
                      ? price.toLocaleString("tr-TR", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : "—"}{" "}
                    <span className="text-xs font-bold text-slate-400">TL / {durationMonths} ay</span>
                  </p>

                  {isAnnual && monthlyEquivalent > 0 && (
                    <p className="mt-1 text-xs font-black text-[var(--ts-brand)] dark:text-[var(--ts-brand-strong)]">
                      {monthlyEquivalent.toLocaleString("tr-TR", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })} TL/ay karşılığı
                    </p>
                  )}

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <PlanMetric label="Her ay bonus" value={`${monthlyBonus} kredi`} />
                    <PlanMetric label="Paket bonusu" value={`%${packageBonus}`} />
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <Link
          href="/marketing/premium"
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98] sm:hidden"
        >
          Plan detayları ve satın alma
          <ArrowRight size={16} />
        </Link>
      </section>

      <section className="mt-5 rounded-[24px] border border-[var(--ts-brand)]/25 bg-[var(--ts-brand-soft)] p-5 dark:border-[var(--ts-brand)]/20 dark:bg-[var(--ts-brand-soft)]">
        <div className="flex items-start gap-3">
          <Sparkles size={19} className="mt-0.5 shrink-0 text-[var(--ts-brand-strong)] dark:text-[var(--ts-brand-strong)]" />
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Premium ≠ sınırsız ücretsiz içerik
            </h3>
            <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">
              Kredi gerektiren test ve denemelerde kredi ekonomisi devam eder. Premium
              avantajları aktif plan ve sunucu yetkisine göre uygulanır.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function StatusCard({
  icon: Icon,
  title,
  description,
}: {
  icon: ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-[0_14px_38px_-30px_rgba(15,23,42,0.35)] dark:border-white/10 dark:bg-[#0d141f]">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] sm:h-10 sm:w-10 dark:border-[var(--ts-brand)]/20 dark:bg-[var(--ts-brand-soft)] dark:text-[var(--ts-brand-strong)]">
        <Icon size={17} strokeWidth={1.75} />
      </div>
      <h3 className="mt-3 text-sm font-black text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
        {description}
      </p>
    </div>
  );
}

function PlanMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.04]">
      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className="mt-1 flex items-center gap-1 text-xs font-black text-slate-800 dark:text-slate-200">
        <CheckCircle2 size={12} className="text-emerald-500" />
        {value}
      </p>
    </div>
  );
}
