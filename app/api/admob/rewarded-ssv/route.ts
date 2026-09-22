import { createVerify } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { createAdminClient } from "@/lib/server/commerce";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ADMOB_KEYS_URL = "https://www.gstatic.com/admob/reward/verifier-keys.json";
const KEY_CACHE_MS = 6 * 60 * 60 * 1000;
const ADMOB_CONSOLE_VERIFY_USER_ID = "teosfer_admob_ssv_verify";
const ADMOB_CONSOLE_VERIFY_CUSTOM_DATA = "teosfer_no_reward";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface AdMobPublicKey {
  keyId?: number;
  pem?: string;
}

interface AdMobPublicKeyResponse {
  keys?: AdMobPublicKey[];
}

let cachedKeys:
  | {
      expiresAt: number;
      values: Map<number, string>;
    }
  | null = null;

function base64UrlToBuffer(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Buffer.from(padded, "base64");
}

async function getAdMobVerificationKey(keyId: number) {
  const now = Date.now();
  if (cachedKeys && cachedKeys.expiresAt > now) {
    const cached = cachedKeys.values.get(keyId);
    if (cached) return cached;
  }

  const response = await fetch(ADMOB_KEYS_URL, {
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`AdMob key server returned ${response.status}.`);
  }

  const body = (await response.json()) as AdMobPublicKeyResponse;
  const values = new Map<number, string>();

  for (const item of body.keys || []) {
    const id = Number(item.keyId);
    const pem = typeof item.pem === "string" ? item.pem.trim() : "";
    if (Number.isSafeInteger(id) && id >= 0 && pem.includes("BEGIN PUBLIC KEY")) {
      values.set(id, pem);
    }
  }

  if (values.size === 0) {
    throw new Error("AdMob verification key list is empty.");
  }

  cachedKeys = {
    expiresAt: now + KEY_CACHE_MS,
    values,
  };

  const key = values.get(keyId);
  if (!key) {
    throw new Error("AdMob verification key_id is unknown.");
  }

  return key;
}

function extractSignedCallback(request: NextRequest) {
  const rawUrl = request.url;
  const queryStart = rawUrl.indexOf("?");
  if (queryStart < 0 || queryStart === rawUrl.length - 1) return null;

  const rawQuery = rawUrl.slice(queryStart + 1);
  const signatureMarker = "&signature=";
  const keyMarker = "&key_id=";
  const signatureIndex = rawQuery.lastIndexOf(signatureMarker);
  const keyIndex = rawQuery.lastIndexOf(keyMarker);

  if (
    signatureIndex <= 0 ||
    keyIndex <= signatureIndex + signatureMarker.length ||
    keyIndex + keyMarker.length >= rawQuery.length
  ) {
    return null;
  }

  // Google documents signature and key_id as the final two query parameters.
  if (rawQuery.indexOf("&", keyIndex + keyMarker.length) !== -1) return null;

  const signedContent = rawQuery.slice(0, signatureIndex);
  const rawSignature = rawQuery.slice(
    signatureIndex + signatureMarker.length,
    keyIndex
  );
  const rawKeyId = rawQuery.slice(keyIndex + keyMarker.length);

  const keyId = Number(rawKeyId);
  if (!rawSignature || !Number.isSafeInteger(keyId) || keyId < 0) return null;

  return {
    signedContent,
    rawSignature,
    keyId,
    params: new URLSearchParams(rawQuery),
  };
}

async function verifyAdMobSignature(input: {
  signedContent: string;
  rawSignature: string;
  keyId: number;
}) {
  const publicKey = await getAdMobVerificationKey(input.keyId);
  const verifier = createVerify("SHA256");
  verifier.update(Buffer.from(input.signedContent, "utf8"));
  verifier.end();

  return verifier.verify(publicKey, base64UrlToBuffer(input.rawSignature));
}

function getExpectedAdUnits() {
  const configured = (
    process.env.ADMOB_ANDROID_REWARDED_AD_ID?.trim() ||
    process.env.NEXT_PUBLIC_ADMOB_ANDROID_REWARDED_AD_ID?.trim() ||
    ""
  );

  if (!configured) return new Set<string>();

  const values = new Set<string>([configured]);
  const slotId = configured.includes("/")
    ? configured.split("/").pop()?.trim() || ""
    : "";
  if (slotId) values.add(slotId);

  return values;
}

export async function GET(request: NextRequest) {
  try {
    const callback = extractSignedCallback(request);
    if (!callback) {
      return NextResponse.json(
        { success: false, error: "Geçersiz AdMob SSV callback biçimi." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!(await verifyAdMobSignature(callback))) {
      return NextResponse.json(
        { success: false, error: "AdMob SSV imzası geçersiz." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const userId = callback.params.get("user_id")?.trim() || "";
    const ssvToken = callback.params.get("custom_data")?.trim() || "";
    const transactionId = callback.params.get("transaction_id")?.trim() || "";
    const adUnit = callback.params.get("ad_unit")?.trim() || "";
    const rewardItem = callback.params.get("reward_item")?.trim() || "";
    const rewardAmountRaw = callback.params.get("reward_amount")?.trim() || "";
    const timestampRaw = callback.params.get("timestamp")?.trim() || "";

    // AdMob Console's Verify URL tool sends a Google-signed synthetic callback.
    // Its ad_unit / reward fields are test payload values and are not guaranteed
    // to match the production rewarded-ad unit. Accept ONLY the exact test
    // sentinel pair after cryptographic verification, then exit before any DB
    // client is created. This path can never grant lives.
    const isConsoleVerification =
      userId === ADMOB_CONSOLE_VERIFY_USER_ID &&
      ssvToken === ADMOB_CONSOLE_VERIFY_CUSTOM_DATA;

    if (isConsoleVerification) {
      return NextResponse.json(
        { success: true, verification_only: true },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const expectedAdUnits = getExpectedAdUnits();
    const rewardAmount = Number(rewardAmountRaw);
    const callbackTimestamp = Number(timestampRaw);

    if (expectedAdUnits.size === 0) {
      return NextResponse.json(
        { success: false, error: "AdMob rewarded ad sunucu yapılandırması eksik." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (
      !transactionId ||
      transactionId.length > 256 ||
      !expectedAdUnits.has(adUnit) ||
      !Number.isSafeInteger(rewardAmount) ||
      rewardAmount < 0 ||
      !Number.isSafeInteger(callbackTimestamp) ||
      callbackTimestamp <= 0
    ) {
      return NextResponse.json(
        { success: false, error: "AdMob SSV callback alanları doğrulanamadı." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!UUID_RE.test(userId) || !UUID_RE.test(ssvToken)) {
      return NextResponse.json(
        { success: false, error: "AdMob SSV kullanıcı/oturum bağları doğrulanamadı." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("grant_duel_rewarded_ad_verified", {
      p_ssv_token: ssvToken,
      p_user_id: userId,
      p_transaction_id: transactionId,
      p_ad_unit: adUnit,
      p_reward_amount: rewardAmount,
      p_reward_item: rewardItem,
      p_callback_timestamp: callbackTimestamp,
      p_key_id: callback.keyId,
    });

    if (error) {
      console.error("AdMob SSV grant failed:", {
        code: error.code,
        message: error.message,
      });
      return NextResponse.json(
        { success: false, error: "Rewarded ad ödülü işlenemedi." },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }

    const row = Array.isArray(data) ? data[0] : data;
    return NextResponse.json(
      {
        success: true,
        already_processed: Boolean(row?.already_processed),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("AdMob SSV callback error:", error);
    return NextResponse.json(
      { success: false, error: "Rewarded ad doğrulaması tamamlanamadı." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
