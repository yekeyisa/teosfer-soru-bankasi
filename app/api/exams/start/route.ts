import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Bu eski deneme başlatma yolu devre dışı bırakıldı. Yayınlanmış test/deneme oturumları merkezi katalog motorundan başlatılmalıdır.",
      code: "LEGACY_TEST_START_DISABLED",
      authoritative_endpoint: "/api/exam-tests/start",
    },
    { status: 410 }
  );
}