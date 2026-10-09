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
  "İnsan için ancak çalıştığının karşılığı vardır.",
  "De ki: Hiç bilenlerle bilmeyenler bir olur mu?",
  "Rabbin seni terk etmedi ve sana darılmadı.",
  "Allah her şahsı, ancak gücünün yettiği ölçüde mükellef kılar.",
  "Sabret! Şüphesiz Allah iyilik edenlerin mükâfatını zayi etmez.",
  "Bana dua edin, size cevap vereyim.",
  "Kalpler ancak Allah’ın zikriyle huzur bulur.",
  "Bir işi bitirdiğin zaman hemen diğerine koyul.",
  "De ki: Rabbim, ilmimi artır.",
  "Gerçek özgürlük, hakikati bilmektir.",
  "Her şeyin bir vakti, gökler altındaki her amacın bir zamanı vardır.",
  "Kim bir canı kurtarırsa bütün insanları kurtarmış gibi olur.",
  "İyilikle kötülük bir olmaz. Sen kötülüğü en güzel olanla sav.",
  "Bir kavim kendi durumunu değiştirmedikçe Allah onların durumunu değiştirmez.",
  "Yeryüzünde böbürlenerek yürüme.",
  "Allah adaletli olanları sever.",
  "Her zorluğun ardından bir ferahlık gelecektir.",
  "Bilmediğin şeyin ardına düşme; çünkü kulak, göz ve kalp bundan sorumludur.",
  "Yargılamayın ki siz de yargılanmayasınız.",
  "Bilgelik altın elde etmekten ne kadar daha değerlidir!",
  "Kullarıma söyle: Sözün en güzelini söylesinler.",
  "Şüphesiz sabredenlere mükâfatları hesapsız verilecektir.",
  "Dileyin, size verilecek; arayın, bulacaksınız; kapıyı çalın, açılacaktır.",
  "Affı esas al, iyiliği emret ve cahillerden yüz çevir.",
  "Korkma, çünkü ben seninleyim; yılma, çünkü senin Tanrın benim.",
  "Sevgi sabırlıdır, sevgi şefkatlidir; asla kıskanmaz, övünmez.",
  "Ey Rabbimiz! Bize dünyada da iyilik ver, ahirette de iyilik ver.",
  "Rabbin lütfu ve rahmeti üzerinizde olmasaydı elbette hüsrana uğrayanlardan olurdunuz.",
] as const;

export const DAILY_PRIMARY_SOURCES = [
  "Kur’an · İnşirâh 94:5",
  "Tevrat · Levililer 19:18",
  "İncil · Matta 5:9",
  "Kur’an · Necm 53:39",
  "Kur’an · Zümer 39:9",
  "Kur’an · Duhâ 93:3",
  "Kur’an · Bakara 2:286",
  "Kur’an · Hûd 11:115",
  "Kur’an · Mü'min 40:60",
  "Kur’an · Ra'd 13:28",
  "Kur’an · İnşirâh 94:7",
  "Kur’an · Tâhâ 20:114",
  "İncil · Yuhanna 8:32",
  "Tevrat · Vaiz 3:1",
  "Kur’an · Mâide 5:32",
  "Kur’an · Fussilet 41:34",
  "Kur’an · Ra'd 13:11",
  "Kur’an · İsrâ 17:37",
  "Kur’an · Hucurât 49:9",
  "Kur’an · Talâk 65:7",
  "Kur’an · İsrâ 17:36",
  "İncil · Matta 7:1",
  "Tevrat · Özdeyişler 16:16",
  "Kur’an · İsrâ 17:53",
  "Kur’an · Zümer 39:10",
  "İncil · Matta 7:7",
  "Kur’an · A'râf 7:199",
  "Tevrat · Yeşaya 41:10",
  "İncil · 1. Korintliler 13:4",
  "Kur’an · Bakara 2:201",
  "Kur’an · Bakara 2:64",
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