import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

function createSupabaseFromRequest(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment değişkenleri bulunamadı.");
  }

  const authHeader = request.headers.get("authorization");

  if (authHeader) {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        headers: {
          Authorization: authHeader,
        },
      },
    });
  }

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: createRouteHandlerCookies(),
  });
}

async function handleGET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;

    if (!sessionId) {
      return NextResponse.json(
        { error: "Session ID gerekli." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseFromRequest(request);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        {
          error:
            "Yetkisiz erişim. Oturum geçersiz veya bulunamadı.",
        },
        { status: 401 }
      );
    }

    const { data: session, error: sessionError } = await supabase
      .from("test_sessions")
      .select(`
        id,
        blueprint_id,
        template_id,
        exam_test_id,
        exam_type,
        session_type,
        session_date,
        status,
        started_at,
        expires_at,
        completed_at,
        correct_count,
        wrong_count,
        empty_count,
        net_score,
        score,
        time_spent_seconds,
        subject_id
      `)
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError) {
      console.error("Session query error:", sessionError);

      return NextResponse.json(
        { error: "Test oturumu alınamadı." },
        { status: 500 }
      );
    }

    if (!session) {
      return NextResponse.json(
        { error: "Test oturumu bulunamadı." },
        { status: 404 }
      );
    }

    let test:
      | {
          id: string;
          title: string | null;
          test_no: number | null;
          test_type: string | null;
          exam_type: string | null;
          subject_id: string | null;
          subject_name: string | null;
          category_id: string | null;
        }
      | null = null;

    if (session.exam_test_id) {
      const { data: examTest, error: examTestError } = await supabase
        .from("exam_tests")
        .select(`
          id,
          title,
          test_no,
          test_type,
          exam_type,
          subject_id,
          category_id
        `)
        .eq("id", session.exam_test_id)
        .maybeSingle();

      if (examTestError) {
        console.error(
          "Exam test metadata query error:",
          examTestError
        );

        return NextResponse.json(
          { error: "Test bilgileri alınamadı." },
          { status: 500 }
        );
      }

      if (examTest) {
        let subjectName: string | null = null;

        if (examTest.subject_id) {
          const { data: subject, error: subjectError } = await supabase
            .from("subjects")
            .select("name")
            .eq("id", examTest.subject_id)
            .maybeSingle();

          if (subjectError) {
            console.error(
              "Subject metadata query error:",
              subjectError
            );

            return NextResponse.json(
              { error: "Branş bilgisi alınamadı." },
              { status: 500 }
            );
          }

          subjectName = subject?.name ?? null;
        }

        test = {
          id: examTest.id,
          title: examTest.title ?? null,
          test_no:
            typeof examTest.test_no === "number"
              ? examTest.test_no
              : examTest.test_no
                ? Number(examTest.test_no)
                : null,
          test_type: examTest.test_type ?? null,
          exam_type: examTest.exam_type ?? null,
          subject_id: examTest.subject_id ?? null,
          subject_name: subjectName,
          category_id: examTest.category_id ?? null,
        };
      }
    }

    const { data: content, error: contentError } = await supabase.rpc(
      "get_test_session_content",
      {
        p_session_id: sessionId,
        p_question_id: null,
      }
    );

    if (contentError) {
      console.error(
        "Session snapshot content error:",
        contentError
      );

      return NextResponse.json(
        {
          error:
            contentError.message ||
            "Test soruları alınamadı.",
        },
        { status: 400 }
      );
    }

    const contentObject =
      content &&
      typeof content === "object" &&
      !Array.isArray(content)
        ? (content as { questions?: unknown })
        : null;

    const questions = Array.isArray(contentObject?.questions)
      ? contentObject.questions
      : [];

    return NextResponse.json({
      success: true,
      session,
      test,
      questions,
    });
  } catch (error) {
    console.error(
      "GET /api/test-sessions/[id] error:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Test oturumu alınırken sunucu hatası oluştu.",
      },
      { status: 500 }
    );
  }
}
export const GET = withSupabaseCookies(handleGET);
