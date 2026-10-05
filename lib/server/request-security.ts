import "server-only";

export type RouteSecurityOptions = {
  allowBearerAuth?: boolean;
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function reject(error: string, status: number): Response {
  return Response.json(
    { success: false, error },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

/**
 * İlgili route, kullanıcı kimliğini ve işlem yetkisini
 * ayrıca auth.getUser() ile doğrulamalıdır.
 */
export function checkRouteRequest(
  request: Request,
  options: RouteSecurityOptions = {}
): Response | null {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return null;
  }

  const contentType = request.headers.get("content-type");

  // Gövdesiz POST istekleri bazı sunucu adaptörlerinde boş bir
  // stream olarak gelir. Content-Type yokluğu tek başına hata değildir.
  if (
    request.body !== null &&
    contentType !== null &&
    contentType.split(";", 1)[0].trim().toLowerCase() !==
      "application/json"
  ) {
    return reject("İstek içeriği application/json olmalıdır.", 415);
  }

  // Yalnızca Bearer doğrulaması yapan route'larda etkinleştirilir.
  // Route token'ı doğrulamalı, geçersiz token'da cookie'ye dönmemelidir.
  if (
    options.allowBearerAuth &&
    /^Bearer \S+$/.test(request.headers.get("authorization") ?? "")
  ) {
    return null;
  }

  const fetchSite = request.headers.get("sec-fetch-site");

  if (fetchSite === "cross-site") {
    return reject("Geçersiz istek kaynağı.", 403);
  }

  const origin = request.headers.get("origin");

  if (!origin) {
    return fetchSite === "same-origin"
      ? null
      : reject("İstek kaynağı doğrulanamadı.", 403);
  }

  try {
    const parsed = new URL(origin);

    if (
      origin !== parsed.origin ||
      (process.env.NODE_ENV === "production" &&
        parsed.protocol !== "https:")
    ) {
      return reject("Geçersiz istek kaynağı.", 403);
    }

    const requestUrl = new URL(request.url);
    const allowed = new Set([requestUrl.origin]);

    // Proxy arkasındaki gerçek hedef adresini destekler.
    // X-Forwarded-Host kullanılmaz.
    const host = request.headers.get("host");

    if (host) {
      const protocol =
        process.env.NODE_ENV === "production"
          ? "https:"
          : requestUrl.protocol;

      const target = new URL(`${protocol}//${host}`);

      if (
        target.host === host &&
        !target.username &&
        !target.password
      ) {
        allowed.add(target.origin);
      }
    }

    const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();

    if (configured) {
      try {
        const canonical = new URL(configured);

        if (
          canonical.protocol === "https:" &&
          !canonical.username &&
          !canonical.password
        ) {
          allowed.add(canonical.origin);
        }
      } catch {
        // Geçersiz ek ayar, mevcut hedef adresini devre dışı bırakmaz.
      }
    }

    return allowed.has(origin)
      ? null
      : reject("Geçersiz istek kaynağı.", 403);
  } catch {
    return reject("İstek kaynağı doğrulanamadı.", 403);
  }
}