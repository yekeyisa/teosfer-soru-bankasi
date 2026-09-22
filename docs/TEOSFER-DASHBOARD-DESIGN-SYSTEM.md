# TEOSFER Dashboard Design System

Bu paket mevcut TEOSFER iş mantığını değiştirmeden öğrenci panelinin marka ve dashboard sunumunu standardize eder.

## Marka tokenları

- Primary Gold: `#C1A15D`
- Gold Hover: `#B0914D`
- Dark Accent: `#0F1117`
- Neutral Canvas: `#F8FAFC`
- Surface: `#FFFFFF`
- Success: `#10B981`

## Marka kullanımı

- Sidebar / header: `TEO + kitap/küre amblemi + SFER`; slogan gösterilmez.
- Büyük marka imzası: slogan `BİLGİNİ GÜCE DÖNÜŞTÜR` kullanılabilir.
- App / Play icon: yalnız kitap amblemi.
- Koyu temada wordmark açık renge döner; altın amblem korunur.

## Dashboard ilkeleri

- `/panel` canonical Bugün ekranıdır.
- Dört ana navigasyon korunur: Bugün, Keşfet, Düello, Profil.
- Günlük 10, AI Koç ve Hata Tekrarları mevcut backend bileşenlerini kullanır; statik kopya oluşturulmaz.
- UI için Tailwind arbitrary token değerleri kullanılır. Bu nedenle mevcut `tailwind.config.ts` dosyasını overwrite etmek gerekmez.
- Touch target hedefi minimum 44 px.
