import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { parseIyzicoBuyerInput } from "@/lib/commerce/iyzico-buyer";
import {
  bindCommerceOrderToken,
  createCommerceOrder,
  failCommerceOrder,
  requireCommerceClientIp,
  requireIyzicoConfig,
} from "@/lib/server/commerce";

 
const Iyzipay = require("iyzipay");

type IyziResult = {
  status?: string;
  errorMessage?: string;
  paymentPageUrl?: string;
  checkoutFormContent?: string;
  token?: string;
};

function initializeCheckout(
  iyzipay: InstanceType<typeof Iyzipay>,
  requestData: Record<string, unknown>
): Promise<IyziResult> {
  return new Promise((resolve, reject) => {
    iyzipay.checkoutFormInitialize.create(
      requestData,
      (err: unknown, result: IyziResult) => {
        if (err) return reject(err);
        resolve(result);
      }
    );
  });
}

export async function POST(req: NextRequest) {
  let orderId: string | null = null;

  try {
    const { iyzicoApiKey, iyzicoSecretKey, iyzicoUri, appUrl } = requireIyzicoConfig();
    const iyzipay = new Iyzipay({
      apiKey: iyzicoApiKey,
      secretKey: iyzicoSecretKey,
      uri: iyzicoUri,
    });

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return req.cookies.getAll();
          },
          setAll() {},
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Oturum açmanız gerekiyor." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsedBuyer = parseIyzicoBuyerInput(body?.buyer);
    if (!parsedBuyer.ok) {
      return NextResponse.json({ error: parsedBuyer.error }, { status: 400 });
    }
    const buyerInput = parsedBuyer.data;

    const requestedPackageId = String(body?.packageId || "").trim();

    if (!requestedPackageId) {
      return NextResponse.json(
        { error: "Geçersiz paket seçimi." },
        { status: 400 }
      );
    }

    const { data: selectedPkg, error: packageError } = await supabase
      .from("credit_packages")
      .select("id, name, credits, price_tl")
      .eq("id", requestedPackageId)
      .single();

    if (packageError || !selectedPkg) {
      return NextResponse.json(
        { error: "Kredi paketi bulunamadı." },
        { status: 404 }
      );
    }

    const numericPrice = Number(selectedPkg.price_tl);
    const packageCredits = Number(selectedPkg.credits);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      return NextResponse.json(
        { error: "Paket fiyatı geçersiz." },
        { status: 500 }
      );
    }
    if (!Number.isInteger(packageCredits) || packageCredits <= 0) {
      return NextResponse.json(
        { error: "Paket kredi miktarı geçersiz." },
        { status: 500 }
      );
    }

    const userEmail = String(user.email || "").trim();
    if (!userEmail) {
      return NextResponse.json(
        { error: "Ödeme için doğrulanmış hesap e-posta adresi gereklidir." },
        { status: 400 }
      );
    }
    const userIp = requireCommerceClientIp(req.headers);

    const created = await createCommerceOrder({
      userId: user.id,
      orderKind: "credit",
      productId: String(selectedPkg.id),
      amount: numericPrice,
    });
    orderId = created.id;

    const packagePrice = numericPrice.toFixed(2);
    const { name: userName, surname: userSurname } = buyerInput;

    const requestData = {
      locale: "tr",
      conversationId: orderId,
      price: packagePrice,
      paidPrice: packagePrice,
      currency: "TRY",
      basketId: `CREDIT_${orderId}`,
      paymentGroup: "PRODUCT",
      callbackUrl: `${appUrl}/api/iyzico/callback`,
      enabledInstallments: [1],
      buyer: {
        id: user.id,
        name: userName,
        surname: userSurname,
        gsmNumber: buyerInput.gsmNumber,
        email: userEmail,
        identityNumber: buyerInput.identityNumber,
        registrationAddress: buyerInput.address,
        ip: userIp,
        city: buyerInput.city,
        country: "Turkey",
      },
      shippingAddress: {
        contactName: `${userName} ${userSurname}`.trim(),
        city: buyerInput.city,
        country: "Turkey",
        address: buyerInput.address,
      },
      billingAddress: {
        contactName: `${userName} ${userSurname}`.trim(),
        city: buyerInput.city,
        country: "Turkey",
        address: buyerInput.address,
      },
      basketItems: [
        {
          id: `PKG_${selectedPkg.id}`,
          name: selectedPkg.name,
          category1: "Eğitim",
          category2: "Kredi Paketi",
          itemType: "VIRTUAL",
          price: packagePrice,
        },
      ],
    };

    const result = await initializeCheckout(iyzipay, requestData);
    const token = String(result?.token || "").trim();

    if (result?.status !== "success" || !token) {
      await failCommerceOrder(orderId);
      return NextResponse.json(
        { error: result?.errorMessage || "İyzico ödeme formu başlatılamadı." },
        { status: 500 }
      );
    }

    await bindCommerceOrderToken(orderId, token);

    return NextResponse.json({
      success: true,
      paymentPageUrl: result.paymentPageUrl,
      checkoutFormContent: result.checkoutFormContent,
      token,
    });
  } catch (error) {
    if (orderId) await failCommerceOrder(orderId);
    const message = error instanceof Error ? error.message : "Sunucu hatası oluştu.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
