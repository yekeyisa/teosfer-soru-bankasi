import { createServerClient } from "@supabase/ssr";
import {
  NextResponse,
  type NextRequest,
} from "next/server";

function protectedRouteUnavailable() {
  return new NextResponse("Service unavailable", {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}

function sanitizeInternalRedirect(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return null;
  }

  try {
    const parsed = new URL(trimmed, "https://teosfer.local");
    if (parsed.origin !== "https://teosfer.local") {
      return null;
    }

    const path = parsed.pathname;
    if (
      path === "/sign-in" ||
      path === "/sign-up" ||
      path === "/reset-password" ||
      path === "/update-password" ||
      path.startsWith("/auth/")
    ) {
      return null;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const authHeaders = new Map<string, string>();
  const finishResponse = (target: NextResponse) => {
    if (target !== response) {
      for (const cookie of response.cookies.getAll()) {
        target.cookies.set(cookie);
      }
    }
    for (const [name, value] of authHeaders) {
      target.headers.set(name, value);
    }
    return target;
  };

  const pathname = request.nextUrl.pathname;
  const isProtectedRoute =
    pathname.startsWith("/panel") ||
    pathname.startsWith("/duello") ||
    pathname.startsWith("/admin");
  const production = process.env.NODE_ENV === "production";

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (production && isProtectedRoute) {
      console.error("Protected route proxy Supabase yapılandırması eksik.");
      return finishResponse(protectedRouteUnavailable());
    }

    return finishResponse(response);
  }

  try {
    const supabase = createServerClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },

          setAll(cookiesToSet, cacheHeaders) {
            cookiesToSet.forEach(
              ({ name, value }) => {
                request.cookies.set(
                  name,
                  value
                );
              }
            );

            const previousCookies = response.cookies.getAll();
            response = NextResponse.next({
              request,
            });

            for (const cookie of previousCookies) {
              response.cookies.set(cookie);
            }
            for (const [name, value] of Object.entries(cacheHeaders ?? {})) {
              authHeaders.set(name, value);
            }
            if (cookiesToSet.length > 0) {
              authHeaders.set("Cache-Control", "private, no-cache, no-store, must-revalidate, max-age=0");
              authHeaders.set("Pragma", "no-cache");
              authHeaders.set("Expires", "0");
            }

            cookiesToSet.forEach(
              ({ name, value, options }) => {
                response.cookies.set(
                  name,
                  value,
                  options
                );
              }
            );
          },
        },
      }
    );

    const { data: claimsData } =
      await supabase.auth.getClaims();

    const userId =
      typeof claimsData?.claims?.sub === "string"
        ? claimsData.claims.sub
        : null;

    // ==================================================
    // PANEL VE DÜELLO OTURUM KONTROLÜ
    // ==================================================

    if (
      pathname.startsWith("/panel") ||
      pathname.startsWith("/duello")
    ) {
      if (!userId) {
        const redirectUrl =
          request.nextUrl.clone();

        const requestedTarget = `${pathname}${request.nextUrl.search}`;
        redirectUrl.pathname = "/sign-in";
        redirectUrl.search = "";
        redirectUrl.searchParams.set(
          "redirectedFrom",
          requestedTarget
        );

        return finishResponse(NextResponse.redirect(redirectUrl));
      }
    }

    // ==================================================
    // ADMIN KONTROLÜ
    // ==================================================

    if (pathname.startsWith("/admin")) {
      if (!userId) {
        const redirectUrl =
          request.nextUrl.clone();

        const requestedTarget = `${pathname}${request.nextUrl.search}`;
        redirectUrl.pathname = "/sign-in";
        redirectUrl.search = "";
        redirectUrl.searchParams.set(
          "redirectedFrom",
          requestedTarget
        );

        return finishResponse(NextResponse.redirect(redirectUrl));
      }

      /*
       * Teosfer'de admin rolü Supabase Auth metadata'sında
       * değil, public.profiles.role kolonunda tutuluyor.
       *
       * Bu sorgu yalnızca /admin isteklerinde çalışır.
       */
      const {
        data: profile,
        error: profileError,
      } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle();

      if (profileError) {
        console.error(
          "Admin profil kontrolü başarısız:",
          profileError
        );

        const redirectUrl =
          request.nextUrl.clone();

        redirectUrl.pathname = "/panel";
        redirectUrl.searchParams.set(
          "reason",
          "admin_profile_error"
        );

        return finishResponse(NextResponse.redirect(redirectUrl));
      }

      const userRole = String(
        profile?.role ?? ""
      )
        .trim()
        .toLowerCase();

      if (userRole !== "admin") {
        const redirectUrl =
          request.nextUrl.clone();

        redirectUrl.pathname = "/panel";
        redirectUrl.searchParams.set(
          "reason",
          "admin_required"
        );

        return finishResponse(NextResponse.redirect(redirectUrl));
      }
    }

    // ==================================================
    // GİRİŞ YAPMIŞ KULLANICIYI PANEL'E YÖNLENDİR
    // ==================================================

    if (
      userId &&
      (pathname === "/sign-in" ||
        pathname === "/sign-up")
    ) {
      const safeTarget = sanitizeInternalRedirect(
        request.nextUrl.searchParams.get("redirectedFrom")
      );
      const nonAdminSafeTarget =
        safeTarget && !safeTarget.startsWith("/admin")
          ? safeTarget
          : "/panel";

      return finishResponse(
        NextResponse.redirect(new URL(nonAdminSafeTarget, request.nextUrl.origin))
      );
    }
  } catch (error) {
    console.error(
      "Proxy execution error:",
      error
    );

    if (production && isProtectedRoute) {
      return finishResponse(protectedRouteUnavailable());
    }

    return finishResponse(response);
  }

  return finishResponse(response);
}

export const config = {
  matcher: [
    "/panel",
    "/panel/:path*",
    "/admin",
    "/admin/:path*",
    "/duello",
    "/duello/:path*",
    "/sign-in",
    "/sign-up",
  ],
};
