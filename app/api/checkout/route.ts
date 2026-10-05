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
     * Bu kontrol order oluşturulmadan ve Iyzico SDK çağrılmadan önce yapılır.
     *
     * - yalnız explicit web marker kabul edilir
     * - android-native reddedilir
     * - com.teosfer.app X-Requested-With reddedilir
     * - Android WebView reddedilir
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

    const requestedPackageId =
      String(
        body?.packageId ||
          ""
      ).trim();

    if (
      !requestedPackageId
    ) {
      return NextResponse.json(
        {
          error:
            "Geçersiz paket seçimi.",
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
     * - service_role ile kredi paketini okur
     * - fiyatı dondurur
     * - baz krediyi dondurur
     * - o andaki Premium satın alma bonusunu hesaplar
     * - bonus kredi + toplam krediyi dondurur
     *
     * Route herhangi bir price/credit değerini browser request'inden kabul etmez.
     */
    const created =
      await createCommerceOrder({
        userId:
          user.id,

        orderKind:
          "credit",

        productId:
          requestedPackageId,
      });

    if (
      created.orderKind !==
      "credit"
    ) {
      throw new Error(
        "Kredi siparişi türü doğrulanamadı."
      );
    }

    orderId =
      created.id;

    /*
     * Iyzico'ya gönderilen fiyat ve ürün adı AYNI immutable order
     * snapshotından gelir.
     *
     * Böylece:
     *
     * katalog SELECT
     *   -> katalog değişikliği
     *   -> order INSERT
     *
     * gibi ikinci bir fiyat kaynağı oluşmaz.
     */
    const packagePrice =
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
        packagePrice,

      paidPrice:
        packagePrice,

      currency:
        "TRY",

      basketId:
        `CREDIT_${orderId}`,

      paymentGroup:
        "PRODUCT",

      callbackUrl:
        `${appUrl}/api/iyzico/callback`,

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
            `PKG_${created.productId}`,

          name:
            created.productName,

          category1:
            "Eğitim",

          category2:
            "Kredi Paketi",

          itemType:
            "VIRTUAL",

          price:
            packagePrice,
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
            "İyzico ödeme formu başlatılamadı.",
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
