# Google Play ekran görüntüsü çekim planı

Sahte/mock ekran görüntüsü yüklemeyin. Görseller gerçek production-benzeri TEOSFER build'inden alınmalıdır.

Önerilen telefon ekranları:
1. BUGÜN — Günlük 10 + AI Koç + streak görünümü.
2. KEŞFET — branş testleri / denemeler.
3. Soru çözme — gerçek öğrenci oturumu, doğru cevap/çözüm sızıntısı olmayan aktif ekran.
4. Sonuç — performans özeti.
5. DÜELLO — rakip bul / rating / lig görünümü.
6. Gelişim — branş bazlı analiz.
7. Premium — aylık/yıllık plan ekranı; Play fiyatları Console bağlandıktan sonra gerçek mağaza değerleriyle görünmeli.
8. Profil/Ayarlar — hesap ve veri kontrolleri.

Kurallar:
- Gerçek kullanıcı e-postası, kimlik bilgisi veya özel veri görünmemeli.
- Test/sandbox provider kimliği veya geliştirici debug bilgisi görünmemeli.
- Store görselinde yanıltıcı fiyat/indirim/"1 numara" benzeri metadata kullanılmamalı.
- Ekran görüntüleri final Android Internal Testing build'inden veya aynı production UI sürümünden alınmalı.


Teknik Play gereksinimleri (telefon mağaza girişi):
- Yayınlamak için en az 2 gerçek ekran görüntüsü gerekir.
- JPEG veya 24-bit PNG (alpha yok), her kenar 320–3840 px aralığında olmalıdır.
- Uzun kenar kısa kenarın 2 katından fazla olmamalıdır.
- Play öneri yüzeyleri için en az 4 ekran görüntüsünü 1080 px veya üzeri hazırlayın.
- Tercih edilen dikey set: 1080×1920 (9:16); yatay set: 1920×1080 (16:9).
- TEOSFER için final hedef: en az 6 gerçek 1080×1920 telefon ekran görüntüsü.
