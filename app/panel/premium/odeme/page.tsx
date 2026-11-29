"use client";

import { useClientReady } from "@/lib/use-client-ready";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, CreditCard, Crown, ShieldCheck } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { IyzicoBuyerForm } from "@/components/commerce/IyzicoBuyerForm";
import {
  EMPTY_IYZICO_BUYER_INPUT,
  isIyzicoBuyerInputComplete,
  type IyzicoBuyerInput,
} from "@/lib/commerce/iyzico-buyer";
import {
  isAndroidNativeApp,
  isIosNativeApp,
  loadNativePremiumCatalog,
  purchaseNativePremium,
  restoreNativePremium,
  waitForServerPremium,
} from "@/lib/mobile/revenuecat";
import type { NativePremiumCatalog, RevenueCatReadyState } from "@/lib/mobile/revenuecat";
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

type CheckoutResponse = {
  success?: boolean;
  error?: string;
  paymentPageUrl?: string;
};

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

export default function PremiumCheckoutPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading, refreshProfile } = useAuth();
  const [plans, setPlans] = useState<PremiumPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [checkoutPlanId, setCheckoutPlanId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const clientReady = useClientReady();
  const requestedPlanId = clientReady ? new URLSearchParams(window.location.search).get("plan") : null;
  const commercePlatform = clientReady
    ? isAndroidNativeApp() ? "android-native" : isIosNativeApp() ? "ios-native" : "web"
    : "checking";
  const [nativeStoreState, setNativeStoreState] = useState<RevenueCatReadyState | null>(null);
  const [nativeCatalog, setNativeCatalog] = useState<NativePremiumCatalog>({
    monthly: null,
    annual: null,
  });
  const [webBuyer, setWebBuyer] = useState<IyzicoBuyerInput>(EMPTY_IYZICO_BUYER_INPUT);

  const nativeAndroid = commercePlatform === "android-native";
  const nativeIos = commercePlatform === "ios-native";
  const commercePlatformResolved = commercePlatform !== "checking";
  const hasActivePremium = profile?.is_premium === true;
  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.id === requestedPlanId) ?? null,
    [plans, requestedPlanId]
  );


  useEffect(() => {
    let mounted = true;

    async function loadPlans() {
      setPlansLoading(true);
      setLoadError(null);

      const { data, error } = await supabase
        .from("premium_plans")
        .select("id, name, price_tl, monthly_bonus_credits, credit_bonus_percentage, duration_months, is_active")
        .eq("is_active", true)
        .order("duration_months", { ascending: false })
        .order("price_tl", { ascending: true });

      if (!mounted) return;

      if (error) {
        console.error("Premium planları yüklenemedi:", error);
        setPlans([]);
        setLoadError("Plan bilgileri şu anda yüklenemiyor.");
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

  const [catalogUserId, setCatalogUserId] = useState(user?.id);
  if (catalogUserId !== user?.id) {
    setCatalogUserId(user?.id);
    setNativeStoreState(null);
    setNativeCatalog({ monthly: null, annual: null });
  }

  useEffect(() => {
    let mounted = true;
    const isNative = isAndroidNativeApp();

    if (!isNative || !user) {
      return () => {
        mounted = false;
      };
    }

    void loadNativePremiumCatalog(user.id)
      .then(({ state, catalog }) => {
        if (!mounted) return;
        setNativeStoreState(state);
        setNativeCatalog(catalog);
      })
      .catch((error) => {
        if (!mounted) return;
        console.warn("Google Play Premium kataloğu yüklenemedi:", error);
        setNativeStoreState({
          nativeAndroid: true,
          ready: false,
          reason: "catalog_unavailable",
        });
      });

    return () => {
      mounted = false;
    };
  }, [user]);

  const handlePremiumCheckout = async () => {
    if (
      !selectedPlan ||
      checkoutPlanId ||
      hasActivePremium ||
      !commercePlatformResolved
    ) {
      return;
    }

    if (!user) {
      router.replace("/sign-in");
      return;
    }

    setCheckoutPlanId(selectedPlan.id);
    setCheckoutError(null);
    setCheckoutNotice(null);

    try {
      if (nativeIos) {
        throw new Error("iOS satın alma henüz kullanıma açılmadı.");
      }

      if (nativeAndroid) {
        const purchase = await purchaseNativePremium({
          userId: user.id,
          durationMonths: Math.max(1, Number(selectedPlan.duration_months ?? 1)),
        });
        const serverActivated = await waitForServerPremium();

        if (serverActivated) {
          await refreshProfile();
          router.replace("/panel/premium?mobile_purchase=success");
          return;
        }

        setCheckoutNotice(
          purchase.entitlementActiveInCustomerInfo
            ? "Satın alma tamamlandı. Premium durumun kısa süre içinde güncellenecek."
            : "İşlem tamamlandı ancak üyelik henüz doğrulanmadı. Birkaç saniye sonra tekrar kontrol et."
        );
        setCheckoutPlanId(null);
        return;
      }

      if (!isIyzicoBuyerInputComplete(webBuyer)) {
        throw new Error("Ödeme bilgilerini eksiksiz doldur.");
      }

      const response = await fetch("/api/premium/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Teosfer-Client-Platform": "web",
        },
        body: JSON.stringify({ planId: selectedPlan.id, buyer: webBuyer }),
      });
      const result = (await response.json()) as CheckoutResponse;

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Ödeme işlemi başlatılamadı.");
      }
      if (result.paymentPageUrl) {
        window.location.assign(result.paymentPageUrl);
        return;
      }
      throw new Error("Ödeme sayfası oluşturulamadı.");
    } catch (error: unknown) {
      const cancelled =
        typeof error === "object" &&
        error !== null &&
        "userCancelled" in error &&
        Boolean((error as { userCancelled?: boolean }).userCancelled);

      if (cancelled) {
        setCheckoutPlanId(null);
        return;
      }

      console.error("Premium checkout hatası:", error);
      setCheckoutError(getErrorMessage(error, "Ödeme işlemi başlatılırken bir hata oluştu."));
      setCheckoutPlanId(null);
    }
  };

  const handleRestorePurchases = async () => {
    if (!user || restoreLoading || !nativeAndroid) return;

    setRestoreLoading(true);
    setCheckoutError(null);
    setCheckoutNotice(null);

    try {
      const restored = await restoreNativePremium(user.id);
      const serverActivated = restored.entitlementActiveInCustomerInfo
        ? await waitForServerPremium()
        : false;

      if (serverActivated) {
        await refreshProfile();
        router.replace("/panel/premium?mobile_restore=success");
        return;
      }

      setCheckoutNotice(
        restored.entitlementActiveInCustomerInfo
          ? "Aboneliğin bulundu. Premium durumun kısa süre içinde güncellenecek."
          : "Bu hesaba bağlı aktif bir Google Play Premium aboneliği bulunamadı."
      );
    } catch (error: unknown) {
      console.error("Premium restore hatası:", error);
      setCheckoutError(getErrorMessage(error, "Satın alımlar kontrol edilemedi."));
    } finally {
      setRestoreLoading(false);
    }
  };

  if (authLoading || plansLoading) return null;

  const durationMonths = Math.max(1, Number(selectedPlan?.duration_months ?? 1));
  const isAnnual = durationMonths >= 12;
  const nativePackage = isAnnual ? nativeCatalog.annual : nativeCatalog.monthly;
  const nativePlanUnavailable =
    nativeIos || (nativeAndroid && (nativeStoreState?.ready !== true || nativePackage === null));
  const price = Number(selectedPlan?.price_tl ?? 0);
  const monthlyEquivalent = price / durationMonths;
  const monthlyPlan = plans.find(
    (plan) => Math.max(1, Number(plan.duration_months ?? 1)) === 1
  );
  const monthlyReferencePrice = Number(monthlyPlan?.price_tl ?? 0);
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
  const displayPlanName = selectedPlan?.name.replace(/^Teosfer\s+/i, "") ?? "";

  return (
    <div className="mx-auto max-w-2xl">
      <header className="mb-5 flex items-center gap-3">
        <Link
          href="/panel/premium"
          aria-label="Premium seçeneklerine dön"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
        <div>
          <h1 className="text-[21px] font-extrabold tracking-[-0.03em] text-[var(--ts-text)]">
            Ödeme
          </h1>
          <p className="mt-0.5 text-[12px] text-[var(--ts-text-secondary)]">
            Planını kontrol et ve ödemeyi tamamla.
          </p>
        </div>
      </header>

      {loadError || !requestedPlanId || !selectedPlan ? (
        <section className="rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5">
          <p className="text-sm font-semibold text-[var(--ts-text-secondary)]">
            {loadError ?? "Seçilen Premium plan bulunamadı."}
          </p>
          <Link
            href="/panel/premium"
            className="mt-4 inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--ts-brand)] px-4 text-sm font-bold text-white"
          >
            Planlara dön
          </Link>
        </section>
      ) : (
        <>
          <section className="rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 sm:p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex rounded-full bg-[var(--ts-brand-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--ts-brand-strong)]">
                  {isAnnual ? "Yıllık plan" : "Aylık plan"}
                </span>
                <h2 className="mt-2.5 text-[18px] font-extrabold text-[var(--ts-text)]">
                  {displayPlanName}
                </h2>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand-strong)]">
                <Crown size={18} strokeWidth={1.7} aria-hidden="true" />
              </span>
            </div>

            <p className="mt-4 text-[26px] font-extrabold tracking-[-0.035em] text-[var(--ts-text)]">
              {!commercePlatformResolved
                ? "—"
                : nativeIos
                  ? "Yakında"
                : nativeAndroid && nativePackage?.product.priceString
                  ? nativePackage.product.priceString
                  : price.toLocaleString("tr-TR", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
              {commercePlatform === "web" ? (
                <span className="text-[12px] font-semibold tracking-normal text-[var(--ts-text-secondary)]">
                  TL / {durationMonths} ay
                </span>
              ) : null}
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

            <div className="mt-4 grid grid-cols-3 gap-2">
              <PlanMetric label="Günlük devam" value="+10 soru" />
              <PlanMetric
                label="Her ay bonus"
                value={String(Math.max(0, Number(selectedPlan.monthly_bonus_credits ?? 0))) + " kredi"}
              />
              <PlanMetric
                label="Kredi bonusu"
                value={"%" + Math.max(0, Number(selectedPlan.credit_bonus_percentage ?? 0))}
              />
            </div>
          </section>

          {hasActivePremium ? (
            <StatusMessage text="Premium üyeliğin zaten aktif. Yeni bir ödeme başlatmana gerek yok." />
          ) : (
            <>
              {commercePlatform === "web" ? (
                <div className="mt-4">
                  <IyzicoBuyerForm
                    value={webBuyer}
                    onChange={setWebBuyer}
                    disabled={Boolean(checkoutPlanId)}
                  />
                </div>
              ) : null}

              {nativeIos ? (
                <StatusMessage text="iOS satın alımları henüz kullanıma açılmadı." />
              ) : null}
              {nativeAndroid && nativeStoreState?.ready === false ? (
                <StatusMessage text="Google Play bağlantısı şu anda hazır değil. Daha sonra tekrar deneyebilirsin." />
              ) : null}
              {checkoutError ? <StatusMessage text={checkoutError} role="alert" /> : null}
              {checkoutNotice ? <StatusMessage text={checkoutNotice} role="status" /> : null}

              <button
                type="button"
                onClick={() => void handlePremiumCheckout()}
                disabled={
                  !commercePlatformResolved ||
                  Boolean(checkoutPlanId) ||
                  nativePlanUnavailable
                }
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white hover:bg-[var(--ts-brand-pressed)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/35 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <CreditCard size={17} strokeWidth={1.8} aria-hidden="true" />
                {!commercePlatformResolved
                  ? "Ödeme yöntemi hazırlanıyor"
                  : checkoutPlanId
                    ? "Ödeme sayfası açılıyor"
                    : nativeIos
                      ? "iOS Satın Alma Hazırlanıyor"
                    : nativeAndroid
                      ? "Google Play ile devam et"
                      : "Güvenli ödemeye geç"}
              </button>

              {nativeAndroid ? (
                <button
                  type="button"
                  onClick={() => void handleRestorePurchases()}
                  disabled={restoreLoading || nativeStoreState?.ready !== true}
                  className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 text-xs font-bold text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <ShieldCheck size={16} aria-hidden="true" />
                  {restoreLoading ? "Satın alımlar kontrol ediliyor" : "Satın alımı geri yükle"}
                </button>
              ) : null}
            </>
          )}

          <p className="mt-4 text-center text-[11px] leading-5 text-[var(--ts-muted)]">
            Devam ederek seçtiğin planın ödeme işlemine geçersin.
          </p>
        </>
      )}
    </div>
  );
}

function PlanMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[var(--ts-surface-soft)] px-3 py-2.5">
      <p className="text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ts-muted)]">
        {label}
      </p>
      <p className="mt-1 flex items-center gap-1.5 text-[12px] font-bold text-[var(--ts-text)]">
        <CheckCircle2 size={13} className="text-[var(--ts-teal)]" aria-hidden="true" />
        {value}
      </p>
    </div>
  );
}

function StatusMessage({
  text,
  role,
}: {
  text: string;
  role?: "alert" | "status";
}) {
  return (
    <div
      role={role}
      className="mt-4 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3.5 py-3 text-[12px] font-medium leading-5 text-[var(--ts-text-secondary)]"
    >
      {text}
    </div>
  );
}
