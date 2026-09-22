"use client";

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
  Loader2,
  ShieldCheck,
  Sparkles,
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
  const { user, profile: authProfile, loading: authLoading } = useAuth();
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
  const [nativeAndroid, setNativeAndroid] = useState(false);
  const [webBuyer, setWebBuyer] = useState<IyzicoBuyerInput>(EMPTY_IYZICO_BUYER_INPUT);
  const [selectedWebPackageId, setSelectedWebPackageId] = useState<string | null>(null);

  const credits = Math.max(0, Number(authProfile?.credits ?? 0));
  const selectedWebPackage = useMemo(
    () => packages.find((pkg) => pkg.id === selectedWebPackageId) ?? null,
    [packages, selectedWebPackageId]
  );

  useEffect(() => {
    setNativeAndroid(isAndroidNativeApp());
  }, []);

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
        text: "Ödemen başarıyla tamamlandı. Kredi bakiyen sunucu kaydına göre güncellenir.",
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
    if (!user || checkoutPackageId) return;

    setCheckoutError(null);
    setCheckoutNotice(null);

    if (!nativeAndroid && !buyerConfirmed) {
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
          window.location.reload();
          return;
        }

        setCheckoutNotice(
          "Google Play satın alma akışı tamamlandı. Kredi yalnız doğrulanmış sunucu webhook'u işlendiğinde bakiyene eklenir; webhook gecikirse ekranı daha sonra yenileyebilirsin."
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
        headers: { "Content-Type": "application/json" },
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
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-2 text-[#123E82] dark:text-[#8EB4FF]">
          <Loader2 className="animate-spin" size={20} />
          <span className="text-sm font-bold">Kredi bilgileri yükleniyor...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Kredi marketini kullanmak için giriş yapmalısın.
        </p>
        <Link
          href="/sign-in"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1657C8] px-5 text-sm font-bold text-[#0F1117] shadow-sm transition hover:bg-[#1048AA] active:scale-[0.98]"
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
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-[#1657C8]/60 hover:text-[#123E82] dark:border-white/10 dark:bg-[#10141d] dark:text-slate-400"
        >
          <ArrowLeft size={18} />
        </Link>

        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[#123E82] dark:text-[#8EB4FF]">
            Hesabım
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-950 dark:text-white">
            Kredi
          </h1>
        </div>
      </div>

      {paymentStatus && (
        <div
          role="status"
          className={`mb-4 flex items-start gap-3 rounded-2xl border p-4 ${
            paymentStatus.type === "success"
              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400"
          }`}
        >
          {paymentStatus.type === "success" ? (
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
          ) : (
            <XCircle size={19} className="mt-0.5 shrink-0" />
          )}
          <span className="text-xs font-bold leading-5">{paymentStatus.text}</span>
        </div>
      )}

      <section className="relative overflow-hidden rounded-[28px] border border-slate-800 bg-[#0F1117] p-5 text-white shadow-[0_24px_64px_-34px_rgba(15,17,23,0.72)] sm:p-7 dark:border-white/[0.08]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#1657C8]/14 blur-3xl"
        />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#1657C8]/25 bg-[#1657C8]/10 text-[#E4CD99] px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em]">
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
            <p className="mt-3 max-w-xl text-xs font-semibold leading-5 text-slate-300">
              Kredi gerektiren test ve denemeler için kullanılır. Harcama ve ekleme
              işlemlerinin nihai kaydı sunucu tarafından belirlenir.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-xs font-black text-slate-200 backdrop-blur-sm">
            <ShieldCheck size={17} />
            Sunucu kayıtlı bakiye
          </div>
        </div>
      </section>

      <section
        className={`mt-4 rounded-[24px] border p-4 sm:p-5 ${
          hasActivePremium
            ? "border-[#1657C8]/30 bg-[#1657C8]/[0.07]"
            : "border-slate-200 bg-white dark:border-white/10 dark:bg-[#10141d]"
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1657C8]/12 text-[#123E82] dark:bg-[#1657C8]/14 dark:text-[#8EB4FF]">
              <Crown size={19} />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-950 dark:text-white">
                {hasActivePremium
                  ? "Premium kredi avantajın aktif"
                  : "Premium ile kredi avantajlarını incele"}
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {hasActivePremium && premiumBonusPercentage > 0
                  ? `Aktif planın kredi paketlerinde %${premiumBonusPercentage} bonus sağlıyor.`
                  : "Premium, kredi ekonomisini kaldırmadan planına tanımlı bonuslar sağlayabilir."}
              </p>
            </div>
          </div>

          <Link
            href="/panel/premium"
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border border-[#1657C8]/30 bg-[#1657C8]/10 px-3 text-xs font-black text-[#8d713b] transition hover:bg-[#1048AA]/15 dark:text-[#8EB4FF]"
          >
            Premium
            <ArrowRight size={14} />
          </Link>
        </div>
      </section>

      <section className="mt-7">
        <div className="mb-4">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
            Satın Alma
          </p>
          <h2 className="mt-1 text-lg font-black text-slate-950 dark:text-white">
            Kredi Paketleri
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
            Paket ve kredi miktarı sunucu kataloğundan gelir; Android fiyatı Google Play'den yüklenir.
          </p>
        </div>

        {nativeAndroid && (
          <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-100/70 p-4 text-xs font-bold leading-5 text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
            {nativeCatalogLoading
              ? "Google Play kredi ürünleri yükleniyor..."
              : nativeCatalogReady
                ? "Android kredi satın alımları Google Play üzerinden yapılır. Mağaza sonucu tek başına kredi vermez; bakiye yalnız doğrulanmış RevenueCat webhook'u ve sunucu ledger'ı ile güncellenir."
                : "Google Play kredi ürünleri henüz gerçek product ID eşlemesiyle yapılandırılmadı. Web/Iyzico akışı native uygulamada kullanılmaz."}
          </div>
        )}

        {isLoadingPackages ? (
          <div className="flex min-h-44 items-center justify-center gap-2 rounded-[24px] border border-slate-200 bg-white text-[#123E82] dark:border-white/10 dark:bg-[#10141d] dark:text-[#8EB4FF]">
            <Loader2 size={20} className="animate-spin" />
            <span className="text-sm font-bold">Paketler yükleniyor...</span>
          </div>
        ) : packageError ? (
          <div className="rounded-[24px] border border-rose-500/20 bg-rose-500/10 p-5 text-sm font-bold text-rose-700 dark:text-rose-400">
            {packageError}
          </div>
        ) : packages.length === 0 ? (
          <div className="rounded-[24px] border border-slate-200 bg-white p-8 text-center dark:border-white/10 dark:bg-[#10141d]">
            <Coins size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
            <p className="mt-3 text-sm font-bold text-slate-600 dark:text-slate-300">
              Şu anda satışta kredi paketi bulunmuyor.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {packages.map((pkg) => {
              const price = Number(pkg.price_tl);
              const isPopular = pkg.is_popular === true;
              const isCheckingOut = checkoutPackageId === pkg.id;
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
                  className={`relative flex flex-col rounded-[24px] border bg-white p-5 shadow-sm dark:bg-[#10141d] ${
                    isPopular
                      ? "border-[#1657C8] ring-1 ring-[#1657C8]/25 dark:border-[#1657C8]/55"
                      : "border-slate-200 dark:border-white/10"
                  }`}
                >
                  {isPopular && (
                    <span className="absolute -top-3 left-4 inline-flex items-center gap-1 rounded-full bg-[#1657C8] px-3 py-1 text-[9px] font-black uppercase tracking-wider text-[#0F1117]">
                      <Star size={11} fill="currentColor" />
                      Popüler
                    </span>
                  )}

                  <div className={isPopular ? "pt-2" : ""}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-black text-slate-950 dark:text-white">
                          {pkg.name}
                        </h3>
                        {pkg.badge && (
                          <span className="mt-2 inline-flex rounded-lg bg-slate-100 px-2 py-1 text-[9px] font-bold text-slate-600 dark:bg-white/[0.05] dark:text-slate-300">
                            {pkg.badge}
                          </span>
                        )}
                      </div>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1657C8]/25 bg-[#1657C8]/10 text-[#1657C8] sm:h-10 sm:w-10">
                        <Coins size={19} strokeWidth={1.75} />
                      </div>
                    </div>

                    <div className="mt-5">
                      <div className="flex items-end gap-1.5">
                        <span className="text-3xl font-black text-slate-950 dark:text-white">
                          {totalCredits.toLocaleString("tr-TR")}
                        </span>
                        <span className="mb-1 text-xs font-bold text-slate-400">kredi</span>
                      </div>

                      {premiumBonusCredits > 0 && (
                        <p className="mt-1 text-[10px] font-bold text-[#123E82] dark:text-[#8EB4FF]">
                          {pkg.credits.toLocaleString("tr-TR")} + {premiumBonusCredits.toLocaleString("tr-TR")} Premium bonus
                        </p>
                      )}

                      <p className="mt-3 text-xl font-black text-[#123E82] dark:text-[#8EB4FF]">
                        {nativeAndroid
                          ? nativeProduct?.priceString ||
                            (nativeCatalogLoading ? "Yükleniyor..." : "Google Play")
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
                      Boolean(checkoutPackageId) ||
                      (nativeAndroid && (!nativeProductReady || nativeCatalogLoading))
                    }
                    className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1657C8] px-5 text-sm font-bold text-[#0F1117] shadow-sm transition hover:bg-[#1048AA] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isCheckingOut ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        {nativeAndroid ? "Google Play Açılıyor..." : "Ödeme Açılıyor..."}
                      </>
                    ) : nativeAndroid ? (
                      <>
                        <ShieldCheck size={16} />
                        {nativeProductReady ? "Google Play ile Satın Al" : "Google Play Ürünü Bekleniyor"}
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
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#1657C8]/30 bg-[#1657C8]/[0.08] p-4 text-xs font-bold text-slate-700 dark:border-[#1657C8]/20 dark:bg-[#1657C8]/[0.05] dark:text-slate-300">
          <ShieldCheck size={17} className="mt-0.5 shrink-0" />
          {checkoutNotice}
        </div>
      )}

      {checkoutError && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 text-xs font-bold text-rose-700 dark:text-rose-400">
          <XCircle size={17} className="mt-0.5 shrink-0" />
          {checkoutError}
        </div>
      )}

      <section className="mt-5 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10141d]">
        <div className="flex items-start gap-3">
          <Sparkles size={19} className="mt-0.5 shrink-0 text-[#1657C8]" />
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Kredi sistemi nasıl çalışır?
            </h3>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Kredi gerektiren içerik açma ve harcama işlemlerinde ekrandaki bakiye tek başına
              yetki değildir. Nihai işlem sunucu tarafındaki bakiye ve erişim kurallarına göre
              sonuçlanır.
            </p>
          </div>
        </div>
      </section>

      {!nativeAndroid && selectedWebPackage && (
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
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] border border-slate-200 bg-[#F8FAFC] p-4 shadow-2xl sm:rounded-[28px] sm:p-5 dark:border-white/10 dark:bg-[#0F1117]"
          >
            <div className="mb-4 flex items-start justify-between gap-4 px-1">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[#123E82] dark:text-[#8EB4FF]">
                  Güvenli Web Ödemesi
                </p>
                <h2 id="web-payment-title" className="mt-1 text-xl font-black text-slate-950 dark:text-white">
                  {selectedWebPackage.name}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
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
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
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
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs font-bold text-rose-700 dark:text-rose-400">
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
                className="min-h-11 rounded-xl border border-slate-200 bg-white px-5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={Boolean(checkoutPackageId)}
                onClick={() => void handleCheckout(selectedWebPackage.id, true)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1657C8] px-5 text-sm font-bold text-[#0F1117] shadow-sm transition hover:bg-[#1048AA] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {checkoutPackageId === selectedWebPackage.id ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 size={16} className="animate-spin" /> Ödeme Açılıyor...
                  </span>
                ) : (
                  "Ödemeye Devam Et"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
