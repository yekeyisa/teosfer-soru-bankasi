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

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const pathname = request.nextUrl.pathname;
  const isProtectedRoute =
    pathname.startsWith("/panel") || pathname.startsWith("/admin");
  const production = process.env.NODE_ENV === "production";

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (production && isProtectedRoute) {
      console.error("Protected route proxy Supabase yapılandırması eksik.");
      return protectedRouteUnavailable();
    }

    return response;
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

          setAll(cookiesToSet) {
            cookiesToSet.forEach(
              ({ name, value }) => {
                request.cookies.set(
                  name,
                  value
                );
              }
            );

            response = NextResponse.next({
              request,
            });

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
    // PANEL OTURUM KONTROLÜ
    // ==================================================

    if (pathname.startsWith("/panel")) {
      if (!userId) {
        const redirectUrl =
          request.nextUrl.clone();

        redirectUrl.pathname = "/sign-in";

        redirectUrl.searchParams.set(
          "redirectedFrom",
          pathname
        );

        return NextResponse.redirect(
          redirectUrl
        );
      }
    }

    // ==================================================
    // ADMIN KONTROLÜ
    // ==================================================

    if (pathname.startsWith("/admin")) {
      if (!userId) {
        const redirectUrl =
          request.nextUrl.clone();

        redirectUrl.pathname = "/sign-in";

        redirectUrl.searchParams.set(
          "redirectedFrom",
          pathname
        );

        return NextResponse.redirect(
          redirectUrl
        );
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

        return NextResponse.redirect(
          redirectUrl
        );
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

        return NextResponse.redirect(
          redirectUrl
        );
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
      const redirectUrl =
        request.nextUrl.clone();

      redirectUrl.pathname = "/panel";

      return NextResponse.redirect(
        redirectUrl
      );
    }
  } catch (error) {
    console.error(
      "Proxy execution error:",
      error
    );

    if (production && isProtectedRoute) {
      return protectedRouteUnavailable();
    }

    return response;
  }

  return response;
}

export const config = {
  matcher: [
    "/panel/:path*",
    "/admin/:path*",
    "/duello/:path*",
    "/sign-in",
    "/sign-up",
  ],
};
