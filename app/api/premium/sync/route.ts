import { enforceApiRateLimit } from "@/lib/server/api-rate-limit";
import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { createAdminClient } from "@/lib/server/commerce";

interface GrantResult {
  grants_created?: number;
  credits_added?: number;
  new_balance?: number;
}

interface ApiResponse {
  success: boolean;
  isPremium?: boolean;
  grantsCreated?: number;
  creditsAdded?: number;
  newBalance?: number | null;
  error?: string;
}

async function handlePOST() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error("Supabase ortam değişkenleri eksik.");
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Sunucu yapılandırma hatası." },
        { status: 500 }
      );
    }

    const supabase = createServerClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        cookies: createRouteHandlerCookies(),
      }
    );

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Oturum açmanız gerekiyor." },
        { status: 401 }
      );
    }

    const rateLimitResponse = await enforceApiRateLimit(user.id, "premium_sync");
    if (rateLimitResponse) return rateLimitResponse;

    const admin = createAdminClient();

    const { data: grantResult, error: grantError } = await admin.rpc(
      "grant_due_premium_credits",
      { p_user_id: user.id }
    );

    if (grantError) {
      console.error("Premium aylık kredi hakediş RPC hatası:", grantError);
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Premium kredi hakedişleri güncellenemedi." },
        { status: 500 }
      );
    }

    const { data: isPremium, error: refreshError } = await admin.rpc(
      "refresh_user_premium",
      { p_user_id: user.id }
    );

    if (refreshError) {
      console.error("Premium senkronizasyon RPC hatası:", refreshError);
      return NextResponse.json<ApiResponse>(
        { success: false, error: "Premium durumu güncellenemedi." },
        { status: 500 }
      );
    }

    const grant = (grantResult ?? {}) as GrantResult;

    const grantsCreated = Math.max(0, Number(grant.grants_created ?? 0));
    const creditsAdded = Math.max(0, Number(grant.credits_added ?? 0));
    const parsedBalance = Number(grant.new_balance);
    const newBalance = Number.isFinite(parsedBalance) ? parsedBalance : null;

    return NextResponse.json<ApiResponse>(
      {
        success: true,
        isPremium: Boolean(isPremium),
        grantsCreated,
        creditsAdded,
        newBalance,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("Premium senkronizasyon API hatası:", error);
    return NextResponse.json<ApiResponse>(
      { success: false, error: "Sunucu hatası oluştu." },
      { status: 500 }
    );
  }
}
export const POST = withSupabaseCookies(handlePOST);
