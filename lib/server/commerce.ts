import "server-only";

import { createClient } from "@supabase/supabase-js";

export type CommerceOrderKind =
  | "credit"
  | "premium";

type SettlementResult = {
  success?: boolean;
  already_processed?: boolean;
  order_id?: string;
  order_kind?: CommerceOrderKind;
  product_id?: string;
  new_balance?: number | null;
  is_premium?: boolean | null;
};

export type CreatedCreditCommerceOrder = {
  id: string;
  orderKind: "credit";
  productId: string;
  productName: string;
  amount: number;
  baseCredits: number;
  purchaseBonusPercentage: number;
  purchaseBonusCredits: number;
  totalCredits: number;
};

export type CreatedPremiumCommerceOrder = {
  id: string;
  orderKind: "premium";
  productId: string;
  productName: string;
  amount: number;
  durationMonths: number;
  monthlyBonusCredits: number;
  creditBonusPercentage: number;
};

export type CreatedCommerceOrder =
  | CreatedCreditCommerceOrder
  | CreatedPremiumCommerceOrder;

export class CommerceHttpError extends Error {
  readonly statusCode: number;

  constructor(
    message: string,
    statusCode: number
  ) {
    super(message);
    this.name =
      "CommerceHttpError";
    this.statusCode =
      statusCode;
  }
}

export function requireServerConfig() {
  const supabaseUrl =
    process.env
      .NEXT_PUBLIC_SUPABASE_URL
      ?.trim();

  const serviceRoleKey =
    process.env
      .SUPABASE_SERVICE_ROLE_KEY
      ?.trim();

  const iyzicoApiKey =
    process.env
      .IYZICO_API_KEY
      ?.trim();

  const iyzicoSecretKey =
    process.env
      .IYZICO_SECRET_KEY
      ?.trim();

  if (
    !supabaseUrl ||
    !serviceRoleKey
  ) {
    throw new Error(
      "Supabase sunucu yapılandırması eksik."
    );
  }

  return {
    supabaseUrl,
    serviceRoleKey,
    iyzicoApiKey,
    iyzicoSecretKey,
  };
}

function requireProductionHttpsUrl(
  value: string,
  label: string
) {
  let parsed: URL;

  try {
    parsed =
      new URL(value);
  } catch {
    throw new Error(
      `${label} geçerli bir URL olmalıdır.`
    );
  }

  const blockedHostnames =
    new Set([
      "localhost",
      "127.0.0.1",
      "0.0.0.0",
    ]);

  if (
    parsed.protocol !== "https:" ||
    blockedHostnames.has(
      parsed.hostname
    )
  ) {
    throw new Error(
      `${label} production için HTTPS uzak adres olmalıdır.`
    );
  }

  return parsed
    .toString()
    .replace(
      /\/$/,
      ""
    );
}

export function requireIyzicoConfig() {
  const config =
    requireServerConfig();

  const iyzicoApiKey =
    config.iyzicoApiKey;

  const iyzicoSecretKey =
    config.iyzicoSecretKey;

  if (
    !iyzicoApiKey ||
    !iyzicoSecretKey
  ) {
    throw new Error(
      "İyzico sunucu yapılandırması eksik."
    );
  }

  const production =
    process.env.NODE_ENV ===
    "production";

  const rawIyzicoUri =
    process.env
      .IYZICO_URI
      ?.trim() ||
    (
      production
        ? ""
        : "https://sandbox-api.iyzipay.com"
    );

  const rawAppUrl =
    process.env
      .NEXT_PUBLIC_APP_URL
      ?.trim() ||
    (
      production
        ? ""
        : "http://localhost:3000"
    );

  if (
    !rawIyzicoUri ||
    !rawAppUrl
  ) {
    throw new Error(
      "Production İyzico endpoint veya uygulama callback URL yapılandırması eksik."
    );
  }

  const iyzicoUri =
    production
      ? requireProductionHttpsUrl(
          rawIyzicoUri,
          "IYZICO_URI"
        )
      : rawIyzicoUri.replace(
          /\/$/,
          ""
        );

  const appUrl =
    production
      ? requireProductionHttpsUrl(
          rawAppUrl,
          "NEXT_PUBLIC_APP_URL"
        )
      : rawAppUrl.replace(
          /\/$/,
          ""
        );

  if (
    production &&
    /sandbox/i.test(
      iyzicoUri
    )
  ) {
    throw new Error(
      "Production ortamında Iyzico sandbox endpoint kullanılamaz."
    );
  }

  return {
    supabaseUrl:
      config.supabaseUrl,

    serviceRoleKey:
      config.serviceRoleKey,

    iyzicoApiKey,
    iyzicoSecretKey,
    iyzicoUri,
    appUrl,
  };
}

/**
 * Google Play / Iyzico separation.
 *
 * Iyzico yalnız explicit web client marker taşıyan isteklerde kullanılabilir.
 *
 * Fail-closed:
 * - marker yoksa RED
 * - android-native veya ios-native ise RED
 * - Capacitor package X-Requested-With ise RED
 * - Android WebView UA ise RED
 *
 * Bu header/UA kontrolleri Play Integrity yerine geçmez; mevcut TEOSFER
 * platform ayrımının server-side fail-closed bariyeridir.
 */
export function assertIyzicoWebCheckoutRequest(
  headers: Headers
) {
  const clientPlatform =
    String(
      headers.get(
        "x-teosfer-client-platform"
      ) ?? ""
    )
      .trim()
      .toLowerCase();

  const requestedWith =
    String(
      headers.get(
        "x-requested-with"
      ) ?? ""
    )
      .trim()
      .toLowerCase();

  const userAgent =
    String(
      headers.get(
        "user-agent"
      ) ?? ""
    ).trim();

  const isTeosferAndroidApp =
    requestedWith ===
    "com.teosfer.app";

  const isAndroidWebView =
    /android/i.test(
      userAgent
    ) &&
    /\bwv\b/i.test(
      userAgent
    );

  if (
    clientPlatform ===
      "android-native" ||
    clientPlatform === "ios-native" ||
    isTeosferAndroidApp ||
    isAndroidWebView
  ) {
    throw new CommerceHttpError(
      "Mobil uygulamada dijital satın alımlar ilgili uygulama mağazası üzerinden yapılmalıdır.",
      403
    );
  }

  if (
    clientPlatform !==
    "web"
  ) {
    throw new CommerceHttpError(
      "İyzico ödeme isteği için web istemci platformu doğrulanamadı.",
      403
    );
  }
}

export function requireCommerceClientIp(
  headers: Headers
) {
  const forwarded =
    headers
      .get(
        "x-forwarded-for"
      )
      ?.split(",")[0]
      ?.trim();

  const realIp =
    headers
      .get(
        "x-real-ip"
      )
      ?.trim();

  const cloudflareIp =
    headers
      .get(
        "cf-connecting-ip"
      )
      ?.trim();

  const clientIp =
    forwarded ||
    realIp ||
    cloudflareIp ||
    "";

  if (
    clientIp &&
    ![
      "127.0.0.1",
      "::1",
      "0.0.0.0",
    ].includes(
      clientIp
    )
  ) {
    return clientIp;
  }

  if (
    process.env.NODE_ENV ===
    "production"
  ) {
    throw new Error(
      "Production ödeme isteğinde gerçek istemci IP adresi bulunamadı."
    );
  }

  return (
    clientIp ||
    "127.0.0.1"
  );
}

export function createAdminClient() {
  const {
    supabaseUrl,
    serviceRoleKey,
  } =
    requireServerConfig();

  return createClient(
    supabaseUrl,
    serviceRoleKey,
    {
      auth: {
        autoRefreshToken:
          false,

        persistSession:
          false,
      },
    }
  );
}

function normalizePositiveMoney(
  value: unknown,
  label: string
) {
  const numeric =
    Number(value);

  if (
    !Number.isFinite(
      numeric
    ) ||
    numeric <= 0
  ) {
    throw new Error(
      `${label} geçersiz.`
    );
  }

  const rounded =
    Math.round(
      numeric * 100
    ) / 100;

  if (
    Math.abs(
      numeric - rounded
    ) > 0.000001
  ) {
    throw new Error(
      `${label} iki ondalık basamaktan fazla olamaz.`
    );
  }

  return rounded;
}

function normalizePositiveInteger(
  value: unknown,
  label: string
) {
  const numeric =
    Number(value);

  if (
    !Number.isInteger(
      numeric
    ) ||
    numeric <= 0
  ) {
    throw new Error(
      `${label} geçersiz.`
    );
  }

  return numeric;
}

function normalizeNonNegativeInteger(
  value: unknown,
  label: string
) {
  const numeric =
    Number(value);

  if (
    !Number.isInteger(
      numeric
    ) ||
    numeric < 0
  ) {
    throw new Error(
      `${label} geçersiz.`
    );
  }

  return numeric;
}

function normalizePercentage(
  value: unknown,
  label: string
) {
  const numeric =
    Number(value);

  if (
    !Number.isInteger(
      numeric
    ) ||
    numeric < 0 ||
    numeric > 100
  ) {
    throw new Error(
      `${label} 0-100 arasında tam sayı olmalıdır.`
    );
  }

  return numeric;
}

function normalizeProductName(
  value: unknown,
  label: string
) {
  const normalized =
    String(
      value ?? ""
    ).trim();

  if (
    !normalized
  ) {
    throw new Error(
      `${label} geçersiz.`
    );
  }

  return normalized;
}

/**
 * Sipariş oluşturma otoritesi.
 *
 * Önemli:
 * Route tarafından amount / credits / duration / bonus kabul edilmez.
 * Bütün ticari haklar service-role ile DB kataloğundan okunur ve order
 * snapshotına yazılır.
 *
 * Dönen değerler aynı snapshot'tan geldiği için Iyzico request ile DB
 * sözleşmesi arasında ikinci bir katalog okuması / TOCTOU farkı oluşmaz.
 */
export async function createCommerceOrder(
  input: {
    userId: string;
    orderKind: CommerceOrderKind;
    productId: string;
  }
): Promise<CreatedCommerceOrder> {
  const userId =
    String(
      input.userId ?? ""
    ).trim();

  const productId =
    String(
      input.productId ?? ""
    ).trim();

  if (
    !userId ||
    !productId
  ) {
    throw new CommerceHttpError(
      "Geçersiz ödeme siparişi.",
      400
    );
  }

  const admin =
    createAdminClient();

  if (
    input.orderKind ===
    "credit"
  ) {
    const {
      data: selectedPackage,
      error: packageError,
    } =
      await admin
        .from(
          "credit_packages"
        )
        .select(
          "id, name, credits, price_tl"
        )
        .eq(
          "id",
          productId
        )
        .maybeSingle();

    if (
      packageError
    ) {
      throw new Error(
        packageError.message ||
          "Kredi paketi okunamadı."
      );
    }

    if (
      !selectedPackage
    ) {
      throw new CommerceHttpError(
        "Kredi paketi bulunamadı.",
        404
      );
    }

    const packageName =
      normalizeProductName(
        selectedPackage.name,
        "Paket adı"
      );

    const packagePrice =
      normalizePositiveMoney(
        selectedPackage.price_tl,
        "Paket fiyatı"
      );

    const baseCredits =
      normalizePositiveInteger(
        selectedPackage.credits,
        "Paket kredi miktarı"
      );

    const {
      data: bonusData,
      error: bonusError,
    } =
      await admin.rpc(
        "active_premium_credit_bonus_percentage",
        {
          p_user_id:
            userId,
        }
      );

    if (
      bonusError
    ) {
      throw new Error(
        bonusError.message ||
          "Premium kredi bonusu hesaplanamadı."
      );
    }

    const purchaseBonusPercentage =
      normalizePercentage(
        bonusData ?? 0,
        "Premium kredi bonus oranı"
      );

    const purchaseBonusCredits =
      Math.floor(
        (
          baseCredits *
          purchaseBonusPercentage
        ) / 100
      );

    const totalCredits =
      baseCredits +
      purchaseBonusCredits;

    const {
      data,
      error,
    } =
      await admin
        .from(
          "commerce_orders"
        )
        .insert({
          user_id:
            userId,

          order_kind:
            "credit",

          product_id:
            String(
              selectedPackage.id
            ),

          amount:
            packagePrice,

          currency:
            "TRY",

          provider:
            "iyzico",

          status:
            "initiated",

          snapshot_version:
            1,

          snapshot_product_name:
            packageName,

          snapshot_base_credits:
            baseCredits,

          snapshot_purchase_bonus_percentage:
            purchaseBonusPercentage,

          snapshot_purchase_bonus_credits:
            purchaseBonusCredits,

          snapshot_total_credits:
            totalCredits,

          snapshot_duration_months:
            null,

          snapshot_monthly_bonus_credits:
            null,

          snapshot_plan_credit_bonus_percentage:
            null,
        })
        .select(
          "id"
        )
        .single();

    if (
      error ||
      !data
    ) {
      throw new Error(
        error?.message ||
          "Ödeme siparişi oluşturulamadı."
      );
    }

    return {
      id:
        String(
          data.id
        ),

      orderKind:
        "credit",

      productId:
        String(
          selectedPackage.id
        ),

      productName:
        packageName,

      amount:
        packagePrice,

      baseCredits,

      purchaseBonusPercentage,

      purchaseBonusCredits,

      totalCredits,
    };
  }

  const {
    data: selectedPlan,
    error: planError,
  } =
    await admin
      .from(
        "premium_plans"
      )
      .select(
        `
          id,
          name,
          price_tl,
          monthly_bonus_credits,
          credit_bonus_percentage,
          duration_months,
          is_active
        `
      )
      .eq(
        "id",
        productId
      )
      .eq(
        "is_active",
        true
      )
      .maybeSingle();

  if (
    planError
  ) {
    throw new Error(
      planError.message ||
        "Premium plan okunamadı."
    );
  }

  if (
    !selectedPlan
  ) {
    throw new CommerceHttpError(
      "Aktif Premium plan bulunamadı.",
      404
    );
  }

  const planName =
    normalizeProductName(
      selectedPlan.name,
      "Premium plan adı"
    );

  const planPrice =
    normalizePositiveMoney(
      selectedPlan.price_tl,
      "Premium plan fiyatı"
    );

  const durationMonths =
    normalizePositiveInteger(
      selectedPlan.duration_months,
      "Premium plan süresi"
    );

  if (
    durationMonths > 120
  ) {
    throw new Error(
      "Premium plan süresi desteklenen üst sınırı aşıyor."
    );
  }

  const monthlyBonusCredits =
    normalizeNonNegativeInteger(
      selectedPlan.monthly_bonus_credits,
      "Premium aylık bonus kredisi"
    );

  const creditBonusPercentage =
    normalizePercentage(
      selectedPlan.credit_bonus_percentage,
      "Premium kredi bonus oranı"
    );

  const {
    data,
    error,
  } =
    await admin
      .from(
        "commerce_orders"
      )
      .insert({
        user_id:
          userId,

        order_kind:
          "premium",

        product_id:
          String(
            selectedPlan.id
          ),

        amount:
          planPrice,

        currency:
          "TRY",

        provider:
          "iyzico",

        status:
          "initiated",

        snapshot_version:
          1,

        snapshot_product_name:
          planName,

        snapshot_base_credits:
          null,

        snapshot_purchase_bonus_percentage:
          null,

        snapshot_purchase_bonus_credits:
          null,

        snapshot_total_credits:
          null,

        snapshot_duration_months:
          durationMonths,

        snapshot_monthly_bonus_credits:
          monthlyBonusCredits,

        snapshot_plan_credit_bonus_percentage:
          creditBonusPercentage,
      })
      .select(
        "id"
      )
      .single();

  if (
    error ||
    !data
  ) {
    throw new Error(
      error?.message ||
        "Premium ödeme siparişi oluşturulamadı."
    );
  }

  return {
    id:
      String(
        data.id
      ),

    orderKind:
      "premium",

    productId:
      String(
        selectedPlan.id
      ),

    productName:
      planName,

    amount:
      planPrice,

    durationMonths,

    monthlyBonusCredits,

    creditBonusPercentage,
  };
}

export async function bindCommerceOrderToken(
  orderId: string,
  token: string
) {
  const admin =
    createAdminClient();

  const {
    data,
    error,
  } =
    await admin
      .from(
        "commerce_orders"
      )
      .update({
        provider_token:
          token,
      })
      .eq(
        "id",
        orderId
      )
      .eq(
        "status",
        "initiated"
      )
      .is(
        "provider_token",
        null
      )
      .select(
        "id"
      )
      .maybeSingle();

  if (
    error ||
    !data
  ) {
    throw new Error(
      error?.message ||
        "Ödeme tokeni siparişe bağlanamadı."
    );
  }
}

export async function failCommerceOrder(
  orderId: string
) {
  const admin =
    createAdminClient();

  await admin
    .from(
      "commerce_orders"
    )
    .update({
      status:
        "failed",
    })
    .eq(
      "id",
      orderId
    )
    .eq(
      "status",
      "initiated"
    );
}

export async function settleIyzicoCommerceOrder(
  input: {
    orderId: string;
    token: string;
    paymentId: string;
    paidPrice: number;
    currency: string;
    expectedKind: CommerceOrderKind;
  }
) {
  const admin =
    createAdminClient();

  const {
    data,
    error,
  } =
    await admin.rpc(
      "settle_iyzico_commerce_order",
      {
        p_order_id:
          input.orderId,

        p_provider_token:
          input.token,

        p_payment_id:
          input.paymentId,

        p_paid_price:
          input.paidPrice,

        p_currency:
          input.currency,

        p_expected_kind:
          input.expectedKind,
      }
    );

  if (
    error
  ) {
    throw new Error(
      error.message ||
        "Ödeme settlement işlemi başarısız."
    );
  }

  const result =
    (
      data ??
      null
    ) as
      | SettlementResult
      | null;

  if (
    !result?.success
  ) {
    throw new Error(
      "Ödeme settlement işlemi başarısız."
    );
  }

  if (
    result.order_kind !==
      input.expectedKind ||
    !result.product_id ||
    !result.order_id
  ) {
    throw new Error(
      "Ödeme settlement sonucu doğrulanamadı."
    );
  }

  return result;
}
