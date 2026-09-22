# TEOSFER — Final Student UI, Brand ve Soru UX

Bu doküman `60118c7` sonrası öğrenci yüzeyinde uygulanan final tasarım yönünü sabitler.

## 1. Ana bilgi mimarisi

Ana navigasyon dört destinasyondur ve mobil/desktop aynı zihinsel modeli kullanır:

- **BUGÜN:** kişisel çalışma rotası, Günlük 10, AI Koç, hata tekrarları, devam eden çalışma, zayıf branş müdahalesi, streak ve hızlı düello.
- **KEŞFET:** Çalış, Denemeler, Gelişim ve Plan grupları.
- **DÜELLO:** Arena; can, rating, lig, sıralama ve ödüller modüler biçimde aynı merkezde.
- **PROFİL:** hesap, sınav tercihi, Premium, kredi, ayarlar, hesap silme ve çıkış.

## 2. Marka sistemi

- Dairesel, vektör tabanlı TEOSFER amblemi kullanılır; bulanık raster büyütmesi kullanılmaz.
- Amblem, TEOSFER kelime işareti, Android launcher icon, web icon ve Play Store icon aynı marka ailesindedir.
- Marka dili: deep navy / graphite yüzeyler + kontrollü amber/gold vurgu.
- Wordmark: `TEO` nötr ana metin, `SFER` amber/gold vurgu.
- Slogan: `SINAVINA HAZIR OL` ikincil ve kontrollü tipografik seviyededir.

## 3. Design System V1

- Tutarlı radius, border, shadow, spacing ve typography sistemi.
- Mobilde opak dört sekmeli alt navigasyon.
- Küçük ekranlarda desktop sidebar gizlenir; içerik tek sütuna ve ekran genişliğine uyarlanır.
- Mobil üst barda yalnız kritik bilgiler korunur; düşük genişlikte sınav/streak rozetleri otomatik sadeleşir.
- Light/dark mod aynı hiyerarşiyi ve erişilebilir kontrastı korur.

## 4. Soru okunabilirliği

Soru içeriği değiştirilmeden görsel olarak ayrıştırılır:

1. Soru metni / bağlam,
2. I / II / III / IV gibi öncüller,
3. final soru kökü,
4. cevap seçenekleri.

Uzun tek paragraflar uygun cümle sınırlarında görsel paragraflara ayrılır. Bu işlem yalnız sunum katmanındadır; soru metni verisi değiştirilmez.

## 5. Hızlı cevap kaydı

### Günlük 10

- `Sonraki Soru` ilk dokuz soruda server yanıtını beklemeden bir sonraki soruyu açar.
- Kayıt arka planda server-authoritative biçimde devam eder.
- Server başarısız olursa optimistik geçiş geri alınır ve soru tekrar çözülmek üzere geri gelir.
- Son soruda sonuç ekranı server doğrulamasından önce açılmaz.

### Branş testi / deneme

- Seçenek ekranda anında seçili görünür.
- Cevaplar aynı soru için sıralı background save zincirinde server'a yazılır.
- Kullanıcı kayıt devam ederken önceki/sonraki soruya geçebilir.
- Test bitirilirken bekleyen kayıtlar kısa süre flush edilir; server-authoritative son cevap kaybolmadan complete çağrısı yapılır.

## 6. Güvenlik sınırı

Bu UI/UX katmanı Premium, kredi, entitlement, ödeme, soru cevabı doğrulama veya test completion otoritesini client'a taşımaz. Kritik kararlar server-authoritative kalır.
