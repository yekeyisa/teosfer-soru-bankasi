import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

type RouteContext = {
  params: Promise<{ id: string }>;
};

interface TestSessionRecord {
  id: string;
  status: "in_progress" | "completed" | "cancelled" | "expired" | string;
  user_id: string;
}

interface RPCCompleteTestSessionResponse {
  session_id: string;
  total_questions?: number;
  correct_count?: number;
  incorrect_count?: number;
  empty_count?: number;
  score?: number;
  error_notebook_updated_count?: number;
  spaced_repetition_updated_count?: number;
  [key: string]: unknown;
}

function createSupabaseFromRequest(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    });
  }

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: createRouteHandlerCookies(),
  });
}

async function handlePOST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const supabase = createSupabaseFromRequest(request);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: "Yetkisiz erişim. Oturum geçersiz veya bulunamadı." },
        { status: 401 }
      );
    }

    const { id: sessionId } = await context.params;

    if (!sessionId || typeof sessionId !== "string" || sessionId.trim() === "") {
      return NextResponse.json(
        { error: "Geçersiz Test Oturum Kimliği (Session ID)." },
        { status: 400 }
      );
    }

    // 1. Session Doğrulama: Oturum bu kullanıcıya mı ait ve durumu nedir?
    const { data: session, error: sessionError } = await supabase
      .from("test_sessions")
      .select("id, status, user_id")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .maybeSingle<TestSessionRecord>();

    if (sessionError) {
      console.error("Session fetch error:", sessionError);
      return NextResponse.json(
        { error: "Test oturumu sorgulanırken bir veritabanı hatası oluştu." },
        { status: 500 }
      );
    }

    if (!session) {
      return NextResponse.json(
        { error: "Geçersiz veya yetkisiz test oturumu." },
        { status: 404 }
      );
    }

    // Zaten tamamlanmış oturumu tekrar hesaplatma
    if (session.status === "completed") {
      return NextResponse.json({
        success: true,
        message: "Bu test oturumu daha önce tamamlanmış.",
        already_completed: true,
      });
    }

    // Geçersiz durumda olan oturum kontrolü
    if (session.status === "cancelled" || session.status === "expired") {
      return NextResponse.json(
        {
          error: `Bu test oturumu ${session.status === "cancelled" ? "iptal edilmiş" : "süresi dolmuş"} ve tamamlanamaz.`,
          status: session.status,
        },
        { status: 422 }
      );
    }

    // 2. Testi Tamamla, Puanları, Hata Defterini ve Aralıklı Tekrarı Hesapla
    const { data, error: rpcError } = await supabase.rpc("complete_test_session", {
      p_session_id: sessionId,
    });

    if (rpcError) {
      console.error("complete_test_session error:", rpcError);
      return NextResponse.json(
        { error: rpcError.message || "Test oturumu tamamlanırken bir hata oluştu." },
        { status: 400 }
      );
    }

    const result = data as RPCCompleteTestSessionResponse | null;

    const headers = new Headers();
    headers.set("Cache-Control", "no-store, max-age=0");

    return NextResponse.json(
      {
        success: true,
        message: "Test oturumu başarıyla tamamlandı ve sonuçlar işlendi.",
        result: result ?? null,
      },
      {
        status: 200,
        headers,
      }
    );
  } catch (error) {
    console.error("Complete session API error:", error);
    return NextResponse.json(
      { error: "Beklenmeyen bir sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}
export const POST = withSupabaseCookies(handlePOST, { allowBearerAuth: true });
