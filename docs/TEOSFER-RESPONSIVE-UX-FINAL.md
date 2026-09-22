# TEOSFER Responsive UX — Final Uygulama Standardı

## Ürün tanımı
TEOSFER mobile-first çalışan, öğrencinin her gün ne yapacağını netleştiren, mikro öğrenme, seri motivasyonu ve kişisel yönlendirme ile düzenli çalışma alışkanlığı kazandıran premium sınav hazırlık platformudur.

## Marka tokenları
- Gold: `#C1A15D`
- Dark: `#0F1117`
- Canvas: `#F8FAFC`
- Surface: `#FFFFFF`
- Success: `#10B981`
- Muted: `#64748B`

## Responsive davranış
- `<768px`: sidebar yok; 56px mobile header + fixed 4 sekmeli bottom nav; tek sütun görev akışı; minimum 44px touch target.
- `768–1023px`: 68px icon rail; dashboard 2 kolon; Hata Tekrarları geniş satır.
- `>=1024px`: 256px tam sidebar; 3 kolon dashboard.

## Marka kullanımı
- Header/sidebar: `TEO + kitap/küre amblemi + SFER`, slogan yok.
- Büyük iletişim/hero marka alanı: slogan kullanılabilir.
- App icon: yalnız kitap amblemi.

## Soru sunumu
- Parser soru metnini değiştirmez.
- I/II/III gibi gerçek ardışık öncüller ayrı yüzeylerde gösterilir.
- Soru kökü bağımsız vurgulu yüzeydir.
- Seçenek seçimi görsel olarak anında tepki vermelidir; server kaydı authority olarak arka planda kalır.

## Güvenlik / ekonomi
Bu UX patch'i mevcut server-authoritative iş mantığını değiştirmez. Global günlük ücretsiz kapsamın `user + Europe/Istanbul day` kuralı, günlük sınav scope kilidi ve sınav değiştirerek ikinci ücretsiz set üretmeme davranışı korunur.
