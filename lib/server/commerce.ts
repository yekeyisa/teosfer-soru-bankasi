import "server-only";

import { createClient } from "@supabase/supabase-js";

export type CommerceOrderKind = "credit" | "premium";

type SettlementResult = {
  success?: boolean;
  already_processed?: boolean;
  order_id?: string;
  order_kind?: CommerceOrderKind;
  product_id?: string;
  new_balance?: number | null;
  is_premium?: boolean | null;
};

export function requireServerConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const iyzicoApiKey = process.env.IYZICO_API_KEY?.trim();
  const iyzicoSecretKey = process.env.IYZICO_SECRET_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase sunucu yapılandırması eksik.");
  }

  return {
    supabaseUrl,
    serviceRoleKey,
    iyzicoApiKey,
    iyzicoSecretKey,
  };
}

function requireProductionHttpsUrl(value: string, label: string) {
  let parsed: URL;

  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} geçerli bir URL olmalıdır.`);
  }

  const blockedHostnames = new Set(["localhost", "127.0.0.1", "0.0.0.0"]);
  if (parsed.protocol !== "https:" || blockedHostnames.has(parsed.hostname)) {
    throw new Error(`${label} production için HTTPS uzak adres olmalıdır.`);
  }

  return parsed.toString().replace(/\/$/, "");
}

export function requireIyzicoConfig() {
  const config = requireServerConfig();
  const iyzicoApiKey = config.iyzicoApiKey;
  const iyzicoSecretKey = config.iyzicoSecretKey;

  if (!iyzicoApiKey || !iyzicoSecretKey) {
    throw new Error("İyzico sunucu yapılandırması eksik.");
  }

  const production = process.env.NODE_ENV === "production";
  const rawIyzicoUri =
    process.env.IYZICO_URI?.trim() ||
    (production ? "" : "https://sandbox-api.iyzipay.com");
  const rawAppUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (production ? "" : "http://localhost:3000");

  if (!rawIyzicoUri || !rawAppUrl) {
    throw new Error(
      "Production İyzico endpoint veya uygulama callback URL yapılandırması eksik."
    );
  }

  const iyzicoUri = production
    ? requireProductionHttpsUrl(rawIyzicoUri, "IYZICO_URI")
    : rawIyzicoUri.replace(/\/$/, "");
  const appUrl = production
    ? requireProductionHttpsUrl(rawAppUrl, "NEXT_PUBLIC_APP_URL")
    : rawAppUrl.replace(/\/$/, "");

  if (production && /sandbox/i.test(iyzicoUri)) {
    throw new Error("Production ortamında Iyzico sandbox endpoint kullanılamaz.");
  }

  return {
    supabaseUrl: config.supabaseUrl,
    serviceRoleKey: config.serviceRoleKey,
    iyzicoApiKey,
    iyzicoSecretKey,
    iyzicoUri,
    appUrl,
  };
}


export function requireCommerceClientIp(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = headers.get("x-real-ip")?.trim();
  const cloudflareIp = headers.get("cf-connecting-ip")?.trim();
  const clientIp = forwarded || realIp || cloudflareIp || "";

  if (clientIp && !["127.0.0.1", "::1", "0.0.0.0"].includes(clientIp)) {
    return clientIp;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Production ödeme isteğinde gerçek istemci IP adresi bulunamadı.");
  }

  return clientIp || "127.0.0.1";
}

export function createAdminClient() {
  const { supabaseUrl, serviceRoleKey } = requireServerConfig();

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function createCommerceOrder(input: {
  userId: string;
  orderKind: CommerceOrderKind;
  productId: string;
  amount: number;
}) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("commerce_orders")
    .insert({
      user_id: input.userId,
      order_kind: input.orderKind,
      product_id: input.productId,
      amount: input.amount,
      currency: "TRY",
      provider: "iyzico",
      status: "initiated",
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Ödeme siparişi oluşturulamadı.");
  }

  return { id: String(data.id) };
}

export async function bindCommerceOrderToken(orderId: string, token: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("commerce_orders")
    .update({ provider_token: token })
    .eq("id", orderId)
    .eq("status", "initiated")
    .is("provider_token", null)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    throw new Error(error?.message || "Ödeme tokeni siparişe bağlanamadı.");
  }
}

export async function failCommerceOrder(orderId: string) {
  const admin = createAdminClient();
  await admin
    .from("commerce_orders")
    .update({ status: "failed" })
    .eq("id", orderId)
    .eq("status", "initiated");
}

export async function settleIyzicoCommerceOrder(input: {
  orderId: string;
  token: string;
  paymentId: string;
  paidPrice: number;
  currency: string;
  expectedKind: CommerceOrderKind;
}) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("settle_iyzico_commerce_order", {
    p_order_id: input.orderId,
    p_provider_token: input.token,
    p_payment_id: input.paymentId,
    p_paid_price: input.paidPrice,
    p_currency: input.currency,
    p_expected_kind: input.expectedKind,
  });

  if (error) {
    throw new Error(error.message || "Ödeme settlement işlemi başarısız.");
  }

  const result = (data ?? null) as SettlementResult | null;
  if (!result?.success) {
    throw new Error("Ödeme settlement işlemi başarısız.");
  }

  if (
    result.order_kind !== input.expectedKind ||
    !result.product_id ||
    !result.order_id
  ) {
    throw new Error("Ödeme settlement sonucu doğrulanamadı.");
  }

  return result;
}
