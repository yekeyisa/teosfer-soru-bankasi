# TEOSFER Dashboard + Marka Refactor

Bu paket, mevcut production mimari korunarak Dashboard ve marka bileşenlerindeki hizalama/refactor isteklerini uygular.

## Uygulanan değişiklikler
- `app/panel/page.tsx`: `DashboardHero` en üstte; bağımsız Streak kartı yok; alt ikincil alan `lg:grid-cols-2` ile Weak Branch + Duel olarak dengeli.
- `components/dashboard/TaskGrid.tsx`: üst üçlü görev alanı `grid-cols-1 md:grid-cols-3 gap-5 items-stretch`.
- `DailyQuestionsCard`, `TodayPlanCard`, `HataReviewCard`: `h-full flex flex-col justify-between`, `rounded-3xl`, `p-6`, `border-slate-200`, `shadow-sm`; CTA alanları `mt-auto pt-4` ile aynı taban çizgisine kilitli.
- `DuelQuickCard`: CTA `#C1A15D` / `#0F1117`, hover `#b0914d`.
- `BrandLogo`: `TEO + BrandMark + SFER` optik aralıkları ayrı ayrı ayarlandı; SFER tarafı 1-2px sıkılaştırıldı; amblem cap-height merkezine 0.5px optik düzeltmeyle hizalandı.
- `MobileTopBar`: sıkıştırılmış wordmark kaldırıldı; yalnız `BrandMark` render edilir.
- `BrandMark`: dekoratif kullanımda doğru `aria-hidden`, anlamlı kullanımda `role=img` / aria-label.

## Değiştirilmeyen alanlar
- Auth / profile authority
- Günlük 10 / AI Koç backend mantığı
- Premium / kredi / commerce
- Düello server-authoritative kuralları
- Soru cevap doğrulama motoru
