import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

type RouteContext = { params: Promise<{ id: string }> };

function createSupabaseFromRequest(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Supabase environment değişkenleri bulunamadı.");
  }

  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    return createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
  }

  return createServerClient(url, key, {
    cookies: createRouteHandlerCookies(),
  });
}

async function handleGET(request: NextRequest, context: RouteContext) {
  try {
    const { id: sessionId } = await context.params;
    const questionId = request.nextUrl.searchParams.get("question_id")?.trim();

    if (!sessionId || !questionId) {
      return NextResponse.json(
        { error: "Session ve question_id gerekli." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseFromRequest(request);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
    }

    const { data, error } = await supabase.rpc("get_test_session_content", {
      p_session_id: sessionId,
      p_question_id: questionId,
    });

    if (error) {
      const message = error.message || "Çözüm yüklenemedi.";
      const status = message.includes("Önce bu soruyu cevaplayın")
        ? 409
        : message.includes("tamamlandıktan sonra") || message.includes("ait değil")
          ? 403
          : message.includes("bulunamadı")
            ? 404
            : 400;

      return NextResponse.json({ error: message }, { status });
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error("Solution API error:", error);
    return NextResponse.json(
      { error: "Çözüm yüklenemedi." },
      { status: 500 }
    );
  }
}
export const GET = withSupabaseCookies(handleGET);
