# TEOSFER — Final Öğrenci Bilgi Mimarisi

Bu belge öğrenci uygulamasının nihai navigasyon mantığını tanımlar. Amaç, özelliği çok olan bir sınav sitesinden ziyade kullanıcının "şimdi ne yapmalıyım?" sorusuna cevap veren profesyonel bir çalışma ürünü oluşturmaktır.

## Ana navigasyon

Mobil alt navigasyon ve masaüstü sidebar aynı dört ana destinasyonu kullanır:

1. **Bugün** — günlük plan, öncelikler ve devam eden çalışma.
2. **Keşfet** — çalış, denemeler, gelişim ve plan.
3. **Düello** — arena, can, rating, lig, sıralama ve ödüller.
4. **Profil** — hesap, sınav tercihi, üyelik, kredi ve ayarlar.

Ana navigasyona beşinci bir sekme eklenmez. Günlük 10, denemeler, gelişim veya Premium gibi özellikler kendi ana alanları içinde kalır.

## BUGÜN

Bugün bir menü değildir; kişisel çalışma dashboard'udur.

Sıra:

- Günün özeti: günlük hedef, streak, hedef puan.
- Bugünkü plan: Günlük 10, AI Koç görevi, hata tekrarları.
- Devam et: son yarım kalan çalışma.
- Sana özel: zayıf branşa hızlı müdahale.
- Ritmini koru: streak ve düelloya hızlı giriş.

Birincil amaç kullanıcıya yapılacaklar listesi göstermek değil, bir sonraki en doğru aksiyonu görünür kılmaktır.

## KEŞFET

Keşfet dört niyet grubuna ayrılır:

### Çalış
- Branş Testleri
- Tüm İçerikler

### Denemeler
- Genel Denemeler
- Branş Denemeleri

### Gelişim
- Gelişim Merkezi
- Hata Defteri

Gelişim Merkezi altında mevcut performans, sonuç, hedef ve zayıf branş ekranları korunur.

### Plan
- Aylık Program

Bu yapı, bütün özelliklerin aynı ağırlıkta listelendiği bir katalog görünümünü engeller.

## DÜELLO

Düello ana ekranı doğrudan Arena'dır. Can, rating, lig, sıralama ve ödüller ayrı ana menüler değildir; Arena dashboard'unun modülleridir.

Ana aksiyon: **Rakip Bul**.

Destek modülleri:
- Can durumu
- Rating ve lig ilerlemesi
- Sıralama
- Düello kuralları
- Ödüller
- Ödüllü reklam ile can kazanma

Mevcut server-authoritative düello kuralları değiştirilmez.

## PROFİL

Profil öğrenme istatistiklerinin ana merkezi değildir. Öğrenme istatistikleri **Keşfet → Gelişim** altında tutulur.

Profil içinde:

### Profil bilgileri
- Ad soyad
- Sınav tercihi
- Günlük çalışma hedefi
- Haftalık çalışma günü

### Üyelik
- Premium
- Kredi

### Tercihler
- Ayarlar

### Hesap
- Hesabı Sil
- Çıkış

Bu ayrım, hesap yönetimi ile öğrenme analitiğinin birbirine karışmasını engeller.

## Responsive davranış

- 1280 px altı: mobil/tablet shell; masaüstü sidebar görünmez.
- 1280 px ve üzeri: masaüstü sidebar ve desktop header.
- Mobil alt navigasyon dört ana destinasyonu gösterir.
- Ana içerik hiçbir breakpoint'te yatay taşma üretmez.
- Mobilde kartlar tek sütuna iner; aksiyonlar dokunmatik hedef boyutunu korur.

## Tasarım ilkeleri

- Bir ekranda tek baskın amaç.
- Ana aksiyonlar görsel olarak birincil; ikincil seçenekler sakin.
- Özellik değil kullanıcı niyeti odaklı gruplama.
- Öğrenci dili; teknik veya yönetim paneli dili kullanılmaz.
- Aynı bilgi farklı ana alanlarda yinelenmez.
- Mobil ve masaüstü aynı zihinsel modeli korur.
- Commerce, Premium, kredi, entitlement ve düello yetkileri yalnız server-authoritative kalır; bu bilgi mimarisi güvenlik modelini değiştirmez.
