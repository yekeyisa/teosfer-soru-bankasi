import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type TimeAction = "resume" | "checkpoint" | "pause";

type TimeRequestBody = {
  action?: unknown;
};

type TimeRpcResult = {
  success?: boolean;
  noop?: boolean;
  session_id?: string;
  status?: string;
  added_seconds?: number;
  time_spent_seconds?: number;
  active_started_at?: string | null;
  server_now?: string;
  discarded_stale_segment?: boolean;
  replaced_previous_active_segment?: boolean;
  [key: string]: unknown;
};

function createSupabaseFromRequest(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment değişkenleri bulunamadı.");
  }

  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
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

function normalizeAction(value: unknown): TimeAction | null {
  if (
    value === "resume" ||
    value === "checkpoint" ||
    value === "pause"
  ) {
    return value;
  }

  return null;
}

function rpcNameForAction(action: TimeAction) {
  switch (action) {
    case "resume":
      return "resume_test_session_time";

    case "checkpoint":
      return "checkpoint_test_session_time";

    case "pause":
      return "pause_test_session_time";
  }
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
        {
          error:
            "Yetkisiz erişim. Oturum geçersiz veya bulunamadı.",
        },
        {
          status: 401,
          headers: {
            "Cache-Control": "no-store, max-age=0",
          },
        }
      );
    }

    const { id: sessionId } = await context.params;

    if (
      !sessionId ||
      typeof sessionId !== "string" ||
      sessionId.trim() === ""
    ) {
      return NextResponse.json(
        {
          error:
            "Geçersiz Test Oturum Kimliği (Session ID).",
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store, max-age=0",
          },
        }
      );
    }

    let body: TimeRequestBody;

    try {
      body = (await request.json()) as TimeRequestBody;
    } catch {
      return NextResponse.json(
        {
          error: "Geçersiz istek gövdesi.",
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store, max-age=0",
          },
        }
      );
    }

    const action = normalizeAction(body.action);

    if (!action) {
      return NextResponse.json(
        {
          error:
            "Geçersiz süre işlemi. Beklenen: resume, checkpoint veya pause.",
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store, max-age=0",
          },
        }
      );
    }

    /*
     * Session sahipliği ve status doğrulaması RPC içinde de
     * auth.uid() üzerinden server-authoritative olarak yapılır.
     *
     * Buradaki auth kontrolü API sınırında erken reddetme sağlar;
     * güvenlik otoritesi yine PostgreSQL RPC katmanıdır.
     */
    const rpcName = rpcNameForAction(action);

    const { data, error: rpcError } = await supabase.rpc(
      rpcName,
      {
        p_session_id: sessionId,
      }
    );

    if (rpcError) {
      console.error(
        `${rpcName} error:`,
        rpcError
      );

      return NextResponse.json(
        {
          error:
            rpcError.message ||
            "Test süresi güncellenirken bir hata oluştu.",
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store, max-age=0",
          },
        }
      );
    }

    const result =
      data && typeof data === "object" && !Array.isArray(data)
        ? (data as TimeRpcResult)
        : null;

    return NextResponse.json(
      {
        success: true,
        action,
        result,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error(
      "POST /api/test-sessions/[id]/time error:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Test süresi güncellenirken beklenmeyen bir sunucu hatası oluştu.",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }
}
export const POST = withSupabaseCookies(handlePOST, { allowBearerAuth: true });
