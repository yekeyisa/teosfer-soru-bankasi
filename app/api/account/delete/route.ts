import { createRouteHandlerCookies, withSupabaseCookies } from "@/lib/server/route-handler-cookies";
import {
  NextRequest,
  NextResponse,
} from "next/server";
import {
  createServerClient,
} from "@supabase/ssr";

import {
  createAdminClient,
  requireServerConfig,
} from "@/lib/server/commerce";
import {
  deleteRevenueCatCustomer,
} from "@/lib/server/revenuecat-admin";

const AVATAR_BUCKET =
  "avatars";

const EXTERNAL_CLEANUP_PROVIDER =
  "revenuecat";

function isMissingAvatarBucketError(
  error: unknown
) {
  const message =
    String(
      (
        error as
          | {
              message?: string;
            }
          | null
      )?.message ??
        ""
    ).toLocaleLowerCase(
      "en-US"
    );

  const statusCode =
    Number(
      (
        error as
          | {
              statusCode?:
                | number
                | string;
            }
          | null
      )?.statusCode ??
        Number.NaN
    );

  return (
    statusCode === 404 ||
    message.includes(
      "bucket not found"
    ) ||
    message.includes(
      "not found"
    )
  );
}

async function deleteAllUserAvatars(
  admin: ReturnType<
    typeof createAdminClient
  >,
  userId: string
) {
  for (
    let pass = 0;
    pass < 50;
    pass += 1
  ) {
    const {
      data,
      error,
    } =
      await admin.storage
        .from(
          AVATAR_BUCKET
        )
        .list(
          userId,
          {
            limit: 100,
            offset: 0,

            sortBy: {
              column:
                "name",

              order:
                "asc",
            },
          }
        );

    if (error) {
      if (
        isMissingAvatarBucketError(
          error
        )
      ) {
        return;
      }

      throw error;
    }

    const objectPaths =
      (
        data ??
        []
      )
        .filter(
          (
            item
          ) =>
            Boolean(
              item.id
            ) &&
            Boolean(
              item.name
            )
        )
        .map(
          (
            item
          ) =>
            `${userId}/${item.name}`
        );

    if (
      objectPaths.length ===
      0
    ) {
      return;
    }

    const {
      error:
        removeError,
    } =
      await admin.storage
        .from(
          AVATAR_BUCKET
        )
        .remove(
          objectPaths
        );

    if (
      removeError
    ) {
      throw removeError;
    }

    if (
      objectPaths.length <
      100
    ) {
      return;
    }
  }

  throw new Error(
    "Avatar klasörü güvenli sınırlar içinde temizlenemedi."
  );
}

function sameProductionOrigin(
  request: NextRequest
) {
  if (
    process.env
      .NODE_ENV !==
    "production"
  ) {
    return true;
  }

  const configured =
    process.env
      .NEXT_PUBLIC_APP_URL
      ?.trim();

  const origin =
    request.headers
      .get(
        "origin"
      )
      ?.trim();

  if (
    !configured ||
    !origin
  ) {
    return false;
  }

  try {
    return (
      new URL(
        origin
      ).origin ===
      new URL(
        configured
      ).origin
    );
  } catch {
    return false;
  }
}

function normalizeErrorMessage(
  error: unknown
) {
  const message =
    error instanceof Error
      ? error.message
      : String(
          (
            error as
              | {
                  message?: string;
                }
              | null
          )?.message ??
            "Bilinmeyen hata"
        );

  return message
    .trim()
    .slice(
      0,
      2000
    );
}

async function createExternalCleanupJob(
  admin: ReturnType<
    typeof createAdminClient
  >,
  userId: string
) {
  const now =
    new Date()
      .toISOString();

  const {
    error,
  } =
    await admin
      .from(
        "account_deletion_external_cleanup_jobs"
      )
      .upsert(
        {
          provider:
            EXTERNAL_CLEANUP_PROVIDER,

          app_user_id:
            userId,

          status:
            "prepared",

          attempt_count:
            0,

          last_error:
            null,

          updated_at:
            now,
        },
        {
          onConflict:
            "provider,app_user_id",
        }
      );

  if (
    error
  ) {
    throw new Error(
      error.message ||
        "Üçüncü taraf silme kaydı oluşturulamadı."
    );
  }
}

async function markExternalCleanupPending(
  admin: ReturnType<
    typeof createAdminClient
  >,
  userId: string,
  error: unknown
) {
  const {
    error:
      updateError,
  } =
    await admin
      .from(
        "account_deletion_external_cleanup_jobs"
      )
      .update({
        status:
          "pending",

        attempt_count:
          1,

        last_error:
          normalizeErrorMessage(
            error
          ),

        updated_at:
          new Date()
            .toISOString(),
      })
      .eq(
        "provider",
        EXTERNAL_CLEANUP_PROVIDER
      )
      .eq(
        "app_user_id",
        userId
      );

  if (
    updateError
  ) {
    console.error(
      "Account deletion external cleanup queue update failed:",
      updateError
    );
  }
}

async function armExternalCleanupJob(
  admin: ReturnType<
    typeof createAdminClient
  >,
  userId: string
) {
  const {
    error,
  } =
    await admin
      .from(
        "account_deletion_external_cleanup_jobs"
      )
      .update({
        status:
          "pending",

        updated_at:
          new Date()
            .toISOString(),
      })
      .eq(
        "provider",
        EXTERNAL_CLEANUP_PROVIDER
      )
      .eq(
        "app_user_id",
        userId
      );

  if (
    error
  ) {
    throw new Error(
      error.message ||
        "Üçüncü taraf silme kaydı etkinleştirilemedi."
    );
  }
}

async function removeExternalCleanupJob(
  admin: ReturnType<
    typeof createAdminClient
  >,
  userId: string
) {
  const {
    error,
  } =
    await admin
      .from(
        "account_deletion_external_cleanup_jobs"
      )
      .delete()
      .eq(
        "provider",
        EXTERNAL_CLEANUP_PROVIDER
      )
      .eq(
        "app_user_id",
        userId
      );

  if (
    error
  ) {
    throw new Error(
      error.message ||
        "Üçüncü taraf silme kaydı temizlenemedi."
    );
  }
}

async function discardPreparedCleanupJob(
  admin: ReturnType<
    typeof createAdminClient
  >,
  userId: string
) {
  const {
    error,
  } =
    await admin
      .from(
        "account_deletion_external_cleanup_jobs"
      )
      .delete()
      .eq(
        "provider",
        EXTERNAL_CLEANUP_PROVIDER
      )
      .eq(
        "app_user_id",
        userId
      )
      .eq(
        "status",
        "prepared"
      );

  if (
    error
  ) {
    console.error(
      "Account deletion prepared cleanup job could not be discarded:",
      error
    );
  }
}

async function handlePOST(
  request: NextRequest
) {
  try {
    if (
      !sameProductionOrigin(
        request
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Geçersiz istek kaynağı.",
        },
        {
          status:
            403,
        }
      );
    }

    const {
      supabaseUrl,
    } =
      requireServerConfig();

    const anonKey =
      process.env
        .NEXT_PUBLIC_SUPABASE_ANON_KEY
        ?.trim();

    if (
      !anonKey
    ) {
      return NextResponse.json(
        {
          error:
            "Sunucu yapılandırması eksik.",
        },
        {
          status:
            503,
        }
      );
    }

    const userClient =
      createServerClient(
        supabaseUrl,
        anonKey,
        {
          cookies: createRouteHandlerCookies(),
        }
      );

    const {
      data: {
        user,
      },

      error:
        authError,
    } =
      await userClient
        .auth
        .getUser();

    if (
      authError ||
      !user
    ) {
      return NextResponse.json(
        {
          error:
            "Hesap silme işlemi için yeniden giriş yapmalısınız.",
        },
        {
          status:
            401,
        }
      );
    }

    const body =
      await request
        .json()
        .catch(
          () =>
            null
        );

    const confirmation =
      typeof body?.confirmation ===
      "string"
        ? body.confirmation.trim()
        : "";

    const subscriptionAcknowledged =
      body?.subscription_acknowledged ===
      true;

    const userEmail =
      user.email?.trim() ||
      "";

    if (
      !userEmail ||
      confirmation.toLocaleLowerCase(
        "tr-TR"
      ) !==
        userEmail.toLocaleLowerCase(
          "tr-TR"
        )
    ) {
      return NextResponse.json(
        {
          error:
            "Hesap e-posta adresi doğrulanamadı.",
        },
        {
          status:
            400,
        }
      );
    }

    if (
      !subscriptionAcknowledged
    ) {
      return NextResponse.json(
        {
          error:
            "Aktif mağaza aboneliğinin hesap silmeyle otomatik iptal olmayabileceğini onaylamalısınız.",
        },
        {
          status:
            400,
        }
      );
    }

    const admin =
      createAdminClient();

    const {
      data:
        profile,

      error:
        profileError,
    } =
      await admin
        .from(
          "profiles"
        )
        .select(
          "role"
        )
        .eq(
          "id",
          user.id
        )
        .maybeSingle();

    if (
      profileError
    ) {
      console.error(
        "Account deletion profile lookup failed:",
        profileError
      );

      return NextResponse.json(
        {
          error:
            "Hesap silme işlemi şu anda tamamlanamadı.",
        },
        {
          status:
            500,
        }
      );
    }

    if (
      String(
        profile?.role ||
          ""
      )
        .trim()
        .toLowerCase() ===
      "admin"
    ) {
      return NextResponse.json(
        {
          error:
            "Yönetici hesapları destek üzerinden kapatılmalıdır.",
        },
        {
          status:
            403,
        }
      );
    }

    /*
     * ------------------------------------------------------------------------
     * STEP 1 — STORAGE CLEANUP
     *
     * Supabase Auth user silinmeden önce owned Storage objeleri kaldırılır.
     *
     * Storage cleanup başarısızsa local auth/profile silinmez.
     * ------------------------------------------------------------------------
     */

    try {
      await deleteAllUserAvatars(
        admin,
        user.id
      );
    } catch (
      avatarCleanupError
    ) {
      console.error(
        "Account deletion avatar cleanup failed:",
        avatarCleanupError
      );

      return NextResponse.json(
        {
          error:
            "Profil fotoğrafı güvenli biçimde temizlenemediği için hesap silme işlemi tamamlanamadı.",
        },
        {
          status:
            500,
        }
      );
    }

    /*
     * ------------------------------------------------------------------------
     * STEP 2 — PREPARE THIRD-PARTY CLEANUP LEDGER
     *
     * Bu noktada RevenueCat henüz çağrılmaz.
     *
     * Yalnız local deletion başarılı olduktan sonra kullanılacak retry-safe
     * bir kayıt hazırlanır.
     *
     * prepared durumu üçüncü taraf silme işleminin henüz çalıştırılmaması
     * gerektiğini gösterir.
     * ------------------------------------------------------------------------
     */

    try {
      await createExternalCleanupJob(
        admin,
        user.id
      );
    } catch (
      cleanupJobError
    ) {
      console.error(
        "Account deletion external cleanup job creation failed:",
        cleanupJobError
      );

      return NextResponse.json(
        {
          error:
            "Hesap silme işlemi güvenli biçimde hazırlanamadı.",
        },
        {
          status:
            500,
        }
      );
    }

    /*
     * ------------------------------------------------------------------------
     * STEP 3 — LOCAL SUPABASE ACCOUNT DELETION
     *
     * auth.users silinir.
     *
     * FK CASCADE / SET NULL zinciri aynı database delete işleminin parçasıdır.
     *
     * RevenueCat bu aşamadan ÖNCE kesinlikle çağrılmaz.
     * ------------------------------------------------------------------------
     */

    const {
      error:
        deleteError,
    } =
      await admin.auth.admin
        .deleteUser(
          user.id
        );

    if (
      deleteError
    ) {
      console.error(
        "Account deletion failed:",
        deleteError
      );

      /*
       * Local kullanıcı hâlâ mevcut olduğundan prepared cleanup job üçüncü
       * taraf silmeye dönüşmemelidir.
       */
      await discardPreparedCleanupJob(
        admin,
        user.id
      );

      return NextResponse.json(
        {
          error:
            "Hesap silme işlemi tamamlanamadı. Lütfen destek ile iletişime geçin.",
        },
        {
          status:
            500,
        }
      );
    }

    /*
     * ------------------------------------------------------------------------
     * STEP 4 — ARM EXTERNAL CLEANUP
     *
     * Local user artık silindi.
     *
     * RevenueCat cleanup artık güvenli biçimde çalıştırılabilir.
     * ------------------------------------------------------------------------
     */

    try {
      await armExternalCleanupJob(
        admin,
        user.id
      );
    } catch (
      armError
    ) {
      /*
       * Local kullanıcı zaten silindiği için bu aşamada hesap silmeyi geri
       * alamayız.
       *
       * RevenueCat çağrısını yine de deniyoruz. prepared kayıt DB'de kaldığı
       * için operasyonel inceleme izi kaybolmaz.
       */
      console.error(
        "Account deletion external cleanup job activation failed:",
        armError
      );
    }

    /*
     * ------------------------------------------------------------------------
     * STEP 5 — REVENUECAT DELETE
     *
     * Yalnız local DB deletion başarılı olduktan sonra çağrılır.
     *
     * RevenueCat helper 200 ve 404 sonuçlarını retry-safe success kabul eder.
     * ------------------------------------------------------------------------
     */

    try {
      await deleteRevenueCatCustomer(
        user.id
      );

      try {
        await removeExternalCleanupJob(
          admin,
          user.id
        );
      } catch (
        cleanupLedgerDeleteError
      ) {
        /*
         * RevenueCat silme başarılı olduğu için kullanıcı açısından işlem
         * tamamlanmıştır. Artık gereksiz kalan queue row'unun temizlenememesi
         * hesap silmeyi başarısız saydırmaz.
         */
        console.error(
          "Account deletion completed but cleanup ledger removal failed:",
          cleanupLedgerDeleteError
        );
      }

      return NextResponse.json(
        {
          success:
            true,

          external_cleanup_pending:
            false,
        },
        {
          status:
            200,

          headers: {
            "Cache-Control":
              "no-store",
          },
        }
      );
    } catch (
      revenueCatError
    ) {
      /*
       * Local Supabase hesabı başarıyla silindi.
       *
       * Bu nedenle kullanıcıya "hesap silinemedi" demek doğru değildir.
       *
       * RevenueCat işi retry-safe kuyruğa bırakılır. Kullanıcının artık oturum
       * açması gerekmez.
       */
      console.error(
        "Account deletion local success, RevenueCat cleanup pending:",
        revenueCatError
      );

      await markExternalCleanupPending(
        admin,
        user.id,
        revenueCatError
      );

      return NextResponse.json(
        {
          success:
            true,

          external_cleanup_pending:
            true,
        },
        {
          status:
            200,

          headers: {
            "Cache-Control":
              "no-store",
          },
        }
      );
    }
  } catch (
    error
  ) {
    console.error(
      "Account deletion API error:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Hesap silme işlemi tamamlanamadı.",
      },
      {
        status:
          500,
      }
    );
  }
}
export const POST = withSupabaseCookies(handlePOST);
