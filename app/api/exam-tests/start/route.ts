import { limitRequestBody } from "@/lib/server/request-body-limit";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Yetkilendirme bilgisi bulunamadı." },
        { status: 401 }
      );
    }

    const accessToken = authorization
      .slice("Bearer ".length)
      .trim();

    if (!accessToken) {
      return NextResponse.json(
        { error: "Geçersiz oturum." },
        { status: 401 }
      );
    }

    const bounded = await limitRequestBody(request);
    if (bounded.response) return bounded.response;
    const body = await bounded.request.json();

    const examTestId = body?.exam_test_id;

    if (
      typeof examTestId !== "string" ||
      !examTestId.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "Geçerli bir exam_test_id gönderilmelidir.",
        },
        { status: 400 }
      );
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    // Token üzerinden gerçek kullanıcıyı doğrula
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: "Oturum doğrulanamadı." },
        { status: 401 }
      );
    }

    // Session oluşturma tamamen güvenli RPC tarafından yapılır
    const {
      data: sessionId,
      error: rpcError,
    } = await supabase.rpc("generate_exam_test_session", {
      p_user_id: user.id,
      p_exam_test_id: examTestId.trim(),
    });

    if (rpcError) {
      console.error(
        "generate_exam_test_session RPC hatası:",
        rpcError
      );

      return NextResponse.json(
        {
          error:
            rpcError.message ||
            "Deneme oturumu oluşturulamadı.",
        },
        { status: 400 }
      );
    }

    if (!sessionId) {
      return NextResponse.json(
        {
          error: "Deneme oturumu oluşturulamadı.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      session_id: sessionId,
    });
  } catch (error) {
    console.error(
      "POST /api/exam-tests/start hatası:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Deneme başlatılırken beklenmeyen bir hata oluştu.",
      },
      { status: 500 }
    );
  }
}