import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

import {
  createAdminClient,
  requireServerConfig,
} from "@/lib/server/commerce";

const AVATAR_BUCKET = "avatars";
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const UUID_FILE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/i;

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

function isOwnedAvatarPath(objectPath: string, userId: string) {
  const parts = objectPath.split("/");
  return (
    parts.length === 2 &&
    parts[0] === userId &&
    UUID_FILE_RE.test(parts[1] || "")
  );
}

function ascii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.slice(start, end));
}

function readWebpDimensions(bytes: Uint8Array) {
  if (
    bytes.length < 30 ||
    ascii(bytes, 0, 4) !== "RIFF" ||
    ascii(bytes, 8, 12) !== "WEBP"
  ) {
    return null;
  }

  const chunkType = ascii(bytes, 12, 16);

  if (chunkType === "VP8X") {
    const width =
      1 +
      bytes[24] +
      (bytes[25] << 8) +
      (bytes[26] << 16);
    const height =
      1 +
      bytes[27] +
      (bytes[28] << 8) +
      (bytes[29] << 16);

    return { width, height };
  }

  if (chunkType === "VP8L") {
    if (bytes[20] !== 0x2f) return null;

    const b1 = bytes[21];
    const b2 = bytes[22];
    const b3 = bytes[23];
    const b4 = bytes[24];

    const width = 1 + (b1 | ((b2 & 0x3f) << 8));
    const height =
      1 +
      ((b2 >> 6) |
        (b3 << 2) |
        ((b4 & 0x0f) << 10));

    return { width, height };
  }

  if (chunkType === "VP8 ") {
    if (
      bytes[23] !== 0x9d ||
      bytes[24] !== 0x01 ||
      bytes[25] !== 0x2a
    ) {
      return null;
    }

    const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
    const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;

    return { width, height };
  }

  return null;
}

async function getAuthenticatedUser() {
  const { supabaseUrl } = requireServerConfig();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!anonKey) {
    throw new Error("Supabase istemci yapılandırması eksik.");
  }

  const userClient = createServerClient(supabaseUrl, anonKey, {
    cookies: createRouteHandlerCookies(),
  });

  const {
    data: { user },
    error,
  } = await userClient.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
}

async function verifyAvatarObject(
  admin: ReturnType<typeof createAdminClient>,
  objectPath: string
) {
  const { data, error } = await admin.storage
    .from(AVATAR_BUCKET)
    .download(objectPath);

  if (error || !data) {
    return {
      ok: false as const,
      error: "Yüklenen profil fotoğrafı bulunamadı.",
    };
  }

  if (data.size <= 0 || data.size > MAX_AVATAR_BYTES) {
    return {
      ok: false as const,
      error: "Profil fotoğrafı boyutu geçersiz.",
    };
  }

  const bytes = new Uint8Array(await data.arrayBuffer());
  const dimensions = readWebpDimensions(bytes);

  if (
    !dimensions ||
    dimensions.width !== 512 ||
    dimensions.height !== 512
  ) {
    return {
      ok: false as const,
      error: "Profil fotoğrafı 512x512 WebP biçiminde olmalıdır.",
    };
  }

  return { ok: true as const };
}

async function cleanupOwnedAvatarObjects(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  keepObjectPath: string | null = null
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
      throw error;
    }

    const objectPaths = (data ?? [])
      .filter(
        (item) =>
          Boolean(item.id) &&
          Boolean(item.name) &&
          UUID_FILE_RE.test(item.name)
      )
      .map((item) => `${userId}/${item.name}`);

    const removablePaths = objectPaths.filter(
      (path) => path !== keepObjectPath
    );

    if (removablePaths.length === 0) {
      return;
    }

    const { error: removeError } = await admin.storage
      .from(AVATAR_BUCKET)
      .remove(removablePaths);

    if (removeError) {
      throw removeError;
    }

    if (objectPaths.length < 100) {
      return;
    }
  }

  throw new Error(
    "Avatar klasörü güvenli sınırlar içinde temizlenemedi."
  );
}

function noStoreJson(
  body: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

async function handlePOST(request: NextRequest) {
  let uploadedObjectPath: string | null = null;

  try {
    if (!sameProductionOrigin(request)) {
      return noStoreJson({ error: "Geçersiz istek kaynağı." }, 403);
    }

    const user = await getAuthenticatedUser();
    if (!user) {
      return noStoreJson(
        {
          error:
            "Profil fotoğrafını değiştirmek için giriş yapmalısınız.",
        },
        401
      );
    }

    const body = await request.json().catch(() => null);
    const objectPath =
      typeof body?.object_path === "string"
        ? body.object_path.trim()
        : "";

    if (!isOwnedAvatarPath(objectPath, user.id)) {
      return noStoreJson(
        { error: "Geçersiz profil fotoğrafı yolu." },
        400
      );
    }

    uploadedObjectPath = objectPath;

    const admin = createAdminClient();
    const verified = await verifyAvatarObject(admin, objectPath);

    if (!verified.ok) {
      await admin.storage
        .from(AVATAR_BUCKET)
        .remove([objectPath]);

      return noStoreJson({ error: verified.error }, 400);
    }

    const {
      data: { publicUrl },
    } = admin.storage
      .from(AVATAR_BUCKET)
      .getPublicUrl(objectPath);

    /*
     * Kritik:
     * Eski sürüm burada önce profiles.avatar_url alanını SELECT ediyordu.
     * Avatarın aktifleşmesi için bu okuma gerekli değildir ve runtime'da
     * "Profil bilgisi doğrulanamadı" 500 hatasına neden olabiliyordu.
     *
     * Server-authoritative güncelleme doğrudan yapılır. Etkilenen satır
     * sayısı exact count ile doğrulanır; client avatar_url yazamaz.
     */
    const {
      error: updateError,
      count: updatedCount,
    } = await admin
      .from("profiles")
      .update(
        {
          avatar_url: publicUrl,
          updated_at: new Date().toISOString(),
        },
        {
          count: "exact",
        }
      )
      .eq("id", user.id);

    if (updateError || updatedCount !== 1) {
      await admin.storage
        .from(AVATAR_BUCKET)
        .remove([objectPath]);

      console.error(
        "Avatar profile update failed:",
        updateError ?? {
          message: "Profile row was not updated exactly once.",
          updatedCount,
        }
      );

      return noStoreJson(
        { error: "Profil fotoğrafı kaydedilemedi." },
        500
      );
    }

    /*
     * Yeni avatar DB'de aktif olduktan sonra kullanıcının klasöründeki
     * eski versioned avatarları temizle. Cleanup başarısız olursa aktif
     * avatarı geri alma; yalnız orphan dosya kalabilir.
     */
    try {
      await cleanupOwnedAvatarObjects(
        admin,
        user.id,
        objectPath
      );
    } catch (cleanupError) {
      console.warn(
        "Previous avatar cleanup failed:",
        cleanupError
      );
    }

    uploadedObjectPath = null;

    return noStoreJson({
      success: true,
      avatar_url: publicUrl,
    });
  } catch (error) {
    console.error("Avatar update API error:", error);

    if (uploadedObjectPath) {
      try {
        const admin = createAdminClient();
        await admin.storage
          .from(AVATAR_BUCKET)
          .remove([uploadedObjectPath]);
      } catch {
        // Best-effort cleanup only.
      }
    }

    return noStoreJson(
      { error: "Profil fotoğrafı güncellenemedi." },
      500
    );
  }
}

async function handleDELETE(request: NextRequest) {
  try {
    if (!sameProductionOrigin(request)) {
      return noStoreJson({ error: "Geçersiz istek kaynağı." }, 403);
    }

    const user = await getAuthenticatedUser();
    if (!user) {
      return noStoreJson(
        {
          error:
            "Profil fotoğrafını kaldırmak için giriş yapmalısınız.",
        },
        401
      );
    }

    const admin = createAdminClient();

    /*
     * Önce DB'deki referansı kaldır. Böylece Storage cleanup başarısız
     * olsa bile kullanıcı kırık avatar URL'siyle kalmaz.
     */
    const {
      error: updateError,
      count: updatedCount,
    } = await admin
      .from("profiles")
      .update(
        {
          avatar_url: null,
          updated_at: new Date().toISOString(),
        },
        {
          count: "exact",
        }
      )
      .eq("id", user.id);

    if (updateError || updatedCount !== 1) {
      console.error(
        "Avatar remove profile update failed:",
        updateError ?? {
          message: "Profile row was not updated exactly once.",
          updatedCount,
        }
      );

      return noStoreJson(
        { error: "Profil fotoğrafı kaldırılamadı." },
        500
      );
    }

    /*
     * Versioned avatar modeli kullandığımız için yalnız son dosyayı değil,
     * kullanıcının avatar klasöründeki bütün geçerli avatar nesnelerini
     * temizle. DB zaten null olduğu için cleanup hatası kullanıcı
     * deneyimini bozmaz; yalnız orphan storage nesnesi bırakabilir.
     */
    try {
      await cleanupOwnedAvatarObjects(
        admin,
        user.id,
        null
      );
    } catch (cleanupError) {
      console.warn(
        "Removed avatar cleanup failed:",
        cleanupError
      );
    }

    return noStoreJson({ success: true });
  } catch (error) {
    console.error("Avatar remove API error:", error);

    return noStoreJson(
      { error: "Profil fotoğrafı kaldırılamadı." },
      500
    );
  }
}

export const POST = withSupabaseCookies(handlePOST);

export const DELETE = withSupabaseCookies(handleDELETE);
