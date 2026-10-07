import { NextResponse, type NextRequest } from "next/server";

const APP_CUSTOM_SCHEME = "com.teosfer.app://auth/recovery";

function escapeAttribute(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const tokenHash = searchParams.get("token_hash") ?? "";
  const code = searchParams.get("code") ?? "";
  const type = searchParams.get("type") ?? "recovery";

  const appUrl = new URL(APP_CUSTOM_SCHEME);
  if (tokenHash) appUrl.searchParams.set("token_hash", tokenHash);
  if (code) appUrl.searchParams.set("code", code);
  if (type) appUrl.searchParams.set("type", type);

  const targetAppUrl = appUrl.toString();

  const html = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Şifre Yenileme | TEOSFER</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100dvh; display: grid; place-items: center;
      padding: 24px; background: #0f172a; color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
    }
    main {
      width: min(100%, 380px); padding: 28px 22px; border-radius: 20px;
      background: #1e293b; border: 1px solid #334155; text-align: center;
      box-shadow: 0 20px 40px rgba(0,0,0,0.3);
    }
    h1 { margin: 0 0 12px; font-size: 22px; font-weight: 800; color: #fff; }
    p { margin: 0 0 24px; font-size: 14px; line-height: 1.5; color: #94a3b8; }
    .btn {
      display: flex; min-height: 48px; align-items: center; justify-content: center;
      border-radius: 12px; padding: 12px 20px; font-weight: 700; font-size: 14px;
      text-decoration: none; background: #2563eb; color: #ffffff;
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);
    }
  </style>
  <script>
    window.onload = function() {
      window.location.replace("${escapeAttribute(targetAppUrl)}");
    };
  </script>
</head>
<body>
  <main>
    <h1>TEOSFER</h1>
    <p>Şifre sıfırlama ekranı TEOSFER mobil uygulamasında açılıyor...</p>
    <a class="btn" href="${escapeAttribute(targetAppUrl)}">Uygulamada Aç</a>
  </main>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}