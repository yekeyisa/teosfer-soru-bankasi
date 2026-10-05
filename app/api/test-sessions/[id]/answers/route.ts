import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
﻿import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

type RouteContext = {
  params: Promise<{ id: string }>;
};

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

    if (!sessionId) {
      return NextResponse.json(
        { error: "Session ID bulunamadı." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const questionId = typeof body?.question_id === "string" ? body.question_id.trim() : "";
    const userAnswer = typeof body?.user_answer === "string" ? body.user_answer.trim() : "";

    if (!questionId) {
      return NextResponse.json(
        { error: "question_id zorunludur." },
        { status: 400 }
      );
    }

    // 1. Session IDOR ve Süre Kontrolü: Bu oturum gerçekten bu kullanıcıya mı ait?
    const { data: session, error: sessionError } = await supabase
      .from("test_sessions")
      .select("id, status, expires_at")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError || !session) {
      return NextResponse.json(
        { error: "Geçersiz veya yetkisiz test oturumu." },
        { status: 403 }
      );
    }

    if (session.status !== "in_progress") {
      return NextResponse.json(
        { error: "Bu test oturumu tamamlanmış veya kapatılmış." },
        { status: 400 }
      );
    }

    if (session.expires_at && new Date(session.expires_at).getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "Bu test oturumunun süresi dolmuş." },
        { status: 410 }
      );
    }

    // 2. Cevabı Güvenle Kaydet
    const { data, error } = await supabase.rpc("save_question_answer", {
      p_session_id: sessionId,
      p_question_id: questionId,
      p_user_answer: userAnswer,
    });

    if (error) {
      console.error("save_question_answer error:", error);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      result: data,
    });
  } catch (error) {
    console.error("Answer API error:", error);
    return NextResponse.json(
      { error: "Beklenmeyen bir sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}
export const POST = withSupabaseCookies(handlePOST, { allowBearerAuth: true });
