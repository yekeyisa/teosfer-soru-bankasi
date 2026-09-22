import { NextResponse } from "next/server";

export async function GET() {
  const quotes = [
    "Başarı, küçük çabaların toplamıdır.",
    "Her gün bir adım ileri, zirveye giden yoldur.",
    "Azim, başarının anahtarıdır.",
    "Öğrenmek, ışığı keşfetmektir.",
    "Bugün yeni bir fırsat, harekete geç!",
    "Sınırlarını zorla, gerisi gelir.",
    "Her deneme seni bir adım daha ileri taşır.",
  ];
  const randomIndex = Math.floor(Math.random() * quotes.length);
  return NextResponse.json({ quote: quotes[randomIndex] });
}