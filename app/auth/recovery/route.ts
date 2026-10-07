import { NextResponse, type NextRequest } from "next/server";

const APP_CUSTOM_SCHEME = "com.teosfer.app://auth/recovery";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const tokenHash = searchParams.get("token_hash") ?? "";
  const code = searchParams.get("code") ?? "";
  const type = searchParams.get("type") ?? "recovery";

  const appUrl = new URL(APP_CUSTOM_SCHEME);
  if (tokenHash) appUrl.searchParams.set("token_hash", tokenHash);
  if (code) appUrl.searchParams.set("code", code);
  if (type) appUrl.searchParams.set("type", type);

  // Hiçbir HTML veya arayüz göstermeden doğrudan native uygulamaya fırlatır
  return NextResponse.redirect(appUrl.toString(), 307);
}
