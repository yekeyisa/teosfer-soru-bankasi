import { getIstanbulDateKey } from "@/lib/istanbulDate";

export type DailyDashboardCopy = {
  primary: string;
  primarySource: string;
  quote: string;
};

export const DAILY_PRIMARY_MESSAGES = [
  "Şüphesiz güçlükle beraber bir kolaylık vardır.",
  "Komşunu kendin gibi seveceksin.",
  "Ne mutlu barışı sağlayanlara!",
] as const;

const DAILY_PRIMARY_SOURCES = [
  "Kur’an · İnşirâh 94:5",
  "Tevrat · Levililer 19:18",
  "İncil · Matta 5:9",
] as const;

export const DAILY_QUOTES = [
  "Disiplin, hedeflere giden sessiz köprüdür.",
  "İstikrar, küçük adımları güçlü sonuçlara dönüştürür.",
  "Öğrenmek, tekrar edilen dikkatin ürünüdür.",
  "Bugünün emeği, yarının güvenidir.",
  "Bilgi, üzerine dönüldükçe derinleşir.",
  "Sakin ilerleme de ilerlemedir.",
  "Bir adımın değeri, onu düzenli atabilmektir.",
  "Odak, zamanı verimli hale getirir.",
  "Tekrar, unutmanın karşısındaki güçlü alışkanlıktır.",
  "Zorlandığın yer, gelişebileceğin yeri gösterir.",
  "Düzen, motivasyonun olmadığı günlerde de çalışır.",
  "Anlamak, hızdan daha kalıcıdır.",
  "Küçük hedefler, büyük hedefleri yönetilebilir kılar.",
  "İyi çalışma, neyi bilmediğini fark etmekle başlar.",
  "Öğrenme sabır ister; kalıcılık tekrar ister.",
  "Tamamlanan bir görev, yarının yükünü azaltır.",
  "Bilgiyi kullanmak, onu hatırlamayı güçlendirir.",
  "İlerleme çoğu zaman sessizdir.",
  "Plan, dikkati doğru yere taşır.",
  "Her yanlış, doğru bilgiyi güçlendirmek için fırsattır.",
  "Çalışmanın gücü, sürekliliğinden gelir.",
  "Bir konuyu tekrar görmek, yeniden başlamak değildir.",
  "Hazırlık, güvenin en sağlam kaynaklarından biridir.",
  "Dikkatle çözülen bir soru, aceleden daha değerlidir.",
  "Hedefe yaklaşmak, her gün biraz daha hazır olmaktır.",
  "Kalıcı bilgi, düzenli temasla oluşur.",
  "Bugünkü özen, sınav gününde hız kazandırır.",
  "Bir planın en değerli kısmı uygulanmasıdır.",
  "Zamanı değil, dikkati yönetmek öğrenmeyi güçlendirir.",
  "Tekrar edilen bilgi, ihtiyaç anında daha kolay gelir.",
  "Başarı, düzenli alışkanlıkların toplamıdır.",
] as const;

function getCalendarDayIndex(dayKey: string): number {
  const match = /^\d{4}-\d{2}-(\d{2})$/.exec(dayKey);
  const parsedDay = match ? Number(match[1]) : 1;

  const safeDay = Math.min(
    Math.max(Number.isFinite(parsedDay) ? parsedDay : 1, 1),
    31
  );

  return safeDay - 1;
}

export function getDailyDashboardCopy(
  dayKey: string = getIstanbulDateKey()
): DailyDashboardCopy {
  const dayIndex = getCalendarDayIndex(dayKey);

  return {
    primary:
      DAILY_PRIMARY_MESSAGES[dayIndex % DAILY_PRIMARY_MESSAGES.length] ??
      DAILY_PRIMARY_MESSAGES[0],
    primarySource:
      DAILY_PRIMARY_SOURCES[dayIndex % DAILY_PRIMARY_SOURCES.length] ??
      DAILY_PRIMARY_SOURCES[0],
    quote:
      DAILY_QUOTES[dayIndex] ??
      DAILY_QUOTES[0],
  };
}
