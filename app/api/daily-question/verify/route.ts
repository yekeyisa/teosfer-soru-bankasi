// app/api/daily-question/verify/route.ts
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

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

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },

          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          },
        },
      }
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

    const body = await req.json();

    const questionId = String(
      body?.questionId ?? ""
    ).trim();

    const answer = normalizeAnswer(
      body?.answer
    );

    if (!questionId || !answer) {
      return NextResponse.json(
        {
          success: false,
          error: "Eksik parametre.",
        },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc(
      "daily_10_verify_answer",
      {
        p_question_id: questionId,
        p_selected_option: answer,
      }
    );

    if (error) {
      console.error(
        "Günlük 10 verify RPC hatası:",
        error
      );

      const message =
        error.message ||
        "Cevap doğrulanamadı.";

      return NextResponse.json(
        {
          success: false,
          error: message,
        },
        {
          status:
            statusForRpcError(message),
        }
      );
    }

    if (
      !data ||
      typeof data !== "object"
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Cevap doğrulama sonucu alınamadı.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(data);
  } catch (error: unknown) {
    console.error(
      "Günlük 10 verify hatası:",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Sunucu hatası oluştu.";

    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: 500 }
    );
  }
}