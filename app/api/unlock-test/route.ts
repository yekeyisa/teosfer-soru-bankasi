import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Legacy test kilidi endpoint'i kapatıldı. Test erişimi sunucu-otoriteli session RPC akışından oluşturulmalıdır.",
    },
    { status: 410 }
  );
}
