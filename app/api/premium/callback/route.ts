import { limitRequestBody } from "@/lib/server/request-body-limit";
import { NextRequest, NextResponse } from "next/server";

import {
  requireIyzicoConfig,
  settleIyzicoCommerceOrder,
} from "@/lib/server/commerce";

 
import IyzipaySdk from "iyzipay";
const Iyzipay = IyzipaySdk as unknown as {
  new (options: { apiKey: string; secretKey: string; uri: string }): {
    checkoutForm: {
      retrieve(request: { locale: string; token: string }, callback: (error: unknown, result: RetrievedPayment) => void): void;
    };
  };
};

type RetrievedPayment = {
  status?: string;
  paymentStatus?: string;
  conversationId?: string;
  paymentId?: string;
  paidPrice?: number | string;
  currency?: string;
};

function retrievePayment(
  iyzipay: InstanceType<typeof Iyzipay>,
  token: string
): Promise<RetrievedPayment> {
  return new Promise((resolve, reject) => {
    iyzipay.checkoutForm.retrieve(
      { locale: "tr", token },
      (err: unknown, result: RetrievedPayment) => {
        if (err) return reject(err);
        resolve(result);
      }
    );
  });
}

function configurationFailureResponse() {
  return NextResponse.json(
    { error: "Production ödeme yapılandırması eksik veya geçersiz." },
    { status: 503 }
  );
}

async function handleCallback(token: string | null) {
  let config: ReturnType<typeof requireIyzicoConfig>;

  try {
    config = requireIyzicoConfig();
  } catch (error) {
    console.error("Premium callback yapılandırma hatası:", error);
    return configurationFailureResponse();
  }

  const { iyzicoApiKey, iyzicoSecretKey, iyzicoUri, appUrl } = config;

  if (!token) {
    return NextResponse.redirect(
      `${appUrl}/marketing/premium?error=invalid_token`,
      303
    );
  }

  try {
    const iyzipay = new Iyzipay({
      apiKey: iyzicoApiKey,
      secretKey: iyzicoSecretKey,
      uri: iyzicoUri,
    });

    const result = await retrievePayment(iyzipay, token);
    if (result?.status !== "success" || result?.paymentStatus !== "SUCCESS") {
      return NextResponse.redirect(
        `${appUrl}/marketing/premium?error=payment_failed`,
        303
      );
    }

    const orderId = String(result.conversationId || "").trim();
    const paymentId = String(result.paymentId || "").trim();
    const paidPrice = Number(result.paidPrice);
    const currency = String(result.currency || "").trim().toUpperCase();

    if (
      !orderId ||
      !paymentId ||
      !Number.isFinite(paidPrice) ||
      paidPrice <= 0 ||
      currency !== "TRY"
    ) {
      return NextResponse.redirect(
        `${appUrl}/marketing/premium?error=invalid_payload`,
        303
      );
    }

    let settlement;
    try {
      settlement = await settleIyzicoCommerceOrder({
        orderId,
        token,
        paymentId,
        paidPrice,
        currency,
        expectedKind: "premium",
      });
    } catch (settlementError) {
      console.error(
        "Premium ödeme settlement hatası:",
        settlementError
      );
      return NextResponse.redirect(
        `${appUrl}/marketing/premium?error=activation_failed`,
        303
      );
    }

    return NextResponse.redirect(
      `${appUrl}/panel/premium?payment=success&plan=${encodeURIComponent(
        settlement.product_id || ""
      )}`,
      303
    );
  } catch (error) {
    console.error("Premium İyzico callback hatası:", error);
    return NextResponse.redirect(
      `${appUrl}/marketing/premium?error=server_error`,
      303
    );
  }
}

export async function POST(req: Request) {
  try {
    const bounded = await limitRequestBody(req);
    if (bounded.response) return bounded.response;
    const formData = await bounded.request.formData();
    const tokenValue = formData.get("token");
    const token = typeof tokenValue === "string" ? tokenValue : null;
    return await handleCallback(token);
  } catch (error) {
    console.error("Premium POST callback parse hatası:", error);
    try {
      const { appUrl } = requireIyzicoConfig();
      return NextResponse.redirect(
        `${appUrl}/marketing/premium?error=server_error`,
        303
      );
    } catch {
      return configurationFailureResponse();
    }
  }
}

export async function GET(req: NextRequest) {
  const token = new URL(req.url).searchParams.get("token");
  return await handleCallback(token);
}
