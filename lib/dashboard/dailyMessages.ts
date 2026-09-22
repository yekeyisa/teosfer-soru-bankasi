import { getIstanbulDateKey } from "@/lib/istanbulDate";

export type DailyDashboardCopy = {
  primary: string;
  quote: string;
};

export const DAILY_PRIMARY_MESSAGES = [
  "Bugün biraz daha yaklaşmak için güzel bir gün.",
  "Bugünkü odak, yarınki özgüveninin temelidir.",
  "Her düzenli çalışma, hedefini biraz daha yakınlaştırır.",
  "Bugün öğrendiğin küçük bir ayrıntı büyük fark yaratabilir.",
  "Kısa ama odaklı bir çalışma, doğru yönde güçlü bir adımdır.",
  "İstikrar, hedefe giden yolu her gün biraz daha netleştirir.",
  "Bugün bir konuyu daha güvenle tamamlayabilirsin.",
  "Her tekrar, bilgini sınav anına biraz daha hazırlar.",
  "Bugün attığın adım, yarının yükünü hafifletir.",
  "Bir soruyla başla; ilerleme ardından gelir.",
  "Düzenli emek, zor görüneni zamanla yönetilebilir kılar.",
  "Bugün yalnızca bir sonraki doğru adıma odaklan.",
  "Öğrendiğin her şey, doğru tekrarlarla kalıcı hale gelir.",
  "Bugün dünden daha hazır olmak için küçük bir adım yeter.",
  "Zorlandığın yer, güçleneceğin yeri gösterir.",
  "Bugünkü çalışman, sınav günündeki sakinliğine dönüşür.",
  "Bilgi, düzenli tekrarlarla yerini sağlamlaştırır.",
  "Her tamamlanan görev, hedefinin bir parçasını yerine koyar.",
  "Bugün bir eksiğini kapatmak için iyi bir fırsat.",
  "Hızdan önce netlik; netlikten sonra kalıcılık gelir.",
  "Başlamak için kusursuz hissetmen gerekmez.",
  "Bugün çözdüğün her soru, yarınki kararlarını hızlandırır.",
  "Bir konuyu gerçekten anlamak, birçok soruyu kolaylaştırır.",
  "Odaklı her çalışma, birikerek güçlü bir sonuca dönüşür.",
  "Bugün bilgini biraz daha güvenilir hale getirebilirsin.",
  "Büyük hedefler, günlük küçük adımlarla tamamlanır.",
  "Tekrar ettikçe hatırlamak daha doğal hale gelir.",
  "Bugünkü planın, zihnindeki yükü sadeleştirsin.",
  "Sakin bir başlangıç, verimli bir çalışma ritmine dönüşebilir.",
  "Bir soruyu anlamak, benzer birçok sorunun kapısını açar.",
  "Bugün kendine net ve ulaşılabilir tek bir hedef koy.",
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
      DAILY_PRIMARY_MESSAGES[dayIndex] ??
      DAILY_PRIMARY_MESSAGES[0],
    quote:
      DAILY_QUOTES[dayIndex] ??
      DAILY_QUOTES[0],
  };
}
