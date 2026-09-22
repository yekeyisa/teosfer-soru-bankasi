# TEOSFER Düello — Profesyonel Hiyerarşi Polish

Bu patch yalnızca `app/duello/page.tsx` dosyasını değiştirir. Düello RPC/ödül/can/kredi/rating/matchmaking iş kuralları değiştirilmez.

Uygulanan UX düzenlemeleri:

- Düello kuralları masaüstünde yalnız bir kez, 4 kompakt özet kutusunda gösterilir.
- Tekrarlanan `Hızlı. Net. Rekabetçi.` detay kartı kaldırılır.
- Ana `Rakip Bul` CTA, can açıklamasının üstüne taşınır; ilk ekranda görünür hale gelir.
- Ana CTA marka altını `#C1A15D`, hover `#D4AF37`; ikincil aksiyonlar nötr/altın sistemine alınır.
- Ödüllü reklam butonlarındaki parlak pembe/fuşya aksiyon rengi kaldırılır. Kalp ikonu semantik kırmızı kalır.
- `Kazanma Oranı` büyük metrik olmaktan çıkarılır; yerine nötr `Toplam Maç` gösterilir.
- Mobil performans kartında da oran yerine toplam maç gösterilir.
- Kredi ve Can desktop altındaki kopuk kartlardan kaldırılıp `Senin Arenan` kartına taşınır.
- Alt `Kredi / Can / Hedef` üçlü kart şeridi kaldırılır.
- Canlı sıralama ve sağ kartlar `items-start` ile doğal yükseklikte tutulur; sol taraftaki büyük boş alan oluşmaz.
- Canlı sıralama en fazla 10 gerçek satırı gösterebilir.
- Ödül ve Can Takviyesi kartları daha nötr SaaS yüzeylere çekilir; altın marka vurgusu kontrollü kullanılır.
- Arena üst şeridindeki turuncu gradient yerine düz marka altını kullanılır.

## Doğrulama

Proje kökünde:

```powershell
npm run typecheck
npm run lint
npm run build
npm run dev
```

Mobil/Android kontrolünden sonra:

```powershell
npm run android:release:check
```
