import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const APP_CUSTOM_SCHEME = "com.teosfer.app://auth/recovery";
const RECOVERY_DESTINATION = "/update-password";
const RESET_FALLBACK_PATH = "/reset-password";

export const dynamic = "force-dynamic";

type PendingCookie = {
  name: string;
  value: string;
  options: CookieOptions;
};

function redirectNoStore(
  target: string | URL,
  status: 303 | 307 = 303,
  cookiesToApply: PendingCookie[] = []
) {
  const response = NextResponse.redirect(target, status);
  response.headers.set("Cache-Control", "private, no-store");

  for (const { name, value, options } of cookiesToApply) {
    response.cookies.set(name, value, options);
  }

  return response;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const tokenHash = searchParams.get("token_hash")?.trim() ?? "";
  const code = searchParams.get("code")?.trim() ?? "";
  const type = searchParams.get("type")?.trim() ?? "";
  const platform = searchParams.get("platform")?.trim().toLowerCase() ?? "";

  const userAgent = request.headers.get("user-agent") ?? "";
  const requestedWith =
    request.headers.get("x-requested-with")?.trim().toLowerCase() ?? "";
  const isAndroidUserAgent = /android/i.test(userAgent);

  const shouldOpenNativeApp =
    platform === "native" ||
    platform === "app" ||
    requestedWith === "com.teosfer.app" ||
    (platform === "android" && isAndroidUserAgent);

  if (shouldOpenNativeApp) {
    const appUrl = new URL(APP_CUSTOM_SCHEME);
    if (tokenHash) appUrl.searchParams.set("token_hash", tokenHash);
    if (code) appUrl.searchParams.set("code", code);
    appUrl.searchParams.set("type", type || "recovery");

    return redirectNoStore(appUrl.toString(), 307);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    const unavailableUrl = new URL(RESET_FALLBACK_PATH, request.nextUrl.origin);
    unavailableUrl.searchParams.set("error", "recovery_unavailable");
    return redirectNoStore(unavailableUrl, 303);
  }

  const pendingCookies: PendingCookie[] = [];

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const cookie of cookiesToSet) {
            request.cookies.set(cookie.name, cookie.value);
            pendingCookies.push(cookie);
          }
        },
      },
    });

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        throw error;
      }
    } else if (tokenHash && type === "recovery") {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "recovery",
      });
      if (error) {
        throw error;
      }
    } else {
      const invalidUrl = new URL(RESET_FALLBACK_PATH, request.nextUrl.origin);
      invalidUrl.searchParams.set("error", "recovery_invalid");
      return redirectNoStore(invalidUrl, 303);
    }

    const destinationUrl = new URL(
      RECOVERY_DESTINATION,
      request.nextUrl.origin
    );
    return redirectNoStore(destinationUrl, 303, pendingCookies);
  } catch (error) {
    console.error("Web şifre yenileme oturumu doğrulanamadı:", error);
    const invalidUrl = new URL(RESET_FALLBACK_PATH, request.nextUrl.origin);
    invalidUrl.searchParams.set("error", "recovery_invalid");
    return redirectNoStore(invalidUrl, 303);
  }
}
