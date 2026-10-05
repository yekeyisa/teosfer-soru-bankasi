import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { getIstanbulDateKey, isDueByIstanbulCalendarDay } from "@/lib/istanbulDate";

type RouteContext = { params: Promise<{ id: string }> };

function createUserClient(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("Supabase yapılandırması eksik.");

  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    return createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
  }

  return createServerClient(url, anonKey, {
    cookies: createRouteHandlerCookies(),
  });
}

function buildSafeNotebookResponse(records: Array<Record<string, unknown>>) {
  const todayKey = getIstanbulDateKey();

  const items = (records || []).map((row) => {
    const stage = typeof row.stage === "number" && !Number.isNaN(row.stage) ? row.stage : 1;
    const consecutive = typeof row.consecutive_correct === "number" && !Number.isNaN(row.consecutive_correct)
      ? row.consecutive_correct
      : 0;
    const isResolved = Boolean(row.is_resolved);
    const nextReviewAt = typeof row.next_review_at === "string" ? row.next_review_at : new Date().toISOString();
    const isDue = !isResolved && isDueByIstanbulCalendarDay(nextReviewAt, todayKey);

    return {
      id: String(row.id || ""),
      user_id: String(row.user_id || ""),
      question_id: String(row.question_id || ""),
      exam_type: String(row.exam_type || "").toUpperCase(),
      stage,
      consecutive_correct: consecutive,
      is_resolved: isResolved,
      next_review_at: nextReviewAt,
      is_due: isDue,
      updated_at: typeof row.updated_at === "string" ? row.updated_at : new Date().toISOString(),
      question: row.questions || row.question || null,
    };
  });

  const total = items.length;
  const due = items.filter((item) => item.is_due).length;
  const resolved = items.filter((item) => item.is_resolved).length;

  return NextResponse.json({
    success: true,
    items,
    stats: {
      total,
      due,
      resolved,
      in_progress: total - resolved,
    },
  });
}

async function handleGET(request: NextRequest, context: RouteContext) {
  try {
    const { id: sessionId } = await context.params;
    if (!sessionId) {
      return NextResponse.json(
        { success: false, items: [], stats: { total: 0, due: 0, resolved: 0, in_progress: 0 }, error: "Oturum ID gerekli." },
        { status: 400 }
      );
    }

    const userClient = createUserClient(request);
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { success: false, items: [], stats: { total: 0, due: 0, resolved: 0, in_progress: 0 }, error: "Yetkisiz erişim." },
        { status: 401 }
      );
    }

    const { data: rawNotebook, error: fetchError } = await userClient
      .from("error_notebook")
      .select("id, user_id, question_id, exam_type, stage, consecutive_correct, is_resolved, next_review_at, updated_at, questions(id, subject, text, options)")
      .eq("user_id", user.id)
      .order("next_review_at", { ascending: true });

    if (fetchError) {
      console.error("Notebook join fetch error, falling back:", fetchError);
      const { data: fallbackNotebook } = await userClient
        .from("error_notebook")
        .select("*")
        .eq("user_id", user.id)
        .order("next_review_at", { ascending: true });

      return buildSafeNotebookResponse(fallbackNotebook || []);
    }

    return buildSafeNotebookResponse(rawNotebook || []);
  } catch (error) {
    console.error("GET Notebook API error:", error);
    return NextResponse.json(
      { success: false, items: [], stats: { total: 0, due: 0, resolved: 0, in_progress: 0 }, error: "Hata defteri yüklenemedi." },
      { status: 500 }
    );
  }
}

function methodNotAllowed() {
  return NextResponse.json(
    { error: "Hata defteri değişiklikleri yalnız sunucu-otoriteli cevap akışları üzerinden yapılabilir." },
    { status: 405, headers: { Allow: "GET" } }
  );
}

async function handlePOST() {
  return methodNotAllowed();
}

async function handlePATCH() {
  return methodNotAllowed();
}

async function handlePUT() {
  return methodNotAllowed();
}

export const GET = withSupabaseCookies(handleGET);

export const POST = withSupabaseCookies(handlePOST);

export const PATCH = withSupabaseCookies(handlePATCH);

export const PUT = withSupabaseCookies(handlePUT);
