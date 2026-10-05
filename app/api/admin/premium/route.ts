import { limitRequestBody } from "@/lib/server/request-body-limit";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/server/commerce";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireAdmin(request: NextRequest) {
  const match = (request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) return { error: "Oturum doğrulanamadı.", status: 401 as const };
  const admin = createAdminClient();
  const { data: authData, error: authError } = await admin.auth.getUser(match[1]);
  if (authError || !authData.user) {
    return { error: "Oturum geçersiz veya süresi dolmuş.", status: 401 as const };
  }
  const { data: profile, error } = await admin.from("profiles")
    .select("role").eq("id", authData.user.id).maybeSingle();
  if (error) return { error: "Admin rolü doğrulanamadı.", status: 500 as const };
  if (String(profile?.role ?? "").toLowerCase() !== "admin") {
    return { error: "Admin yetkisi gerekiyor.", status: 403 as const };
  }
  return { admin, userId: authData.user.id };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const query = (request.nextUrl.searchParams.get("q") ?? "")
      .trim().replace(/[%,()]/g, " ").replace(/\s+/g, " ");
    if (query.length < 3) return NextResponse.json({ error: "En az 3 karakter girin." }, { status: 400 });
    const { data: users, error } = await auth.admin.from("profiles")
      .select("id,email,full_name,is_premium")
      .or(`email.ilike.%${query}%,full_name.ilike.%${query}%`)
      .limit(20);
    if (error) throw error;
    return NextResponse.json({ users: users ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin premium search failed:", error);
    return NextResponse.json({ error: "Kullanıcı aranamadı." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdmin(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const bounded = await limitRequestBody(request);
    if (bounded.response) return bounded.response;
    const body: unknown = await bounded.request.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "İstek geçersiz." }, { status: 400 });
    }
    const input = body as { targetUserId?: unknown; planId?: unknown; reason?: unknown };
    const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId : "";
    const planId = typeof input.planId === "string" ? input.planId : "";
    const reason = typeof input.reason === "string" ? input.reason.trim() : "";
    if (!UUID_PATTERN.test(targetUserId) ||
        !["premium_monthly", "premium_annual"].includes(planId) ||
        reason.length < 3 || reason.length > 300) {
      return NextResponse.json({ error: "Kullanıcı, plan veya gerekçe geçersiz." }, { status: 400 });
    }
    const { data, error } = await auth.admin.rpc("admin_grant_premium", {
      p_admin_user_id: auth.userId,
      p_target_user_id: targetUserId,
      p_plan_id: planId,
      p_reason: reason,
    });
    if (error) {
      console.error("Admin premium grant rejected:", error);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data || typeof data !== "object" || !(data as { success?: boolean }).success) {
      return NextResponse.json({ error: "Premium işlem sonucu doğrulanamadı." }, { status: 500 });
    }
    return NextResponse.json({ grant: data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin premium grant failed:", error);
    return NextResponse.json({ error: "Premium tanımlanamadı." }, { status: 500 });
  }
}
