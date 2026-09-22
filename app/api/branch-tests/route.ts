import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Bu eski branş testi başlatma yolu devre dışı bırakıldı. Branş Testi ve Branş Denemesi merkezi katalog motorundan başlatılmalıdır.",
      code: "LEGACY_BRANCH_TEST_START_DISABLED",
      authoritative_endpoint: "/api/exam-tests/start",
    },
    { status: 410 }
  );
}