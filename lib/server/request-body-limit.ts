import "server-only";

export const API_BODY_LIMIT_BYTES = 64 * 1024;
export const WEBHOOK_BODY_LIMIT_BYTES = 256 * 1024;

type LimitedRequest = { request: Request; response?: never } | { response: Response; request?: never };

function rejectBody(status: number, error: string): LimitedRequest {
  return { response: Response.json({ success: false, error }, {
    status, headers: { "Cache-Control": "no-store" },
  }) };
}

/** Count actual streamed bytes; Content-Length alone cannot enforce a limit. */
export async function limitRequestBody(
  request: Request,
  maxBytes = API_BODY_LIMIT_BYTES,
): Promise<LimitedRequest> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    return rejectBody(500, "İstek boyutu sınırı yapılandırılamadı.");
  }
  const declared = request.headers.get("content-length");
  if (declared !== null) {
    if (!/^\d+$/.test(declared)) return rejectBody(400, "Geçersiz istek boyutu.");
    const length = Number(declared);
    if (!Number.isSafeInteger(length) || length > maxBytes) {
      return rejectBody(413, "Gönderilen veri izin verilen boyutu aşıyor.");
    }
  }
  if (request.body === null) return { request };

  // Validate a clone: handlers keep the original Next.js request and body.
  // Cloning tees the stream; only the bounded amount is buffered for the handler.
  let reader: ReadableStreamDefaultReader<Uint8Array>;
  try {
    reader = request.clone().body!.getReader();
  } catch {
    return rejectBody(400, "İstek içeriği okunamadı.");
  }
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        // Do not wait for a hostile stream's cancellation to finish.
        void reader.cancel().catch(() => undefined);
        void request.body.cancel().catch(() => undefined);
        return rejectBody(413, "Gönderilen veri izin verilen boyutu aşıyor.");
      }
    }
  } catch {
    return rejectBody(400, "İstek içeriği okunamadı.");
  } finally {
    reader.releaseLock();
  }

  return { request };
}
