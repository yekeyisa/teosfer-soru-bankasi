import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Legacy soru içeriği endpoint'i kapatıldı. Soru içeriği yalnızca yetkili test oturumları üzerinden sunulur.",
    },
    { status: 410 }
  );
}
