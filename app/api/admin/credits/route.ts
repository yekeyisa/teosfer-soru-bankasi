import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/server/commerce";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireAdmin(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return { error: "Oturum doğrulanamadı.", status: 401 as const };

  const admin = createAdminClient();
  const { data: authData, error: authError } = await admin.auth.getUser(match[1]);
  if (authError || !authData.user) {
    return { error: "Oturum geçersiz veya süresi dolmuş.", status: 401 as const };
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError) return { error: "Admin rolü doğrulanamadı.", status: 500 as const };
  if (String(profile?.role ?? "").toLowerCase() !== "admin") {
    return { error: "Bu işlem için admin yetkisi gerekiyor.", status: 403 as const };
  }

  return { admin, user: authData.user };
}

export async function GET(request: NextRequest) {
  try {
    const authorization = await requireAdmin(request);
    if ("error" in authorization) {
      return NextResponse.json({ error: authorization.error }, { status: authorization.status });
    }

    const query = (request.nextUrl.searchParams.get("q") ?? "")
      .trim()
      .replace(/[%,()]/g, " ")
      .replace(/\s+/g, " ");
    if (query.length < 3) {
      return NextResponse.json({ error: "Arama için en az 3 karakter girin." }, { status: 400 });
    }

    const { data, error } = await authorization.admin
      .from("profiles")
      .select("id,email,full_name,credits")
      .or(`email.ilike.%${query}%,full_name.ilike.%${query}%`)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw error;

    return NextResponse.json({ users: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin credit search failed:", error);
    return NextResponse.json({ error: "Kullanıcı araması tamamlanamadı." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authorization = await requireAdmin(request);
    if ("error" in authorization) {
      return NextResponse.json({ error: authorization.error }, { status: authorization.status });
    }

    const body: unknown = await request.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "İstek içeriği geçersiz." }, { status: 400 });
    }
    const payload = body as { targetUserId?: unknown; amount?: unknown; reason?: unknown };
    const targetUserId = typeof payload.targetUserId === "string" ? payload.targetUserId : "";
    const amount = payload.amount;
    const reason = typeof payload.reason === "string" ? payload.reason.trim() : "";

    if (!UUID_PATTERN.test(targetUserId)) {
      return NextResponse.json({ error: "Hedef kullanıcı kimliği geçersiz." }, { status: 400 });
    }
    if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount === 0 || Math.abs(amount) > 100000) {
      return NextResponse.json({ error: "Kredi miktarı 0 dışında ve en fazla 100.000 olmalı." }, { status: 400 });
    }
    if (reason.length < 3 || reason.length > 300) {
      return NextResponse.json({ error: "İşlem gerekçesi 3–300 karakter olmalı." }, { status: 400 });
    }

    const { data, error } = await authorization.admin.rpc("admin_adjust_user_credits", {
      p_admin_user_id: authorization.user.id,
      p_target_user_id: targetUserId,
      p_delta: amount,
      p_reason: reason,
    });
    if (error) {
      console.error("Admin credit adjustment rejected:", error);
      return NextResponse.json({ error: error.message || "Kredi işlemi reddedildi." }, { status: 400 });
    }
    if (!data || typeof data !== "object" || !(data as { success?: boolean }).success) {
      return NextResponse.json({ error: "Kredi işlem sonucu doğrulanamadı." }, { status: 500 });
    }

    return NextResponse.json({ adjustment: data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin credit adjustment failed:", error);
    return NextResponse.json({ error: "Kredi işlemi tamamlanamadı." }, { status: 500 });
  }
}
