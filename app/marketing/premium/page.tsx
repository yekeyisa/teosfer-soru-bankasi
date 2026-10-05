"use client";

import { useClientReady } from "@/lib/use-client-ready";

import { useEffect, useState } from "react";
import type { ElementType } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Crown,
  Loader2,
  ShieldCheck,
  Sparkles,
  Star,
  WalletCards,
} from "lucide-react";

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

interface PremiumPlan {
  id: string;
  name: string;
  price_tl: number | string;
  monthly_bonus_credits: number | null;
  credit_bonus_percentage: number | null;
  duration_months: number | null;
  is_active: boolean;
}

type CheckoutResponse = {
  success?: boolean;
  error?: string;
  paymentPageUrl?: string;
};

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

export default function PremiumPage() {
  const { user, profile, loading: authLoading, refreshProfile } = useAuth();
  const router = useRouter();
  const [plans, setPlans] = useState<PremiumPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const clientReady = useClientReady();
  const commercePlatform = clientReady
    ? isAndroidNativeApp() ? "android-native" : isIosNativeApp() ? "ios-native" : "web"
    : "checking";
  const [webBuyer, setWebBuyer] = useState<IyzicoBuyerInput>(EMPTY_IYZICO_BUYER_INPUT);
  const [nativeStoreState, setNativeStoreState] = useState<RevenueCatReadyState | null>(null);
  const [nativeCatalog, setNativeCatalog] = useState<NativePremiumCatalog>({
    monthly: null,
    annual: null,
  });
  const requestedPlanId = clientReady ? new URLSearchParams(window.location.search).get("plan") : null;
  const selectedPlanId = plans.some((plan) => plan.id === requestedPlanId) ? requestedPlanId : null;

  const nativeAndroid = commercePlatform === "android-native";
  const nativeIos = commercePlatform === "ios-native";
  const commercePlatformResolved = commercePlatform !== "checking";
  const hasActivePremium = profile?.is_premium === true;

  useEffect(() => {
    let mounted = true;

    async function loadPlans() {
      setLoading(true);
      setLoadError(null);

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
        setLoadError("Premium plan bilgileri şu anda yüklenemiyor.");
      } else {
        setPlans((data ?? []) as PremiumPlan[]);
      }

      setLoading(false);
    }

    void loadPlans();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (loading || plans.length === 0) {
      return;
    }

    const planId = new URLSearchParams(window.location.search).get("plan");

    if (!planId || !plans.some((plan) => plan.id === planId)) return;

    window.requestAnimationFrame(() => {
      document
        .getElementById(`premium-plan-${planId}`)
        ?.scrollIntoView({
          block: "center",
        });
    });
  }, [loading, plans]);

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

  const handlePremiumCheckout = async (planId: string) => {
    if (checkoutPlanId || hasActivePremium || !commercePlatformResolved) return;

    if (!user) {
      router.replace("/sign-in");
      return;
    }

    const selectedPlan = plans.find((plan) => plan.id === planId);
    if (!selectedPlan) {
      setCheckoutError("Seçilen Premium plan bulunamadı.");
      return;
    }

    setCheckoutPlanId(planId);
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
            ? "Google Play satın alımı tamamlandı. Sunucu doğrulaması birkaç saniye gecikebilir; Premium durumu RevenueCat webhook kaydı geldikten sonra otomatik açılır."
            : "Google Play işlemi tamamlandı ancak Premium entitlement henüz RevenueCat tarafından aktif görünmüyor. Birkaç saniye sonra tekrar kontrol et."
        );
        setCheckoutPlanId(null);
        return;
      }

      if (!isIyzicoBuyerInputComplete(webBuyer)) {
        throw new Error("Iyzico ile ödeme için web ödeme bilgilerini eksiksiz doldurun.");
      }

      const response = await fetch("/api/premium/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Teosfer-Client-Platform": "web",
        },
        body: JSON.stringify({ planId, buyer: webBuyer }),
      });

      const result = (await response.json()) as CheckoutResponse;

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Premium ödeme işlemi başlatılamadı.");
      }

      if (result.paymentPageUrl) {
        window.location.assign(result.paymentPageUrl);
        return;
      }

      throw new Error("Premium ödeme sayfası oluşturulamadı.");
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
      setCheckoutError(
        getErrorMessage(error, "Premium ödeme işlemi başlatılırken bir hata oluştu.")
      );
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
          ? "Google Play aboneliği bulundu. Sunucu doğrulaması RevenueCat webhook kaydıyla tamamlanıyor."
          : "Bu TEOSFER hesabına bağlı aktif bir Google Play Premium aboneliği bulunamadı."
      );
    } catch (error: unknown) {
      console.error("Premium restore hatası:", error);
      setCheckoutError(
        getErrorMessage(error, "Google Play satın alımları kontrol edilemedi.")
      );
    } finally {
      setRestoreLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#C1A15D]/15 via-white to-[#C1A15D]/15 px-4 py-10 dark:from-[#090a15] dark:via-[#0b0d14] dark:to-[#0F1117] sm:px-6">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/panel/premium"
          className="mb-8 inline-flex items-center gap-2 text-sm font-black text-[#C1A15D] hover:underline dark:text-[#C1A15D]"
        >
          <ArrowLeft size={16} /> Premium merkezine dön
        </Link>

        <header className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C1A15D]/20 bg-[#C1A15D]/10 px-4 py-2 text-xs font-black text-[#C1A15D] dark:text-[#C1A15D]">
            <Crown size={16} /> TEOSFER PREMIUM
          </div>

          <h1 className="mt-5 text-4xl font-black tracking-tight text-slate-950 dark:text-white sm:text-5xl">
            Premium&apos;u pahalı değil, avantajlı hisset
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            Aylık plan esnek başlangıç sunar; yıllık plan aynı Premium avantajlarını daha düşük
            aylık maliyetle 12 ay boyunca korur. Kredi ekonomisi devam eder.
          </p>
        </header>

        {hasActivePremium && (
          <div className="mx-auto mt-7 max-w-3xl rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-center">
            <div className="flex items-center justify-center gap-2 text-sm font-black text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 size={18} /> Premium üyeliğin aktif
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Aktif üyelik varken yeni satın alma başlatılmaz. Mevcut durum profil kaydından gösterilir.
            </p>
          </div>
        )}

        <section className="mt-10">
          {nativeIos && (
            <div className="mb-4 rounded-2xl border border-[#C1A15D]/20 bg-[#C1A15D]/10 p-4 text-center text-xs font-bold text-[#C1A15D]">
              iOS satın alımları henüz kullanıma açılmadı.
            </div>
          )}
          {nativeAndroid && nativeStoreState && !nativeStoreState.ready && (
            <div className="mb-4 rounded-2xl border border-[#C1A15D]/20 bg-[#C1A15D]/10 p-4 text-center text-xs font-bold text-[#C1A15D] dark:text-[#C1A15D]">
              Google Play Premium kodu hazır. Proje sonunda RevenueCat Android public key ve native SDK bağlantısı tamamlandığında satın alma otomatik olarak Google Play üzerinden açılacak.
            </div>
          )}

          {commercePlatform === "web" && !hasActivePremium && (
            <div className="mb-5">
              <IyzicoBuyerForm
                value={webBuyer}
                onChange={setWebBuyer}
                disabled={Boolean(checkoutPlanId)}
              />
            </div>
          )}

          {authLoading || loading ? null : loadError ? (
            <div className="rounded-[28px] border border-rose-500/20 bg-rose-500/10 p-6 text-center text-sm font-bold text-rose-700 dark:text-rose-400">
              {loadError}
            </div>
          ) : plans.length === 0 ? (
            <div className="rounded-[28px] border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-white/10 dark:bg-white/[0.03]">
              <Crown size={34} className="mx-auto text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-bold text-slate-600 dark:text-slate-300">
                Şu anda aktif Premium plan bulunmuyor.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {plans.map((plan) => {
                const price = Number(plan.price_tl);
                const durationMonths = Math.max(1, Number(plan.duration_months ?? 1));
                const periodBonus = Math.max(0, Number(plan.monthly_bonus_credits ?? 0));
                const packageBonus = Math.max(0, Number(plan.credit_bonus_percentage ?? 0));
                const isCheckingOut = checkoutPlanId === plan.id;
                const highlighted = durationMonths >= 12;
                const nativePackage = highlighted ? nativeCatalog.annual : nativeCatalog.monthly;
                const nativePriceString = nativeAndroid
                  ? nativePackage?.product.priceString?.trim() || null
                  : null;
                const nativePlanUnavailable =
                  nativeIos || (nativeAndroid &&
                  (nativeStoreState?.ready !== true || nativePackage === null));
                const monthlyPlan = plans.find(
                  (candidate) => Math.max(1, Number(candidate.duration_months ?? 1)) === 1
                );
                const monthlyReferencePrice = Number(monthlyPlan?.price_tl ?? 0);
                const monthlyEquivalent =
                  Number.isFinite(price) && durationMonths > 0 ? price / durationMonths : 0;
                const referenceTotal =
                  monthlyReferencePrice > 0 ? monthlyReferencePrice * durationMonths : 0;
                const savings =
                  highlighted && referenceTotal > price ? referenceTotal - price : 0;
                const monthsSaved =
                  highlighted && monthlyReferencePrice > 0
                    ? Math.max(0, durationMonths - price / monthlyReferencePrice)
                    : 0;

                return (
                  <article
                    id={`premium-plan-${plan.id}`}
                    key={plan.id}
                    aria-current={selectedPlanId === plan.id ? "true" : undefined}
                    className={`relative flex scroll-mt-6 flex-col rounded-[28px] border bg-white p-6 shadow-xl dark:bg-[#11131d] ${
                      selectedPlanId === plan.id
                        ? "border-[#C1A15D]/70 ring-2 ring-[#C1A15D]/25 dark:border-[#C1A15D]/70"
                        : highlighted
                          ? "border-[#C1A15D]/35 ring-1 ring-[#C1A15D]/20 dark:border-[#C1A15D]/50"
                          : "border-slate-200 dark:border-white/10"
                    }`}
                  >
                    {highlighted && (
                      <span className="absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full bg-[#C1A15D] px-3 py-1 text-[9px] font-black uppercase tracking-wider text-[#0F1117]">
                        <Star size={11} fill="currentColor" />
                        En avantajlı
                      </span>
                    )}

                    <div className={highlighted ? "pt-2" : ""}>
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-[#C1A15D] dark:text-[#C1A15D]">
                            {durationMonths >= 12 ? "Yıllık Premium" : "Aylık Premium"}
                          </p>
                          <h2 className="mt-1 text-xl font-black text-slate-950 dark:text-white">
                            {plan.name}
                          </h2>
                        </div>
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#C1A15D]/10 text-[#C1A15D] dark:text-[#C1A15D]">
                          <Crown size={21} />
                        </div>
                      </div>

                      <div className="mt-6">
                        <span className="text-4xl font-black text-[#C1A15D] dark:text-[#C1A15D]">
                          {!commercePlatformResolved
                            ? "—"
                            : nativeIos
                              ? "Yakında"
                            : nativePriceString ??
                              (Number.isFinite(price)
                                ? `${price.toLocaleString("tr-TR", {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })} TL`
                                : "—")}
                        </span>
                        <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {!commercePlatformResolved
                            ? "Ödeme yöntemi kontrol ediliyor"
                            : nativeAndroid
                              ? `${durationMonths} aylık Premium erişimi · Google Play`
                              : `${durationMonths} aylık Premium erişimi · tek ödeme`}
                        </p>
                      </div>

                      {highlighted && monthlyEquivalent > 0 && (
                        <div className="mt-4 rounded-2xl bg-[#C1A15D]/[0.08] p-4">
                          <p className="text-sm font-black text-[#C1A15D] dark:text-[#C1A15D]">
                            {monthlyEquivalent.toLocaleString("tr-TR", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })} TL/ay karşılığı
                          </p>
                          {savings > 0 && (
                            <p className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
                              Aylık plana göre {savings.toLocaleString("tr-TR", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })} TL avantaj
                              {monthsSaved >= 1
                                ? ` · yaklaşık ${Math.round(monthsSaved)} ay fiyat avantajı`
                                : ""}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="mt-6 space-y-3">
                        <Benefit
                          icon={Coins}
                          text={`Her üyelik ayında ${periodBonus.toLocaleString("tr-TR")} bonus kredi`}
                        />
                        <Benefit
                          icon={WalletCards}
                          text={`Kredi paketlerinde %${packageBonus} plan bonusu`}
                        />
                        <Benefit
                          icon={ShieldCheck}
                          text="Bonuslar ve üyelik hakları sunucu kayıtlarıyla, tekrar ödemeye kapalı şekilde uygulanır"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePremiumCheckout(plan.id)}
                      disabled={
                        !commercePlatformResolved ||
                        Boolean(checkoutPlanId) ||
                        hasActivePremium ||
                        nativePlanUnavailable
                      }
                      className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C1A15D] px-5 text-sm font-bold text-[#0F1117] shadow-sm transition hover:bg-[#b0914d] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {hasActivePremium ? (
                        <>
                          <CheckCircle2 size={17} /> Üyeliğin Aktif
                        </>
                      ) : !commercePlatformResolved ? (
                        <>
                          <Loader2 size={17} className="animate-spin" />
                          Ödeme Yöntemi Hazırlanıyor
                        </>
                      ) : isCheckingOut ? (
                        <>
                          <Loader2 size={17} className="animate-spin" />
                          {nativeAndroid ? "Google Play Açılıyor..." : "Ödeme Açılıyor..."}
                        </>
                      ) : (
                        <>
                          <Crown size={17} />
                          {nativeIos
                            ? "iOS Satın Alma Hazırlanıyor"
                            : nativeAndroid
                            ? nativeStoreState === null
                              ? "Google Play Hazırlanıyor"
                              : nativeStoreState.ready === false
                                ? "Google Play Bağlantısı Bekleniyor"
                                : nativePackage === null
                                  ? "Mağaza Paketi Bulunamadı"
                                  : highlighted
                                    ? "Google Play ile Yıllık Al"
                                    : "Google Play ile Aylık Al"
                            : highlighted
                              ? "Yıllık Planı Seç"
                              : "Aylık Planı Seç"}
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          {checkoutError && !hasActivePremium && (
            <div className="mt-4 rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 text-center text-xs font-bold text-rose-700 dark:text-rose-400">
              {checkoutError}
            </div>
          )}

          {checkoutNotice && !hasActivePremium && (
            <div className="mt-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-center text-xs font-bold text-emerald-700 dark:text-emerald-400">
              {checkoutNotice}
            </div>
          )}

          {nativeAndroid && !hasActivePremium && (
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={handleRestorePurchases}
                disabled={restoreLoading || nativeStoreState?.ready !== true}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#C1A15D]/20 bg-white px-4 text-xs font-black text-[#C1A15D] transition hover:border-[#C1A15D]/35 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white/[0.03] dark:text-[#C1A15D]"
              >
                {restoreLoading ? (
                  <><Loader2 size={15} className="animate-spin" /> Google Play kontrol ediliyor...</>
                ) : (
                  <><ShieldCheck size={15} /> Google Play satın alımını geri yükle</>
                )}
              </button>
            </div>
          )}
        </section>

        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          <InfoCard
            icon={Sparkles}
            title="Plan verisi"
            description="Fiyat ve bonus oranları uygulama koduna gömülmez; aktif plan kayıtlarından gelir."
          />
          <InfoCard
            icon={Coins}
            title="Kredi devam eder"
            description="Premium üyelik kredi ekonomisini korur; kredi gerektiren içerikler ayrıca yetkilendirilir."
          />
          <InfoCard
            icon={ShieldCheck}
            title="Sunucu otoritesi"
            description="Ekrandaki üyelik etiketi yetki kaynağı değildir; korunan işlemler sunucuda kontrol edilmelidir."
          />
        </section>
      </div>
    </div>
  );
}

function Benefit({ icon: Icon, text }: { icon: ElementType; text: string }) {
  return (
    <div className="flex items-start gap-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
        <Icon size={13} />
      </div>
      <span className="leading-6">{text}</span>
    </div>
  );
}

function InfoCard({
  icon: Icon,
  title,
  description,
}: {
  icon: ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-[22px] border border-[#C1A15D]/15 bg-white/70 p-4 backdrop-blur-sm dark:bg-white/[0.03]">
      <Icon size={18} className="text-[#C1A15D] dark:text-[#C1A15D]" />
      <h3 className="mt-3 text-xs font-black text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
        {description}
      </p>
    </div>
  );
}
