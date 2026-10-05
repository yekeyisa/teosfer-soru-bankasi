import { enforceApiRateLimit } from "@/lib/server/api-rate-limit";
import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const ALLOWED_REASONS = new Set([
  "Hatalı bilgi veya cevap",
  "Soru metni anlaşılmıyor",
  "Şıklar veya biçim hatası",
  "Diğer",
]);

async function handlePOST(request: NextRequest) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anonKey || !serviceRoleKey) return NextResponse.json({ error: "Sunucu yapılandırması eksik." }, { status: 500 });

    const authorization = request.headers.get("authorization");
    const userClient = authorization?.startsWith("Bearer ")
      ? createClient(url, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: authorization } },
        })
      : createServerClient(url, anonKey, {
          cookies: createRouteHandlerCookies(),
        });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });

    const rateLimitResponse = await enforceApiRateLimit(user.id, "question_report");
    if (rateLimitResponse) return rateLimitResponse;

    const body = await request.json().catch(() => null);
    const questionId = typeof body?.question_id === "string" ? body.question_id.trim() : "";
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (!questionId || !ALLOWED_REASONS.has(reason)) return NextResponse.json({ error: "Geçerli soru ve bildirim nedeni gerekli." }, { status: 400 });

    const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: question, error: questionError } = await admin.from("questions").select("id").eq("id", questionId).maybeSingle();
    if (questionError || !question) return NextResponse.json({ error: "Soru bulunamadı." }, { status: 404 });

    const { data: pending } = await admin.from("question_reports").select("id").eq("user_id", user.id).eq("question_id", questionId).eq("status", "pending").maybeSingle();
    if (pending) return NextResponse.json({ error: "Bu soru için bekleyen bir bildiriminiz zaten var." }, { status: 409 });

    const { error: insertError } = await admin.from("question_reports").insert({ user_id: user.id, question_id: questionId, report_reason: reason, status: "pending" });
    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json({ error: "Bu soru için bekleyen bir bildiriminiz zaten var." }, { status: 409 });
      }
      console.error("Question report insert error:", insertError);
      return NextResponse.json({ error: "Bildirim gönderilemedi." }, { status: 500 });
    }
    return NextResponse.json({ success: true, message: "Bildirim alındı." });
  } catch (error) {
    console.error("Question reports API error:", error);
    return NextResponse.json({ error: "Bildirim gönderilemedi." }, { status: 500 });
  }
}
export const POST = withSupabaseCookies(handlePOST, { allowBearerAuth: true });
