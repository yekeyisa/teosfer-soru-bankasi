import "server-only";

import { createAdminClient } from "@/lib/server/commerce";

export type ApiRateLimitAction = "checkout" | "question_report" | "premium_sync" | "play_integrity";

/** Call only after auth.getUser() has verified the user, before side effects. */
export async function enforceApiRateLimit(
  userId: string,
  action: ApiRateLimitAction
): Promise<Response | null> {
  try {
    const { data, error } = await createAdminClient().rpc("consume_api_rate_limit", {
      p_user_id: userId,
      p_action: action,
    });

    if (error) throw new Error("Rate limit RPC failed");
    if (
      !data || typeof data.allowed !== "boolean" ||
      !Number.isInteger(data.retry_after_seconds) ||
      data.retry_after_seconds < 0 || data.retry_after_seconds > 600 ||
      (data.allowed && data.retry_after_seconds !== 0) ||
      (!data.allowed && data.retry_after_seconds < 1)
    ) {
      throw new Error("Invalid rate limit response");
    }

    if (data.allowed) return null;
    return Response.json(
      { success: false, error: "Çok sık işlem yaptınız. Lütfen kısa bir süre sonra tekrar deneyin." },
      {
        status: 429,
        headers: {
          "Retry-After": String(data.retry_after_seconds),
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    console.error("API istek sınırı kontrolü tamamlanamadı:", action);
    return Response.json(
      { success: false, error: "İşlem geçici olarak gerçekleştirilemiyor. Lütfen tekrar deneyin." },
      { status: 503, headers: { "Retry-After": "5", "Cache-Control": "no-store" } }
    );
  }
}
