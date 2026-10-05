import { enforceApiRateLimit } from "@/lib/server/api-rate-limit";
import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import {
  NextRequest,
  NextResponse,
} from "next/server";
import {
  createServerClient,
} from "@supabase/ssr";

import {
  parseIyzicoBuyerInput,
} from "@/lib/commerce/iyzico-buyer";

import {
  assertIyzicoWebCheckoutRequest,
  bindCommerceOrderToken,
  CommerceHttpError,
  createCommerceOrder,
  failCommerceOrder,
  requireCommerceClientIp,
  requireIyzicoConfig,
} from "@/lib/server/commerce";

import IyzipaySdk from "iyzipay";
const Iyzipay = IyzipaySdk as unknown as {
  new (options: { apiKey: string; secretKey: string; uri: string }): {
    checkoutFormInitialize: {
      create(request: Record<string, unknown>, callback: (error: unknown, result: IyziResult) => void): void;
    };
  };
};

type IyziResult = {
  status?: string;
  errorMessage?: string;
  paymentPageUrl?: string;
  checkoutFormContent?: string;
  token?: string;
};

function initializeCheckout(
  iyzipay:
    InstanceType<
      typeof Iyzipay
    >,

  requestData:
    Record<
      string,
      unknown
    >
): Promise<IyziResult> {
  return new Promise(
    (
      resolve,
      reject
    ) => {
      iyzipay
        .checkoutFormInitialize
        .create(
          requestData,

          (
            err: unknown,
            result: IyziResult
          ) => {
            if (
              err
            ) {
              return reject(
                err
              );
            }

            resolve(
              result
            );
          }
        );
    }
  );
}

async function handlePOST(
  req: NextRequest
) {
  let orderId:
    | string
    | null =
    null;

  try {
    /*
     * GOOGLE PLAY / IYZICO FAIL-CLOSED BOUNDARY
     *
     * Premium dijital aboneliği Android native uygulamada Iyzico'ya
     * yönlendirilemez.
     *
     * Kontrol order yaratılmadan ve Iyzico SDK çağrılmadan yapılır.
     */
    assertIyzicoWebCheckoutRequest(
      req.headers
    );

    const {
      iyzicoApiKey,
      iyzicoSecretKey,
      iyzicoUri,
      appUrl,
    } =
      requireIyzicoConfig();

    const iyzipay =
      new Iyzipay({
        apiKey:
          iyzicoApiKey,

        secretKey:
          iyzicoSecretKey,

        uri:
          iyzicoUri,
      });

    const supabase =
      createServerClient(
        process.env
          .NEXT_PUBLIC_SUPABASE_URL!,

        process.env
          .NEXT_PUBLIC_SUPABASE_ANON_KEY!,

        {
          cookies: createRouteHandlerCookies(),
        }
      );

    const {
      data: {
        user,
      },
    } =
      await supabase.auth.getUser();

    if (
      !user
    ) {
      return NextResponse.json(
        {
          error:
            "Oturum açmanız gerekiyor.",
        },
        {
          status:
            401,
        }
      );
    }

    const rateLimitResponse = await enforceApiRateLimit(user.id, "checkout");
    if (rateLimitResponse) return rateLimitResponse;

    const body =
      await req.json();

    const parsedBuyer =
      parseIyzicoBuyerInput(
        body?.buyer
      );

    if (
      !parsedBuyer.ok
    ) {
      return NextResponse.json(
        {
          error:
            parsedBuyer.error,
        },
        {
          status:
            400,
        }
      );
    }

    const buyerInput =
      parsedBuyer.data;

    const requestedPlanId =
      String(
        body?.planId ||
          ""
      ).trim();

    if (
      !requestedPlanId
    ) {
      return NextResponse.json(
        {
          error:
            "Geçersiz Premium plan seçimi.",
        },
        {
          status:
            400,
        }
      );
    }

    const userEmail =
      String(
        user.email ||
          ""
      ).trim();

    if (
      !userEmail
    ) {
      return NextResponse.json(
        {
          error:
            "Ödeme için doğrulanmış hesap e-posta adresi gereklidir.",
        },
        {
          status:
            400,
        }
      );
    }

    const userIp =
      requireCommerceClientIp(
        req.headers
      );

    /*
     * createCommerceOrder:
     *
     * - service_role ile yalnız aktif Premium planı okur
     * - fiyatı dondurur
     * - üyelik süresini dondurur
     * - aylık bonus krediyi dondurur
     * - kredi satın alma bonus yüzdesini dondurur
     *
     * Browser yalnız planId seçer; ticari hak belirleyemez.
     */
    const created =
      await createCommerceOrder({
        userId:
          user.id,

        orderKind:
          "premium",

        productId:
          requestedPlanId,
      });

    if (
      created.orderKind !==
      "premium"
    ) {
      throw new Error(
        "Premium sipariş türü doğrulanamadı."
      );
    }

    orderId =
      created.id;

    /*
     * Iyzico request aynı DB order snapshotından üretilir.
     */
    const planPrice =
      created.amount.toFixed(
        2
      );

    const {
      name:
        userName,

      surname:
        userSurname,
    } =
      buyerInput;

    const requestData = {
      locale:
        "tr",

      conversationId:
        orderId,

      price:
        planPrice,

      paidPrice:
        planPrice,

      currency:
        "TRY",

      basketId:
        `PREMIUM_${orderId}`,

      paymentGroup:
        "PRODUCT",

      callbackUrl:
        `${appUrl}/api/premium/callback`,

      enabledInstallments:
        [1],

      buyer: {
        id:
          user.id,

        name:
          userName,

        surname:
          userSurname,

        gsmNumber:
          buyerInput.gsmNumber,

        email:
          userEmail,

        identityNumber:
          buyerInput.identityNumber,

        registrationAddress:
          buyerInput.address,

        ip:
          userIp,

        city:
          buyerInput.city,

        country:
          "Turkey",
      },

      shippingAddress: {
        contactName:
          `${userName} ${userSurname}`.trim(),

        city:
          buyerInput.city,

        country:
          "Turkey",

        address:
          buyerInput.address,
      },

      billingAddress: {
        contactName:
          `${userName} ${userSurname}`.trim(),

        city:
          buyerInput.city,

        country:
          "Turkey",

        address:
          buyerInput.address,
      },

      basketItems: [
        {
          id:
            `PREMIUM_${created.productId}`,

          name:
            created.productName,

          category1:
            "Eğitim",

          category2:
            "Premium Üyelik",

          itemType:
            "VIRTUAL",

          price:
            planPrice,
        },
      ],
    };

    const result =
      await initializeCheckout(
        iyzipay,
        requestData
      );

    const token =
      String(
        result?.token ||
          ""
      ).trim();

    if (
      result?.status !==
        "success" ||
      !token
    ) {
      await failCommerceOrder(
        orderId
      );

      return NextResponse.json(
        {
          error:
            result?.errorMessage ||
            "Premium ödeme formu başlatılamadı.",
        },
        {
          status:
            500,
        }
      );
    }

    await bindCommerceOrderToken(
      orderId,
      token
    );

    return NextResponse.json({
      success:
        true,

      paymentPageUrl:
        result.paymentPageUrl,

      checkoutFormContent:
        result.checkoutFormContent,

      token,
    });
  } catch (
    error
  ) {
    if (
      orderId
    ) {
      await failCommerceOrder(
        orderId
      );
    }

    if (
      error instanceof
      CommerceHttpError
    ) {
      return NextResponse.json(
        {
          error:
            error.message,
        },
        {
          status:
            error.statusCode,
        }
      );
    }

    const message =
      error instanceof Error
        ? error.message
        : "Sunucu hatası oluştu.";

    return NextResponse.json(
      {
        error:
          message,
      },
      {
        status:
          500,
      }
    );
  }
}
export const POST = withSupabaseCookies(handlePOST);
