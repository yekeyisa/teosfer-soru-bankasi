import { NextResponse, type NextRequest } from "next/server";

const APP_RECOVERY_URL = "com.teosfer.app://auth/recovery";

function escapeAttribute(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash") ?? "";
  const type = request.nextUrl.searchParams.get("type");
  const valid = type === "recovery" && /^[A-Za-z0-9_-]{32,256}$/.test(tokenHash);

  const appUrl = new URL(APP_RECOVERY_URL);
  appUrl.searchParams.set("token_hash", tokenHash);
  appUrl.searchParams.set("type", "recovery");

  const content = valid
    ? `<p>Bu bağlantı TEOSFER Android uygulamasında açılmalıdır. Uygulamanızın güncel sürümünü kullanın.</p>
       <a class="primary" href="${escapeAttribute(appUrl.toString())}">Uygulamada aç</a>`
    : `<p>Bu şifre yenileme bağlantısı geçersiz.</p>
       <a class="primary" href="/reset-password">Yeni bağlantı iste</a>`;

  const html = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Şifre Yenileme | TEOSFER</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100dvh; display: grid; place-items: center;
      padding: 24px; background: #f5f7fb; color: #172033;
      font-family: system-ui, -apple-system, sans-serif; }
    main { width: min(100%, 380px); padding: 28px 22px; border-radius: 18px;
      background: white; box-shadow: 0 12px 35px #17203318; text-align: center; }
    h1 { margin: 0 0 12px; font-size: 23px; }
    p { margin: 0 0 24px; line-height: 1.5; }
    a { display: flex; min-height: 48px; align-items: center; justify-content: center;
      border-radius: 12px; padding: 10px 16px; font-weight: 700; text-decoration: none; }
    .primary { background: #1657c8; color: white; }
  </style>
</head>
<body><main><h1>Şifre Yenileme</h1>${content}</main></body>
</html>`;

  return new NextResponse(html, {
    status: valid ? 200 : 400,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
