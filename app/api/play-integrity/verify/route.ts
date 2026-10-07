import {
  enforceApiRateLimit,
} from "@/lib/server/api-rate-limit";

import {
  verifyPlayIntegrityRequest,
} from "@/lib/server/play-integrity";

import {
  createRouteHandlerCookies,
  withSupabaseCookies,
} from "@/lib/server/route-handler-cookies";

import {
  createServerClient,
} from "@supabase/ssr";

import {
  createClient,
} from "@supabase/supabase-js";

import {
  NextRequest,
  NextResponse,
} from "next/server";

function createSupabaseFromRequest(
  request: NextRequest
) {
  const url =
    process.env
      .NEXT_PUBLIC_SUPABASE_URL;

  const anonKey =
    process.env
      .NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase ortam değişkenleri bulunamadı."
    );
  }

  const authorization =
    request.headers.get(
      "authorization"
    );

  if (
    authorization?.startsWith(
      "Bearer "
    )
  ) {
    return createClient(
      url,
      anonKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        global: {
          headers: {
            Authorization:
              authorization,
          },
        },
      }
    );
  }

  return createServerClient(
    url,
    anonKey,
    {
      cookies:
        createRouteHandlerCookies(),
    }
  );
}

async function handlePOST(
  request: NextRequest
) {
  try {
    const supabase =
      createSupabaseFromRequest(
        request
      );

    const {
      data: {
        user,
      },
      error: authError,
    } =
      await supabase.auth.getUser();

    if (
      authError ||
      !user
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Yetkisiz erişim.",
        },
        {
          status: 401,
        }
      );
    }

    const rateLimitResponse =
      await enforceApiRateLimit(
        user.id,
        "play_integrity"
      );

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const body =
      await request
        .json()
        .catch(() => null);

    const integrityToken =
      typeof body?.integrityToken ===
        "string"
        ? body.integrityToken.trim()
        : "";

    const requestPayload =
      typeof body?.requestPayload ===
        "string"
        ? body.requestPayload
        : "";

    if (
      !integrityToken ||
      !requestPayload ||
      requestPayload.length > 8192
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Geçerli Play Integrity verisi gerekli.",
        },
        {
          status: 400,
          headers: {
            "Cache-Control":
              "no-store",
          },
        }
      );
    }

    const {
      evaluation,
    } =
      await verifyPlayIntegrityRequest({
        integrityToken,
        requestPayload,
      });

    const trusted =
      evaluation.validRequest &&
      evaluation.playRecognized &&
      evaluation.licensed &&
      evaluation.meetsDeviceIntegrity;

    return NextResponse.json(
      {
        success: true,
        trusted,
        evaluation,
      },
      {
        headers: {
          "Cache-Control":
            "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Play Integrity verification error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          "Play Integrity doğrulaması tamamlanamadı.",
      },
      {
        status: 502,
        headers: {
          "Cache-Control":
            "no-store",
        },
      }
    );
  }
}

export const POST =
  withSupabaseCookies(
    handlePOST,
    {
      allowBearerAuth: true,
    }
  );
