import "server-only";
import { checkRouteRequest, type RouteSecurityOptions } from "@/lib/server/request-security";
import { limitRequestBody } from "@/lib/server/request-body-limit";
import { AsyncLocalStorage } from "node:async_hooks";
import type { CookieMethodsServer } from "@supabase/ssr";
import { cookies } from "next/headers";

const responseHeaders = new AsyncLocalStorage<Map<string, string>>();

/** Route Handlers can write these cookies; Next.js adds them to the final response. */
export function createRouteHandlerCookies(): CookieMethodsServer {
  return {
    async getAll() {
      return (await cookies()).getAll();
    },
    async setAll(cookiesToSet, cacheHeaders) {
      const cookieStore = await cookies();
      for (const { name, value, options } of cookiesToSet) {
        cookieStore.set(name, value, options);
      }
      const headers = responseHeaders.getStore();
      for (const [name, value] of Object.entries(cacheHeaders ?? {})) {
        headers?.set(name, value);
      }
      // Also protect responses when used with SSR versions without cacheHeaders.
      if (cookiesToSet.length > 0) {
        headers?.set("Cache-Control", "private, no-cache, no-store, must-revalidate, max-age=0");
        headers?.set("Pragma", "no-cache");
        headers?.set("Expires", "0");
      }
    },
  };
}

/** Keep refresh cache headers isolated per request, including early error returns. */
export function withSupabaseCookies<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
  options: RouteSecurityOptions = {},
): (...args: Args) => Promise<Response> {
  return (...args) => responseHeaders.run(new Map(), async () => {
    // Avoid instanceof: Next.js can supply request objects from another runtime realm.
    const request = args[0] as Request | undefined;
    if (!request || typeof request.method !== "string" || typeof request.headers?.get !== "function") {
      return Response.json({ error: "İstek doğrulanamadı." }, { status: 500 });
    }
    const rejected = checkRouteRequest(request, options);
    if (rejected) return rejected;
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase())) {
      const bounded = await limitRequestBody(request);
      if (bounded.response) return bounded.response;
    }
    // Pass the original request and route context unchanged.
    const response = await handler(...args);
    for (const [name, value] of responseHeaders.getStore() ?? []) {
      response.headers.set(name, value);
    }
    return response;
  });
}
