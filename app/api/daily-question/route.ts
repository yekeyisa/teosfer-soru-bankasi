// app/api/daily-question/route.ts
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { getErrorDetails } from "@/lib/error-details";
import {
  createRouteHandlerCookies,
  withSupabaseCookies,
} from "@/lib/server/route-handler-cookies";

// Next.js sunucu önbelleğini tamamen devre dışı bırak:
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const VALID_EXAMS = new Set(["DKAB", "DHBT", "MBSTS"]);

function getDayRange(dayKey: string) {
  const start = new Date(`${dayKey}T00:00:00+03:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

function normalizeExam(value: unknown) {
  return String(value ?? "").trim().toUpperCase();
}

interface Daily10SetResult {
  day_date?: string;
  exam_type?: string;
  profile_exam_type?: string;
  scope_locked?: boolean;
  question_ids?: unknown[];
}

async function handleGET() {
  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: createRouteHandlerCookies(),
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Oturum açmanız gerekiyor." },
        { status: 401 }
      );
    }

    // The database is the sole authority for today's Istanbul-day scope and
    // persisted daily entitlement. No exam/user/date is accepted from the client.
    const { data: dailySetRaw, error: dailySetError } = await supabase.rpc(
      "get_or_create_daily_10_set"
    );

    if (dailySetError) {
      console.error("Günlük 10 atomik set hatası:", dailySetError);

      const message = String(dailySetError.message || "");
      const insufficient = message.includes("10 uygun aktif soru bulunmuyor");

      return NextResponse.json(
        {
          success: false,
          error: insufficient
            ? "Günlük 10 için yeterli uygun aktif soru bulunmuyor."
            : "Günlük ücretsiz erişim hazırlanamadı.",
        },
        { status: insufficient ? 404 : 500 }
      );
    }

    const dailySet = (dailySetRaw || {}) as Daily10SetResult;
    const dayKey = String(dailySet.day_date || "").trim();
    const examType = normalizeExam(dailySet.exam_type);
    const requestedExamType = normalizeExam(dailySet.profile_exam_type);
    const selectedIds = Array.isArray(dailySet.question_ids)
      ? dailySet.question_ids.map(String)
      : [];

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(dayKey) ||
      !VALID_EXAMS.has(examType) ||
      !VALID_EXAMS.has(requestedExamType) ||
      selectedIds.length !== 10 ||
      new Set(selectedIds).size !== 10
    ) {
      return NextResponse.json(
        { success: false, error: "Günlük soru seti geçersiz." },
        { status: 500 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { success: false, error: "Sunucu yapılandırması eksik." },
        { status: 500 }
      );
    }

    // Question content and progress are returned by this trusted server route;
    // the service-role key is never exposed to the client bundle.
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { start, end } = getDayRange(dayKey);

    const [questionResult, performanceResult] = await Promise.all([
      admin
        .from("questions")
        .select("id, subject, text, options")
        .in("id", selectedIds),

      admin
        .from("user_performance")
        .select("question_id, is_correct")
        .eq("user_id", user.id)
        .in("source_type", ["daily_10", "daily_plan"])
        .gte("created_at", start)
        .lt("created_at", end)
        .in("question_id", selectedIds)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }),
    ]);

    const { data: questionRows, error: questionError } = questionResult;
    const { data: performanceRows, error: performanceError } = performanceResult;

    if (questionError || !questionRows) {
      console.error("Günlük 10 soru yükleme hatası:", questionError);

      return NextResponse.json(
        { success: false, error: "Günlük sorular yüklenemedi." },
        { status: 500 }
      );
    }

    if (performanceError) {
      console.error("Günlük 10 ilerleme hatası:", performanceError);

      return NextResponse.json(
        { success: false, error: "Günlük ilerleme yüklenemedi." },
        { status: 500 }
      );
    }

    const questionMap = new Map(
      questionRows.map((question) => [String(question.id), question])
    );

    const questions = selectedIds
      .map((id) => questionMap.get(id))
      .filter(Boolean);

    if (questions.length !== 10) {
      return NextResponse.json(
        { success: false, error: "Günlük soru seti eksik oluşturuldu." },
        { status: 500 }
      );
    }

    const answeredIds = Array.from(
      new Set((performanceRows || []).map((row) => String(row.question_id)))
    );

    // Preserve the first answer even for historical duplicate performance rows.
    const firstAnswers = new Map<string, boolean>();
    for (const row of performanceRows || []) {
      const id = String(row.question_id);
      if (!firstAnswers.has(id)) firstAnswers.set(id, row.is_correct === true);
    }
    const correctIds = new Set(
      [...firstAnswers].filter(([, correct]) => correct).map(([id]) => id)
    );

    return NextResponse.json(
      {
        success: true,
        dayDate: dayKey,
        userId: user.id,
        examType,
        requestedExamType,
        scopeLocked:
          dailySet.scope_locked === true || examType !== requestedExamType,
        questions,
        progress: {
          solvedCount: answeredIds.length,
          total: 10,
          correctCount: correctIds.size,
          completed: answeredIds.length >= 10,
          answeredQuestionIds: answeredIds,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      }
    );
  } catch (errorValue: unknown) {
    const error = getErrorDetails(errorValue);
    console.error("Günlük 10 GET hatası:", error);

    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Sunucu hatası oluştu.",
      },
      { status: 500 }
    );
  }
}

export const GET = withSupabaseCookies(handleGET);