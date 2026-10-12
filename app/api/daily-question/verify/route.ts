// app/api/daily-question/verify/route.ts
import { NextRequest, NextResponse } from "next/server";
import {
  createRouteHandlerCookies,
  withSupabaseCookies,
} from "@/lib/server/route-handler-cookies";
import { istanbulDay } from "@/lib/daily-10-pending";
import { createServerClient } from "@supabase/ssr";

// Sunucu ve Edge önbelleğini tamamen devre dışı bırak:
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function normalizeAnswer(value: unknown) {
  return String(value ?? "").trim().toUpperCase();
}

function statusForRpcError(message: string) {
  const normalized = message.toLocaleLowerCase("tr-TR");

  if (normalized.includes("oturum")) return 401;

  if (
    normalized.includes("once acilmalidir") ||
    normalized.includes("ucretsiz setinde degil")
  ) {
    return 403;
  }

  if (normalized.includes("soru bulunamadi")) return 404;

  if (
    normalized.includes("zorunludur") ||
    normalized.includes("gecersiz cevap")
  ) {
    return 400;
  }

  return 500;
}

async function handlePOST(req: NextRequest) {
  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: createRouteHandlerCookies() }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "Oturum açmanız gerekiyor.",
        },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "Geçersiz istek." },
        { status: 400 }
      );
    }
    if (body.userId !== undefined && body.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: "Oturum değişti. Sayfayı yeniden açın." },
        { status: 409 }
      );
    }
    // Older released clients omit dayDate; their original contract stays compatible.
    if (body.dayDate !== undefined && body.dayDate !== istanbulDay()) {
      return NextResponse.json(
        {
          success: false,
          code: "DAILY_SET_EXPIRED",
          error: "Gün değişti. Bugünün setini yüklemek için Tekrar Dene'ye basın.",
        },
        { status: 409 }
      );
    }

    const questionId = String(body?.questionId ?? "").trim();

    const answer = normalizeAnswer(body?.answer);

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        questionId
      ) ||
      !/^[A-E]$/.test(answer)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Eksik parametre.",
        },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc("daily_10_verify_answer", {
      p_question_id: questionId,
      p_selected_option: answer,
    });

    if (error) {
      console.error("Günlük 10 verify RPC hatası:", error);

      const message = error.message || "Cevap doğrulanamadı.";

      return NextResponse.json(
        {
          success: false,
          error: message,
        },
        {
          status: statusForRpcError(message),
        }
      );
    }

    if (!data || typeof data !== "object") {
      return NextResponse.json(
        {
          success: false,
          error: "Cevap doğrulama sonucu alınamadı.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (error: unknown) {
    console.error("Günlük 10 verify hatası:", error);

    const message =
      error instanceof Error ? error.message : "Sunucu hatası oluştu.";

    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: 500 }
    );
  }
}

export const POST = withSupabaseCookies(handlePOST);