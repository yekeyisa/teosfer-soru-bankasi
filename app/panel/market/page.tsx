"use client";

import { useClientReady } from "@/lib/use-client-ready";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Coins,
  CreditCard,
  Crown,
  ShieldCheck,
  Star,
  WalletCards,
  X,
  XCircle,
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
  loadNativeCreditCatalog,
  purchaseNativeCreditPackage,
  type NativeCreditCatalog,
} from "@/lib/mobile/revenuecat";
import { supabase } from "@/lib/supabaseClient";

interface CreditPackage {
  id: string;
  name: string;
  credits: number;
  price_tl: number | string;
  badge: string | null;
  is_popular: boolean | null;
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

export default function MarketPage() {
  const {
    user,
    profile: authProfile,
    loading: authLoading,
    refreshProfile,
  } = useAuth();
  const searchParams = useSearchParams();

  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [isLoadingPackages, setIsLoadingPackages] = useState(true);
  const [packageError, setPackageError] = useState<string | null>(null);
  const [checkoutPackageId, setCheckoutPackageId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [nativeCreditCatalog, setNativeCreditCatalog] =
    useState<NativeCreditCatalog>({});
  const [nativeCatalogLoading, setNativeCatalogLoading] = useState(false);
  const [nativeCatalogReady, setNativeCatalogReady] = useState(false);
  const [premiumBonusPercentage, setPremiumBonusPercentage] = useState(0);
  const [hasActivePremium, setHasActivePremium] = useState(false);
  const clientReady = useClientReady();
  const commercePlatform = clientReady
    ? isAndroidNativeApp() ? "android-native" : isIosNativeApp() ? "ios-native" : "web"
    : "checking";

  const [webBuyer, setWebBuyer] = useState<IyzicoBuyerInput>(EMPTY_IYZICO_BUYER_INPUT);
  const [selectedWebPackageId, setSelectedWebPackageId] = useState<string | null>(null);

  const nativeAndroid = commercePlatform === "android-native";
  const nativeIos = commercePlatform === "ios-native";
  const commercePlatformResolved = commercePlatform !== "checking";
  const credits = Math.max(0, Number(authProfile?.credits ?? 0));
  const selectedWebPackage = useMemo(
    () => packages.find((pkg) => pkg.id === selectedWebPackageId) ?? null,
    [packages, selectedWebPackageId]
  );


  useEffect(() => {
    let mounted = true;

    async function loadPackages() {
      setIsLoadingPackages(true);
      setPackageError(null);

      const { data, error } = await supabase
        .from("credit_packages")
        .select("id, name, credits, price_tl, badge, is_popular")
        .order("price_tl", { ascending: true });

      if (!mounted) return;

      if (error) {
        console.error("Kredi paketleri yüklenemedi:", error);
        setPackageError("Kredi paketleri şu anda yüklenemiyor.");
        setPackages([]);
      } else {
        setPackages((data ?? []) as CreditPackage[]);
      }

      setIsLoadingPackages(false);
    }

    void loadPackages();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadNativeCatalog() {
      if (!nativeAndroid || !user || packages.length === 0) {
        if (mounted) {
          setNativeCreditCatalog({});
          setNativeCatalogReady(false);
          setNativeCatalogLoading(false);
        }
        return;
      }

      setNativeCatalogLoading(true);

      try {
        const result = await loadNativeCreditCatalog(
          user.id,
          packages.map((pkg) => pkg.id)
        );

        if (!mounted) return;
        setNativeCreditCatalog(result.catalog);
        setNativeCatalogReady(result.state.ready);
      } catch (error) {
        console.error("Google Play kredi kataloğu yüklenemedi:", error);
        if (!mounted) return;
        setNativeCreditCatalog({});
        setNativeCatalogReady(false);
      } finally {
        if (mounted) setNativeCatalogLoading(false);
      }
    }

    void loadNativeCatalog();

    return () => {
      mounted = false;
    };
  }, [nativeAndroid, packages, user]);

  useEffect(() => {
    let mounted = true;

    async function loadPremiumAdvantage() {
      const centralPremium = authProfile?.is_premium === true;

      if (!user || !centralPremium) {
        if (mounted) {
          setHasActivePremium(false);
          setPremiumBonusPercentage(0);
        }
        return;
      }

      if (mounted) {
        setHasActivePremium(true);
      }

      // Premium authority comes from the server-refreshed profile cache.
      // Web and RevenueCat subscriptions are normalized into the same
      // premium_subscriptions benefit snapshot model on the server.
      const { data: subscription, error: subscriptionError } = await supabase
        .from("premium_subscriptions")
        .select("plan_id, status, ends_at, credit_bonus_percentage_snapshot")
        .eq("user_id", user.id)
        .gt("ends_at", new Date().toISOString())
        .not("status", "in", "(expired,refunded,revoked,inactive)")
        .order("ends_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!mounted) return;

      if (subscriptionError || !subscription) {
        setPremiumBonusPercentage(0);
        return;
      }

      if (subscription.credit_bonus_percentage_snapshot !== null) {
        setPremiumBonusPercentage(
          Math.max(0, Number(subscription.credit_bonus_percentage_snapshot ?? 0))
        );
        return;
      }

      const { data: premiumPlan, error: planError } = await supabase
        .from("premium_plans")
        .select("credit_bonus_percentage")
        .eq("id", subscription.plan_id)
        .maybeSingle();

      if (!mounted) return;

      if (planError || !premiumPlan) {
        setPremiumBonusPercentage(0);
        return;
      }

      setPremiumBonusPercentage(
        Math.max(0, Number(premiumPlan.credit_bonus_percentage ?? 0))
      );
    }

    void loadPremiumAdvantage();

    return () => {
      mounted = false;
    };
  }, [authProfile?.is_premium, user]);

  const paymentStatus = useMemo(() => {
    const payment = searchParams.get("payment");
    const error = searchParams.get("error");

    if (payment === "success") {
      return {
        type: "success" as const,
        text: "Ödemen başarıyla tamamlandı. Kredilerin hesabına eklendi.",
      };
    }

    if (error) {
      return {
        type: "error" as const,
        text: "Ödeme tamamlanamadı. Lütfen tekrar deneyin.",
      };
    }

    return null;
  }, [searchParams]);

  const handleCheckout = async (packageId: string, buyerConfirmed = false) => {
    if (!user || checkoutPackageId || !commercePlatformResolved) return;

    setCheckoutError(null);
    setCheckoutNotice(null);

    if (nativeIos) {
      setCheckoutError("iOS satın alma henüz kullanıma açılmadı.");
      return;
    }

    if (commercePlatform === "web" && !buyerConfirmed) {
      setSelectedWebPackageId(packageId);
      return;
    }

    setCheckoutPackageId(packageId);

    if (nativeAndroid) {
      try {
        if (!nativeCreditCatalog[packageId]) {
          throw new Error(
            "Bu kredi paketi için Google Play ürünü yapılandırılmamış veya mağazadan yüklenemedi."
          );
        }

        const previousCredits = Number(authProfile?.credits ?? 0);
        await purchaseNativeCreditPackage({ userId: user.id, packageId });

        // Store success is not credit authority. Wait only for the user's own
        // server-side profile balance, which the verified webhook updates.
        let serverConfirmed = false;
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const { data } = await supabase
            .from("profiles")
            .select("credits")
            .eq("id", user.id)
            .maybeSingle();

          if (Number(data?.credits ?? previousCredits) > previousCredits) {
            serverConfirmed = true;
            break;
          }

          if (attempt < 7) {
            await new Promise((resolve) => window.setTimeout(resolve, 900));
          }
        }

        if (serverConfirmed) {
          await refreshProfile();
          setCheckoutNotice(
            "Satın alma tamamlandı. Kredilerin bakiyene eklendi."
          );
          return;
        }

        setCheckoutNotice(
          "Satın alma tamamlandı. Kredilerin kısa süre içinde bakiyene yansıyacak."
        );
      } catch (error: unknown) {
        console.error("Google Play kredi satın alma hatası:", error);
        setCheckoutError(
          getErrorMessage(error, "Google Play satın alma başlatılamadı.")
        );
      } finally {
        setCheckoutPackageId(null);
      }
      return;
    }

    if (!isIyzicoBuyerInputComplete(webBuyer)) {
      setCheckoutError("Ödeme bilgilerini eksiksiz doldurun.");
      setCheckoutPackageId(null);
      return;
    }

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Teosfer-Client-Platform": "web",
        },
        body: JSON.stringify({ packageId, buyer: webBuyer }),
      });

      const result = (await response.json()) as CheckoutResponse;

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Ödeme başlatılamadı.");
      }

      if (result.paymentPageUrl) {
        setSelectedWebPackageId(null);
        window.location.assign(result.paymentPageUrl);
        return;
      }

      throw new Error("Ödeme sayfası oluşturulamadı.");
    } catch (error: unknown) {
      console.error("Checkout hatası:", error);
      setCheckoutError(
        getErrorMessage(error, "Ödeme başlatılırken bir hata oluştu.")
      );
      setCheckoutPackageId(null);
    }
  };

  if (authLoading) {
    return null;
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-sm font-medium text-[var(--ts-text-secondary)]">
          Kredi marketini kullanmak için giriş yapmalısın.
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
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex items-center gap-3">
        <Link
          href="/panel/profil"
          aria-label="Profile dön"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] shadow-sm transition hover:border-[var(--ts-brand)] hover:text-[var(--ts-brand)]"
        >
          <ArrowLeft size={18} />
        </Link>

        <div>
          <h1 className="text-2xl font-black tracking-tight text-[var(--ts-text)]">
            Kredi
          </h1>
        </div>
      </div>

      {paymentStatus && (
        <div
          role="status"
          className="mb-4 flex items-start gap-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 text-[var(--ts-text-secondary)]"
        >
          {paymentStatus.type === "success" ? (
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
          ) : (
            <XCircle size={19} className="mt-0.5 shrink-0" />
          )}
          <span className="text-xs font-bold leading-5">{paymentStatus.text}</span>
        </div>
      )}

      <section className="relative overflow-hidden rounded-[28px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 text-[var(--ts-text)] shadow-[var(--ts-shadow)] sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[var(--ts-brand-soft)] opacity-40 blur-3xl"
        />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] px-3 py-1 text-[11px] font-black uppercase tracking-[0.14em] text-[var(--ts-brand)]">
              <WalletCards size={13} />
              Kredi Bakiyesi
            </div>
            <div className="mt-4 flex items-end gap-2">
              <Coins size={31} />
              <span className="text-4xl font-black leading-none">
                {credits.toLocaleString("tr-TR")}
              </span>
              <span className="pb-0.5 text-sm font-black">kredi</span>
            </div>
            <p className="mt-3 max-w-xl text-xs font-semibold leading-5 text-[var(--ts-text-secondary)]">
              Kredilerini testlerde, denemelerde ve kredi gerektiren içeriklerde
              kullanabilirsin.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 py-3 text-xs font-black text-[var(--ts-text-secondary)]">
            <ShieldCheck size={17} />
            Güvenli bakiye
          </div>
        </div>
      </section>

      <section
        className={`mt-4 rounded-[24px] border p-4 sm:p-5 ${
          hasActivePremium
            ? "border-[var(--ts-brand)] bg-[var(--ts-brand-soft)]"
            : "border-[var(--ts-border)] bg-[var(--ts-surface)]"
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
              <Crown size={19} />
            </div>
            <div>
              <h2 className="text-sm font-black text-[var(--ts-text)]">
                {hasActivePremium
                  ? "Premium kredi avantajın aktif"
                  : "Premium ile kredi avantajlarını incele"}
              </h2>
              <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                {hasActivePremium && premiumBonusPercentage > 0
                  ? `Aktif planın kredi paketlerinde %${premiumBonusPercentage} bonus sağlıyor.`
                  : "Premium üyeliğinde kredi paketlerine ek bonus kazanırsın."}
              </p>
            </div>
          </div>

          <Link
            href="/panel/premium"
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] px-3 text-xs font-black text-[var(--ts-brand)] transition hover:border-[var(--ts-brand)]"
          >
            Premium
            <ArrowRight size={14} />
          </Link>
        </div>
      </section>

      <section className="mt-7">
        <div className="mb-4">
          <p className="text-[11px] font-black uppercase tracking-[0.16em] text-[var(--ts-muted)]">
            Satın Alma
          </p>
          <h2 className="mt-1 text-lg font-black text-[var(--ts-text)]">
            Kredi Paketleri
          </h2>
        </div>

        {nativeIos && (
          <div className="mb-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-4 text-xs font-bold leading-5 text-[var(--ts-text-secondary)]">
            iOS satın alımları henüz kullanıma açılmadı.
          </div>
        )}

        {nativeAndroid && !nativeCatalogReady && (
          <div className="mb-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-4 text-xs font-bold leading-5 text-[var(--ts-text-secondary)]">
            Kredi paketleri şu anda Google Play üzerinden satın alınamıyor.
          </div>
        )}

        {isLoadingPackages ? null : packageError ? (
          <div className="rounded-[24px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 text-sm font-bold text-[var(--ts-text-secondary)]">
            {packageError}
          </div>
        ) : packages.length === 0 ? (
          <div className="rounded-[24px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-8 text-center">
            <Coins size={32} className="mx-auto text-[var(--ts-muted)]" />
            <p className="mt-3 text-sm font-bold text-[var(--ts-text-secondary)]">
              Şu anda satışta kredi paketi bulunmuyor.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {packages.map((pkg) => {
              const price = Number(pkg.price_tl);
              const isPopular = pkg.is_popular === true;
              const premiumBonusCredits =
                hasActivePremium && premiumBonusPercentage > 0
                  ? Math.floor((pkg.credits * premiumBonusPercentage) / 100)
                  : 0;
              const totalCredits = pkg.credits + premiumBonusCredits;
              const nativeProduct = nativeCreditCatalog[pkg.id]?.product;
              const nativeProductReady = Boolean(nativeProduct);

              return (
                <article
                  key={pkg.id}
                  className={`relative flex min-h-[250px] flex-col rounded-[22px] border bg-[var(--ts-surface)] p-4 shadow-sm ${
                    isPopular
                      ? "border-[var(--ts-brand)] ring-1 ring-[var(--ts-brand-soft)]"
                      : "border-[var(--ts-border)]"
                  }`}
                >
                  {isPopular && (
                    <span className="absolute -top-3 left-4 inline-flex items-center gap-1 rounded-full bg-[var(--ts-brand)] px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white">
                      <Star size={11} fill="currentColor" />
                      Popüler
                    </span>
                  )}

                  <div className={isPopular ? "pt-2" : ""}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-black text-[var(--ts-text)]">
                          {pkg.name}
                        </h3>
                        {pkg.badge &&
                          pkg.badge.trim().toLocaleLowerCase("tr-TR") !== "popüler" && (
                          <span className="mt-2 inline-flex rounded-lg bg-[var(--ts-surface-soft)] px-2 py-1 text-[11px] font-bold text-[var(--ts-text-secondary)]">
                            {pkg.badge}
                          </span>
                        )}
                      </div>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] text-[var(--ts-brand)] sm:h-10 sm:w-10">
                        <Coins size={19} strokeWidth={1.75} />
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="flex items-end gap-1.5">
                        <span className="text-2xl font-black text-[var(--ts-text)] sm:text-3xl">
                          {totalCredits.toLocaleString("tr-TR")}
                        </span>
                        <span className="mb-1 text-xs font-bold text-[var(--ts-muted)]">kredi</span>
                      </div>

                      {premiumBonusCredits > 0 && (
                        <p className="mt-1 text-[11px] font-bold text-[var(--ts-brand)]">
                          {pkg.credits.toLocaleString("tr-TR")} + {premiumBonusCredits.toLocaleString("tr-TR")} Premium bonus
                        </p>
                      )}

                      <p className="mt-2 text-lg font-black text-[var(--ts-brand)] sm:text-xl">
                        {!commercePlatformResolved
                          ? "—"
                          : nativeIos
                            ? "Yakında"
                            : nativeAndroid
                            ? nativeProduct?.priceString || "Google Play"
                            : Number.isFinite(price)
                              ? `${price.toLocaleString("tr-TR", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })} TL`
                              : "—"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCheckout(pkg.id)}
                    disabled={
                      !commercePlatformResolved ||
                      nativeIos ||
                      Boolean(checkoutPackageId) ||
                      (nativeAndroid && (!nativeProductReady || nativeCatalogLoading))
                    }
                    className="mt-auto inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {!commercePlatformResolved ? (
                      <>
                        <ShieldCheck size={16} />
                        Ödeme Yöntemi Hazırlanıyor
                      </>
                    ) : nativeIos ? (
                      <>
                        <ShieldCheck size={16} />
                        iOS Satın Alma Hazırlanıyor
                      </>
                    ) : nativeAndroid ? (
                      <>
                        <ShieldCheck size={16} />
                        {nativeProductReady ? "Google Play ile Satın Al" : "Google Play Kullanılamıyor"}
                      </>
                    ) : (
                      <>
                        <CreditCard size={16} />
                        Satın Al
                      </>
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {checkoutNotice && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] p-4 text-xs font-bold text-[var(--ts-text-secondary)]">
          <ShieldCheck size={17} className="mt-0.5 shrink-0" />
          {checkoutNotice}
        </div>
      )}

      {checkoutError && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 text-xs font-bold text-[var(--ts-text-secondary)]">
          <XCircle size={17} className="mt-0.5 shrink-0" />
          {checkoutError}
        </div>
      )}

      <section className="mt-5 rounded-[24px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <ShieldCheck size={19} className="mt-0.5 shrink-0 text-[var(--ts-brand)]" />
          <div>
            <h3 className="text-sm font-black text-[var(--ts-text)]">
              Kredi sistemi nasıl çalışır?
            </h3>
            <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
              Satın aldığın krediler testlerde, denemelerde ve kredi gerektiren içeriklerde
              kullanılır. Kullanım sonrası güncel bakiyeni bu sayfadan takip edebilirsin.
            </p>
          </div>
        </div>
      </section>

      {commercePlatform === "web" && selectedWebPackage && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !checkoutPackageId) {
              setSelectedWebPackageId(null);
              setCheckoutError(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="web-payment-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 shadow-2xl sm:rounded-[28px] sm:p-5"
          >
            <div className="mb-4 flex items-start justify-between gap-4 px-1">
              <div>
                <p className="text-[11px] font-black uppercase tracking-[0.16em] text-[var(--ts-brand)]">
                  Güvenli Web Ödemesi
                </p>
                <h2 id="web-payment-title" className="mt-1 text-xl font-black text-[var(--ts-text)]">
                  {selectedWebPackage.name}
                </h2>
                <p className="mt-1 text-xs text-[var(--ts-text-secondary)]">
                  Fatura ve ödeme bilgilerini tamamladıktan sonra Iyzico ödeme sayfasına yönlendirilirsin.
                </p>
              </div>
              <button
                type="button"
                aria-label="Ödeme penceresini kapat"
                disabled={Boolean(checkoutPackageId)}
                onClick={() => {
                  setSelectedWebPackageId(null);
                  setCheckoutError(null);
                }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)] transition hover:border-[var(--ts-brand)] disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <IyzicoBuyerForm
              value={webBuyer}
              onChange={setWebBuyer}
              disabled={Boolean(checkoutPackageId)}
            />

            {checkoutError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-3 text-xs font-bold text-[var(--ts-text-secondary)]">
                <XCircle size={16} className="mt-0.5 shrink-0" />
                {checkoutError}
              </div>
            )}

            <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={Boolean(checkoutPackageId)}
                onClick={() => {
                  setSelectedWebPackageId(null);
                  setCheckoutError(null);
                }}
                className="min-h-11 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-5 text-sm font-bold text-[var(--ts-text)] transition hover:border-[var(--ts-brand)] disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={Boolean(checkoutPackageId)}
                onClick={() => void handleCheckout(selectedWebPackage.id, true)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Ödemeye Devam Et
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}