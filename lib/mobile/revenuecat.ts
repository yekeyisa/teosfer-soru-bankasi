"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";

type RevenueCatEntitlement = {
  productIdentifier?: string;
  expirationDate?: string | null;
};

type RevenueCatCustomerInfo = {
  entitlements?: {
    active?: Record<string, RevenueCatEntitlement>;
  };
};

export type RevenueCatStoreProduct = {
  identifier: string;
  title?: string;
  description?: string;
  price?: number;
  priceString?: string;
  pricePerMonthString?: string | null;
  pricePerYearString?: string | null;
  productCategory?: string | null;
  productType?: string;
};

export type RevenueCatPackage = {
  identifier: string;
  packageType?: string;
  offeringIdentifier?: string;
  product: RevenueCatStoreProduct;
};

type RevenueCatOffering = {
  identifier: string;
  availablePackages: RevenueCatPackage[];
  monthly?: RevenueCatPackage | null;
  annual?: RevenueCatPackage | null;
};

type RevenueCatOfferings = {
  current?: RevenueCatOffering | null;
  all?: Record<string, RevenueCatOffering>;
};

type RevenueCatPlugin = {
  configure(options: { apiKey: string; appUserID: string }): Promise<void>;
  isConfigured(): Promise<{ isConfigured: boolean }>;
  getAppUserID(): Promise<{ appUserID: string }>;
  logIn(options: { appUserID: string }): Promise<{
    customerInfo: RevenueCatCustomerInfo;
    created: boolean;
  }>;
  getOfferings(): Promise<RevenueCatOfferings>;
  getProducts(options: {
    productIdentifiers: string[];
    type?: "SUBSCRIPTION" | "NON_SUBSCRIPTION";
  }): Promise<{ products: RevenueCatStoreProduct[] }>;
  purchaseStoreProduct(options: { product: RevenueCatStoreProduct }): Promise<{
    productIdentifier: string;
    customerInfo: RevenueCatCustomerInfo;
    transaction?: unknown;
  }>;
  purchasePackage(options: { aPackage: RevenueCatPackage }): Promise<{
    productIdentifier: string;
    customerInfo: RevenueCatCustomerInfo;
    transaction?: unknown;
  }>;
  restorePurchases(): Promise<{ customerInfo: RevenueCatCustomerInfo }>;
  getCustomerInfo(): Promise<{ customerInfo: RevenueCatCustomerInfo }>;
};

// Fast Refresh can re-evaluate this module. Keep the plugin proxy on the
// current JavaScript runtime so re-evaluation does not register it again.
const revenueCatRuntime = globalThis as typeof globalThis & {
  __teosferRevenueCatPlugin?: RevenueCatPlugin;
};

const Purchases =
  revenueCatRuntime.__teosferRevenueCatPlugin ??
  (revenueCatRuntime.__teosferRevenueCatPlugin =
    registerPlugin<RevenueCatPlugin>("Purchases"));

let configuredUserId: string | null = null;
let configurationPromise: Promise<RevenueCatReadyState> | null = null;

export type RevenueCatReadyState = {
  nativeAndroid: boolean;
  nativeIos?: boolean;
  ready: boolean;
  reason:
    | "web"
    | "missing_public_key"
    | "plugin_not_installed"
    | "catalog_unavailable"
    | "ready";
};

export type NativePremiumCatalog = {
  monthly: RevenueCatPackage | null;
  annual: RevenueCatPackage | null;
};

export type NativeCreditProduct = {
  packageId: string;
  productId: string;
  product: RevenueCatStoreProduct;
};

export type NativeCreditCatalog = Record<string, NativeCreditProduct>;

function getNativePublicApiKey() {
  return isIosNativeApp()
    ? process.env.NEXT_PUBLIC_REVENUECAT_IOS_API_KEY?.trim() || ""
    : process.env.NEXT_PUBLIC_REVENUECAT_ANDROID_API_KEY?.trim() || "";
}

function getEntitlementKey() {
  return process.env.NEXT_PUBLIC_REVENUECAT_ENTITLEMENT_KEY?.trim() || "premium";
}

function parseCreditProductMap() {
  const raw =
    (isIosNativeApp()
      ? process.env.NEXT_PUBLIC_REVENUECAT_IOS_CREDIT_PRODUCT_MAP?.trim()
      : process.env.NEXT_PUBLIC_REVENUECAT_CREDIT_PRODUCT_MAP?.trim()) || "";
  const productToPackage = new Map<string, string>();

  for (const entry of raw.split(",").map((value) => value.trim()).filter(Boolean)) {
    const separator = entry.lastIndexOf("=");
    if (separator <= 0 || separator >= entry.length - 1) return null;

    const productId = entry.slice(0, separator).trim();
    const packageId = entry.slice(separator + 1).trim();
    if (!productId || !packageId) return null;

    const previous = productToPackage.get(productId);
    if (previous && previous !== packageId) return null;
    productToPackage.set(productId, packageId);
  }

  return productToPackage.size > 0 ? productToPackage : null;
}

function hasActivePremium(customerInfo: RevenueCatCustomerInfo | null | undefined) {
  const active = customerInfo?.entitlements?.active ?? {};
  return Boolean(active[getEntitlementKey()]);
}

export function isAndroidNativeApp() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

export function isIosNativeApp() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
}

export function getRevenueCatReadyState(): RevenueCatReadyState {
  const nativeAndroid = isAndroidNativeApp();
  const nativeIos = isIosNativeApp();
  if (!nativeAndroid && !nativeIos) {
    return { nativeAndroid, nativeIos, ready: false, reason: "web" };
  }
  if (!getNativePublicApiKey()) {
    return { nativeAndroid, nativeIos, ready: false, reason: "missing_public_key" };
  }
  if (!Capacitor.isPluginAvailable("Purchases")) {
    return { nativeAndroid, nativeIos, ready: false, reason: "plugin_not_installed" };
  }
  return { nativeAndroid, nativeIos, ready: true, reason: "ready" };
}

async function configureForUser(userId: string): Promise<RevenueCatReadyState> {
  const readiness = getRevenueCatReadyState();
  if (!readiness.ready) return readiness;

  const normalizedUserId = userId.trim();
  if (!normalizedUserId) {
    throw new Error("RevenueCat kullanıcı kimliği eksik.");
  }

  if (configuredUserId === normalizedUserId) return readiness;

  const configuration = await Purchases.isConfigured().catch(() => ({
    isConfigured: false,
  }));

  if (!configuration.isConfigured) {
    await Purchases.configure({
      apiKey: getNativePublicApiKey(),
      appUserID: normalizedUserId,
    });
    configuredUserId = normalizedUserId;
    return readiness;
  }

  const current = await Purchases.getAppUserID();
  const currentUserId = current?.appUserID?.trim() || "";

  if (currentUserId === normalizedUserId) {
    configuredUserId = normalizedUserId;
    return readiness;
  }

  await Purchases.logIn({ appUserID: normalizedUserId });
  configuredUserId = normalizedUserId;
  return readiness;
}

export async function ensureRevenueCatUser(userId: string) {
  if (configuredUserId === userId) return getRevenueCatReadyState();

  if (!configurationPromise) {
    configurationPromise = configureForUser(userId).finally(() => {
      configurationPromise = null;
    });
  }

  const state = await configurationPromise;

  if (state.ready && configuredUserId !== userId) {
    return await configureForUser(userId);
  }

  return state;
}

export async function loadNativePremiumCatalog(
  userId: string
): Promise<{ state: RevenueCatReadyState; catalog: NativePremiumCatalog }> {
  const state = await ensureRevenueCatUser(userId);
  if (!state.ready) {
    return { state, catalog: { monthly: null, annual: null } };
  }

  const offerings = await Purchases.getOfferings();
  const offering = offerings.current ?? null;

  return {
    state,
    catalog: {
      monthly: offering?.monthly ?? null,
      annual: offering?.annual ?? null,
    },
  };
}

function packageForDuration(catalog: NativePremiumCatalog, durationMonths: number) {
  return durationMonths >= 12 ? catalog.annual : catalog.monthly;
}

export async function purchaseNativePremium(input: {
  userId: string;
  durationMonths: number;
}) {
  const { state, catalog } = await loadNativePremiumCatalog(input.userId);
  if (!state.ready) {
    throw new Error(
      state.reason === "missing_public_key"
        ? "Google Play Premium anahtarı henüz yapılandırılmadı."
        : "Google Play Premium bileşeni henüz uygulamaya bağlanmadı."
    );
  }

  const selectedPackage = packageForDuration(catalog, input.durationMonths);
  if (!selectedPackage) {
    throw new Error(
      input.durationMonths >= 12
        ? "RevenueCat yıllık Premium paketi bulunamadı."
        : "RevenueCat aylık Premium paketi bulunamadı."
    );
  }

  const result = await Purchases.purchasePackage({ aPackage: selectedPackage });

  return {
    entitlementActiveInCustomerInfo: hasActivePremium(result.customerInfo),
    productIdentifier: result.productIdentifier,
  };
}

export async function restoreNativePremium(userId: string) {
  const state = await ensureRevenueCatUser(userId);
  if (!state.ready) {
    throw new Error(
      state.reason === "missing_public_key"
        ? "Google Play Premium anahtarı henüz yapılandırılmadı."
        : "Google Play Premium bileşeni henüz uygulamaya bağlanmadı."
    );
  }

  const restored = await Purchases.restorePurchases();
  return {
    entitlementActiveInCustomerInfo: hasActivePremium(restored.customerInfo),
  };
}

export async function waitForServerPremium(maxAttempts = 6) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const response = await fetch("/api/premium/sync", { method: "POST" });
    const data = (await response.json().catch(() => null)) as
      | { success?: boolean; isPremium?: boolean }
      | null;

    if (response.ok && data?.success && data.isPremium === true) {
      return true;
    }

    if (attempt < maxAttempts - 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 900));
    }
  }

  return false;
}

export async function getNativePremiumCustomerInfo(userId: string) {
  const state = await ensureRevenueCatUser(userId);
  if (!state.ready) return { state, entitlementActiveInCustomerInfo: false };

  const { customerInfo } = await Purchases.getCustomerInfo();
  return {
    state,
    entitlementActiveInCustomerInfo: hasActivePremium(customerInfo),
  };
}

export async function loadNativeCreditCatalog(
  userId: string,
  packageIds: string[]
): Promise<{ state: RevenueCatReadyState; catalog: NativeCreditCatalog }> {
  const state = await ensureRevenueCatUser(userId);
  if (!state.ready) return { state, catalog: {} };

  const productMap = parseCreditProductMap();
  if (!productMap) {
    return {
      state: { ...state, ready: false, reason: "catalog_unavailable" },
      catalog: {},
    };
  }

  const requestedPackages = new Set(packageIds.map((value) => value.trim()).filter(Boolean));
  const mappedEntries = [...productMap.entries()].filter(([, packageId]) =>
    requestedPackages.has(packageId)
  );

  if (mappedEntries.length === 0) {
    return {
      state: { ...state, ready: false, reason: "catalog_unavailable" },
      catalog: {},
    };
  }

  const { products } = await Purchases.getProducts({
    productIdentifiers: mappedEntries.map(([productId]) => productId),
    type: "NON_SUBSCRIPTION",
  });
  const productsById = new Map(products.map((product) => [product.identifier, product]));
  const catalog: NativeCreditCatalog = {};

  for (const [productId, packageId] of mappedEntries) {
    const product = productsById.get(productId);
    if (!product) continue;
    catalog[packageId] = { packageId, productId, product };
  }

  if (Object.keys(catalog).length === 0) {
    return {
      state: { ...state, ready: false, reason: "catalog_unavailable" },
      catalog: {},
    };
  }

  return { state, catalog };
}

export async function purchaseNativeCreditPackage(input: {
  userId: string;
  packageId: string;
}) {
  const { state, catalog } = await loadNativeCreditCatalog(input.userId, [
    input.packageId,
  ]);

  if (!state.ready) {
    throw new Error(
      state.reason === "missing_public_key"
        ? "Google Play RevenueCat anahtarı henüz yapılandırılmadı."
        : "Google Play kredi ürünü henüz yapılandırılmadı veya mağazadan yüklenemedi."
    );
  }

  const selected = catalog[input.packageId];
  if (!selected) {
    throw new Error("Seçilen kredi paketi Google Play ürününe eşlenmemiş.");
  }

  const result = await Purchases.purchaseStoreProduct({
    product: selected.product,
  });

  // The SDK result only confirms that the store purchase flow completed.
  // Credits are granted exclusively by the verified server webhook + SQL ledger.
  return {
    productIdentifier: result.productIdentifier,
    storePurchaseCompleted: true,
  };
}

