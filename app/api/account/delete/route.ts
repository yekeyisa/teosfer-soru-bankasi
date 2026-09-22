import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { createAdminClient, requireServerConfig } from "@/lib/server/commerce";
import { deleteRevenueCatCustomer } from "@/lib/server/revenuecat-admin";

const AVATAR_BUCKET = "avatars";

function isMissingAvatarBucketError(error: unknown) {
  const message = String(
    (error as { message?: string } | null)?.message ?? ""
  ).toLocaleLowerCase("en-US");

  const statusCode = Number(
    (error as { statusCode?: number | string } | null)?.statusCode ?? NaN
  );

  return (
    statusCode === 404 ||
    message.includes("bucket not found") ||
    message.includes("not found")
  );
}

async function deleteAllUserAvatars(
  admin: ReturnType<typeof createAdminClient>,
  userId: string
) {
  for (let pass = 0; pass < 50; pass += 1) {
    const { data, error } = await admin.storage
      .from(AVATAR_BUCKET)
      .list(userId, {
        limit: 100,
        offset: 0,
        sortBy: {
          column: "name",
          order: "asc",
        },
      });

    if (error) {
      if (isMissingAvatarBucketError(error)) {
        return;
      }

      throw error;
    }

    const objectPaths = (data ?? [])
      .filter((item) => Boolean(item.id) && Boolean(item.name))
      .map((item) => `${userId}/${item.name}`);

    if (objectPaths.length === 0) {
      return;
    }

    const { error: removeError } = await admin.storage
      .from(AVATAR_BUCKET)
      .remove(objectPaths);

    if (removeError) {
      throw removeError;
    }

    if (objectPaths.length < 100) {
      return;
    }
  }

  throw new Error("Avatar klasörü güvenli sınırlar içinde temizlenemedi.");
}

function sameProductionOrigin(request: NextRequest) {
  if (process.env.NODE_ENV !== "production") return true;

  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const origin = request.headers.get("origin")?.trim();
  if (!configured || !origin) return false;

  try {
    return new URL(origin).origin === new URL(configured).origin;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!sameProductionOrigin(request)) {
      return NextResponse.json(
        { error: "Geçersiz istek kaynağı." },
        { status: 403 }
      );
    }

    const { supabaseUrl } = requireServerConfig();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if (!anonKey) {
      return NextResponse.json(
        { error: "Sunucu yapılandırması eksik." },
        { status: 503 }
      );
    }

    const userClient = createServerClient(supabaseUrl, anonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: () => {},
      },
    });

    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Hesap silme işlemi için yeniden giriş yapmalısınız." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const confirmation =
      typeof body?.confirmation === "string" ? body.confirmation.trim() : "";
    const subscriptionAcknowledged = body?.subscription_acknowledged === true;
    const userEmail = user.email?.trim() || "";

    if (!userEmail || confirmation.toLocaleLowerCase("tr-TR") !== userEmail.toLocaleLowerCase("tr-TR")) {
      return NextResponse.json(
        { error: "Hesap e-posta adresi doğrulanamadı." },
        { status: 400 }
      );
    }

    if (!subscriptionAcknowledged) {
      return NextResponse.json(
        {
          error:
            "Aktif mağaza aboneliğinin hesap silmeyle otomatik iptal olmayabileceğini onaylamalısınız.",
        },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Account deletion profile lookup failed:", profileError);
      return NextResponse.json(
        { error: "Hesap silme işlemi şu anda tamamlanamadı." },
        { status: 500 }
      );
    }

    if (String(profile?.role || "").trim().toLowerCase() === "admin") {
      return NextResponse.json(
        { error: "Yönetici hesapları destek üzerinden kapatılmalıdır." },
        { status: 403 }
      );
    }

    await deleteRevenueCatCustomer(user.id);

    try {
      await deleteAllUserAvatars(admin, user.id);
    } catch (avatarCleanupError) {
      console.error(
        "Account deletion avatar cleanup failed:",
        avatarCleanupError
      );

      return NextResponse.json(
        {
          error:
            "Profil fotoğrafı güvenli biçimde temizlenemediği için hesap silme işlemi tamamlanamadı.",
        },
        { status: 500 }
      );
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) {
      console.error("Account deletion failed:", deleteError);
      return NextResponse.json(
        { error: "Hesap silme işlemi tamamlanamadı. Lütfen destek ile iletişime geçin." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: true },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Account deletion API error:", error);
    return NextResponse.json(
      { error: "Hesap silme işlemi tamamlanamadı." },
      { status: 500 }
    );
  }
}
