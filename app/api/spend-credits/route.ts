import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Genel amaçlı kredi harcama endpoint'i kapatıldı. Kredi harcama yalnızca ürün/teste özel sunucu akışlarında yapılabilir.",
    },
    { status: 410 }
  );
}
