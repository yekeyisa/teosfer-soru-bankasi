import { limitRequestBody, WEBHOOK_BODY_LIMIT_BYTES } from "@/lib/server/request-body-limit";
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { createAdminClient } from "@/lib/server/commerce";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SUPPORTED_EVENT_TYPES = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "CANCELLATION",
  "UNCANCELLATION",
  "EXPIRATION",
  "BILLING_ISSUE",
  "PRODUCT_CHANGE",
  "SUBSCRIPTION_PAUSED",
  "SUBSCRIPTION_EXTENDED",
  "REFUND_REVERSED",
  "REFUND",
  "NON_RENEWING_PURCHASE",
]);

const SIGNATURE_TOLERANCE_SECONDS = 300;

type RevenueCatWebhookBody = {
  event?: {
    id?: string;
    type?: string;
    app_user_id?: string;
    original_app_user_id?: string;
    aliases?: string[] | null;
    product_id?: string;
    new_product_id?: string | null;
    entitlement_ids?: string[] | null;
    original_transaction_id?: string | null;
    transaction_id?: string | null;
    expiration_at_ms?: number | null;
    purchased_at_ms?: number | null;
    event_timestamp_ms?: number | null;
    grace_period_expiration_at_ms?: number | null;
    app_id?: string | null;
    environment?: string | null;
    cancel_reason?: string | null;
  };
};

function toIso(value: number | null | undefined) {
  if (!value || !Number.isFinite(value) || value <= 0) return null;
  return new Date(value).toISOString();
}

function parseSignatureHeader(value: string | null) {
  if (!value) return null;
  const parts = Object.fromEntries(
    value.split(",").map((part) => {
      const [key, rawValue] = part.split("=", 2);
      return [key?.trim(), rawValue?.trim()];
    })
  );

  const timestamp = Number(parts.t);
  const signature = parts.v1 || "";
  if (!Number.isFinite(timestamp) || !/^[0-9a-f]{64}$/i.test(signature)) {
    return null;
  }

  return { timestamp, signature: signature.toLowerCase() };
}

function verifyHmac(rawBody: string, headerValue: string | null, secret: string) {
  const parsed = parseSignatureHeader(headerValue);
  if (!parsed) return false;

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - parsed.timestamp) > SIGNATURE_TOLERANCE_SECONDS) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${parsed.timestamp}.${rawBody}`)
    .digest("hex");

  const expectedBuffer = Buffer.from(expected, "hex");
  const actualBuffer = Buffer.from(parsed.signature, "hex");
  return (
    expectedBuffer.length === actualBuffer.length &&
    timingSafeEqual(expectedBuffer, actualBuffer)
  );
}

function parseAllowedEnvironments(rawValue: string | undefined) {
  const supported = new Set(["PRODUCTION", "SANDBOX"]);

  const values = (rawValue || "PRODUCTION")
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);

  if (values.length === 0) return null;

  const environments = new Set<string>();

  for (const value of values) {
    if (!supported.has(value)) return null;
    environments.add(value);
  }

  return environments;
}

function parseProductPlanMap(rawValue: string | undefined) {
  const map = new Map<string, string>();
  const entries = (rawValue || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  for (const entry of entries) {
    const separator = entry.lastIndexOf("=");
    if (separator <= 0 || separator >= entry.length - 1) {
      return null;
    }

    const productId = entry.slice(0, separator).trim();
    const planId = entry.slice(separator + 1).trim();
    if (!productId || !planId) return null;

    const previous = map.get(productId);
    if (previous && previous !== planId) return null;
    map.set(productId, planId);
  }

  return map.size > 0 ? map : null;
}

export async function POST(req: NextRequest) {
  const webhookAuth = process.env.REVENUECAT_WEBHOOK_AUTH?.trim();
  const hmacSecret = process.env.REVENUECAT_WEBHOOK_HMAC_SECRET?.trim();
  const entitlementKey = process.env.REVENUECAT_ENTITLEMENT_KEY?.trim();
  const allowedAppId = process.env.REVENUECAT_ALLOWED_APP_ID?.trim();
  const allowedEnvironments = parseAllowedEnvironments(
    process.env.REVENUECAT_ALLOWED_ENVIRONMENTS
  );
  const productPlanMap = parseProductPlanMap(
    process.env.REVENUECAT_PRODUCT_PLAN_MAP
  );
  const creditProductMap = parseProductPlanMap(
    process.env.REVENUECAT_CREDIT_PRODUCT_MAP
  );
  const allowedProducts = new Set(
    (process.env.REVENUECAT_ALLOWED_PRODUCT_IDS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
  );

  if (
    !webhookAuth ||
    !hmacSecret ||
    !entitlementKey ||
    !allowedAppId ||
    !allowedEnvironments ||
    !productPlanMap
  ) {
    return NextResponse.json(
      { success: false, error: "RevenueCat sunucu yapılandırması eksik." },
      { status: 503 }
    );
  }

  const authorization = req.headers.get("authorization") || "";
  if (authorization !== webhookAuth) {
    return NextResponse.json(
      { success: false, error: "Webhook yetkilendirmesi geçersiz." },
      { status: 401 }
    );
  }

  const bounded = await limitRequestBody(req, WEBHOOK_BODY_LIMIT_BYTES);
  if (bounded.response) return bounded.response;
  const rawBody = await bounded.request.text();
  if (
    !verifyHmac(
      rawBody,
      req.headers.get("x-revenuecat-webhook-signature"),
      hmacSecret
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Webhook imzası geçersiz." },
      { status: 401 }
    );
  }

  let body: RevenueCatWebhookBody;
  try {
    body = JSON.parse(rawBody) as RevenueCatWebhookBody;
  } catch {
    return NextResponse.json(
      { success: false, error: "Geçersiz JSON payload." },
      { status: 400 }
    );
  }

  const event = body.event;
  const eventId = String(event?.id || "").trim();
  const appId = String(event?.app_id || "").trim();
  const environment = String(event?.environment || "").trim().toUpperCase();
  const providerEventType = String(event?.type || "").trim().toUpperCase();
  const cancelReason = String(event?.cancel_reason || "").trim().toUpperCase();
  const eventType =
    providerEventType === "CANCELLATION" && cancelReason === "CUSTOMER_SUPPORT"
      ? "REFUND"
      : providerEventType;
  const rawUserIds = [
    event?.app_user_id,
    event?.original_app_user_id,
    ...(Array.isArray(event?.aliases) ? event.aliases : []),
  ]
    .map((value) => String(value || "").trim())
    .filter((value) => UUID_RE.test(value));
  const mappedUserIds = [...new Set(rawUserIds)];
  const userId = mappedUserIds[0] || "";
  const productId = String(
    providerEventType === "PRODUCT_CHANGE"
      ? event?.new_product_id || event?.product_id || ""
      : event?.product_id || ""
  ).trim();
  const originalTransactionId = String(
    event?.original_transaction_id || ""
  ).trim();
  const transactionId = String(event?.transaction_id || "").trim();
  const entitlementIds = Array.isArray(event?.entitlement_ids)
    ? event.entitlement_ids
    : [];

  if (!eventId) {
    return NextResponse.json(
      { success: false, error: "RevenueCat event kimliği eksik." },
      { status: 400 }
    );
  }

  if (appId !== allowedAppId) {
    return NextResponse.json(
      { success: false, error: "RevenueCat app kimliği izinli değil." },
      { status: 401 }
    );
  }

  if (!allowedEnvironments.has(environment)) {
    return NextResponse.json(
      { success: false, error: "RevenueCat event ortamı izinli değil." },
      { status: 409 }
    );
  }

  if (providerEventType === "TEST") {
    return NextResponse.json({ success: true, ignored: true, type: "TEST" });
  }

  if (providerEventType === "TRANSFER") {
    // TEOSFER binds provider transactions to one authenticated Supabase user.
    // RevenueCat must therefore use "Keep with original App User ID" restore
    // behavior. A TRANSFER event means the provider dashboard is misconfigured;
    // never silently accept it because server entitlement ownership would diverge.
    console.error(
      "RevenueCat TRANSFER rejected: configure Keep with original App User ID."
    );
    return NextResponse.json(
      {
        success: false,
        error:
          "RevenueCat transfer davranışı TEOSFER kullanıcı sahipliği politikasıyla uyumsuz.",
      },
      { status: 409 }
    );
  }

  if (!SUPPORTED_EVENT_TYPES.has(providerEventType)) {
    // RevenueCat yeni event tipleri ekleyebilir. Doğrulanmış ancak bu sürümün
    // işlemediği event'lerde retry fırtınası üretmek yerine fail-safe ignore et.
    return NextResponse.json({
      success: true,
      ignored: true,
      type: providerEventType || "UNKNOWN",
    });
  }

  if (mappedUserIds.length !== 1 || !UUID_RE.test(userId)) {
    return NextResponse.json(
      { success: false, error: "RevenueCat kullanıcı eşlemesi geçersiz veya belirsiz." },
      { status: 400 }
    );
  }

  const planId = productPlanMap.get(productId) || "";
  const creditPackageId = creditProductMap?.get(productId) || "";

  if (planId && creditPackageId) {
    return NextResponse.json(
      { success: false, error: "RevenueCat ürün eşlemesi belirsiz." },
      { status: 503 }
    );
  }

  // Optional second allowlist. When configured, every subscription or credit
  // product must also pass this independent server-side allowlist.
  if (allowedProducts.size > 0 && !allowedProducts.has(productId)) {
    return NextResponse.json(
      { success: false, error: "RevenueCat ürün kimliği izinli değil." },
      { status: 400 }
    );
  }

  const isCreditProduct = Boolean(creditPackageId);
  const isCreditLifecycleEvent =
    providerEventType === "NON_RENEWING_PURCHASE" ||
    providerEventType === "CANCELLATION" ||
    providerEventType === "REFUND";

  if (providerEventType === "NON_RENEWING_PURCHASE" && !isCreditProduct) {
    return NextResponse.json(
      { success: false, error: "RevenueCat one-time ürünü kredi paketine eşlenmemiş." },
      { status: 400 }
    );
  }

  if (isCreditProduct && !isCreditLifecycleEvent) {
    return NextResponse.json(
      { success: false, error: "Kredi ürünü için beklenmeyen RevenueCat event tipi." },
      { status: 400 }
    );
  }

  if (!isCreditProduct && !planId) {
    return NextResponse.json(
      { success: false, error: "RevenueCat ürünü Premium planına eşlenmemiş." },
      { status: 400 }
    );
  }

  if (!isCreditProduct && !entitlementIds.includes(entitlementKey)) {
    return NextResponse.json(
      { success: false, error: "Beklenen Premium entitlement bulunamadı." },
      { status: 400 }
    );
  }

  if (!originalTransactionId || !transactionId) {
    return NextResponse.json(
      {
        success: false,
        error: "RevenueCat original/current transaction kimliği eksik.",
      },
      { status: 400 }
    );
  }

  const occurredAt = toIso(event?.event_timestamp_ms);
  const expiresAt = toIso(event?.expiration_at_ms);
  const gracePeriodExpiresAt = toIso(event?.grace_period_expiration_at_ms);
  const effectiveExpiresAt = gracePeriodExpiresAt ?? expiresAt;
  if (!occurredAt) {
    return NextResponse.json(
      { success: false, error: "RevenueCat event zamanı eksik veya geçersiz." },
      { status: 400 }
    );
  }

  if (isCreditProduct) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc(
        "apply_revenuecat_credit_event",
        {
          p_event_id: eventId,
          p_user_id: userId,
          p_event_type: providerEventType,
          p_product_id: productId,
          p_package_id: creditPackageId,
          p_original_transaction_id: originalTransactionId,
          p_transaction_id: transactionId,
          p_occurred_at: occurredAt,
          p_purchased_at: toIso(event?.purchased_at_ms),
        }
      );

      if (error) {
        console.error("RevenueCat kredi webhook RPC hatası:", error);
        return NextResponse.json(
          { success: false, error: "Kredi satın alımı işlenemedi." },
          { status: 400 }
        );
      }

      return NextResponse.json({ success: true, result: data ?? null });
    } catch (error) {
      console.error("RevenueCat kredi webhook sunucu hatası:", error);
      return NextResponse.json(
        { success: false, error: "Kredi webhook'u işlenemedi." },
        { status: 500 }
      );
    }
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc(
      "apply_revenuecat_subscription_event_v3",
      {
        p_event_id: eventId,
        p_user_id: userId,
        p_event_type: eventType,
        p_product_id: productId,
        p_plan_id: planId,
        p_entitlement_key: entitlementKey,
        p_original_transaction_id: originalTransactionId,
        p_transaction_id: transactionId,
        p_expires_at: expiresAt,
        p_grace_period_expires_at: gracePeriodExpiresAt,
        p_effective_expires_at: effectiveExpiresAt,
        p_occurred_at: occurredAt,
        p_purchased_at: toIso(event?.purchased_at_ms),
      }
    );

    if (error) {
      console.error("RevenueCat webhook RPC hatası:", error);
      return NextResponse.json(
        { success: false, error: "Entitlement güncellenemedi." },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, result: data ?? null });
  } catch (error) {
    console.error("RevenueCat webhook sunucu hatası:", error);
    return NextResponse.json(
      { success: false, error: "Webhook işlenemedi." },
      { status: 500 }
    );
  }
}
