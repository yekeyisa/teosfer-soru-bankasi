# TEOSFER — Commerce / Premium P0 Pass 1 (2026-09-15)

## Amaç

Bu geçiş, mevcut UI tasarım bloklarını yeniden yazmadan ödeme, Premium ve kredi otoritesini sunucu tarafında sıkılaştırır. Değişiklikler additive/non-destructive olacak şekilde hazırlanmıştır.

## Kapatılan kritik açıklar

- İyzico checkout artık ödeme öncesinde sunucuda `commerce_orders` kaydı oluşturur.
- Callback artık `conversationId` içinden `userId|productId` kabul etmez; yalnız sunucunun oluşturduğu order UUID üzerinden ilerler.
- Order ↔ kullanıcı ↔ ürün ↔ tutar ↔ TRY ↔ provider token ↔ provider payment id bağları callback sırasında doğrulanır.
- Callback replay/concurrency için order `initiated -> processing -> settled` olarak atomik claim edilir.
- Provider secretları eksikse checkout/callback fail-closed davranır; dummy sandbox secretları kullanılmaz.
- Generic `/api/spend-credits`, legacy `/api/unlock-test` ve legacy `/api/exam` kapatıldı. Böylece istemcinin keyfi tutar harcaması ve session dışı soru içeriği erişimi kaldırıldı.
- Ana sayfadaki legacy doğrudan kredi harcama/test yönlendirmesi kaldırıldı; kullanıcı güvenli `/panel/denemeler` session akışına yönlendirilir.
- Normal kullanıcıların `profiles.credits` ve `profiles.is_premium` alanlarını doğrudan değiştirmesi DB trigger ile engellenir.
- Hassas eski RPC adları (`spend_credits`, `spend_user_credits`, purchase completion ve global premium sync) bulunursa `PUBLIC/anon/authenticated` execute yetkileri revoke edilir ve yalnız `service_role` bırakılır.

## RevenueCat / Google Play hazırlığı

Yeni endpoint:

`POST /api/revenuecat/webhook`

Gerekli environment değerleri:

- `REVENUECAT_WEBHOOK_AUTH`: RevenueCat dashboard webhook Authorization header için güçlü gizli değer.
- `REVENUECAT_WEBHOOK_HMAC_SECRET`: RevenueCat webhook HMAC signing secret.
- `REVENUECAT_ENTITLEMENT_KEY`: tek Premium entitlement anahtarı (ör. `premium`).
- `REVENUECAT_ALLOWED_PRODUCT_IDS`: virgülle ayrılmış Google Play / RevenueCat aylık-yıllık ürün id allowlist'i.

Webhook:

- Authorization header doğrular.
- RevenueCat HMAC imzasını raw request body üzerinde doğrular ve 5 dakikalık timestamp toleransı uygular.
- `app_user_id` / `original_app_user_id` / `aliases` içindeki Supabase UUID eşlemesini doğrular; birden fazla farklı kullanıcı UUID’si varsa event reddedilir.
- Ürün allowlist doğrular.
- Beklenen entitlement key'i doğrular.
- Event id ile idempotency uygular.
- Aynı provider transaction'ın başka kullanıcıya taşınmasını reddeder.
- INITIAL_PURCHASE / RENEWAL / CANCELLATION / UNCANCELLATION / EXPIRATION / BILLING_ISSUE / PRODUCT_CHANGE durumlarını işler; `CANCELLATION + CUSTOMER_SUPPORT` refund olarak revoke edilir durumlarını merkezi entitlement kaydına işler.
- Cancellation, expiry gelene kadar Premium'u anında kapatmaz; `expires_at` otoritedir.
- Web Premium (`premium_subscriptions`) ve mobil Premium (`premium_entitlements`) OR mantığıyla `profiles.is_premium` görünüm cache'ine yansıtılır; bir provider aktifken diğerinin kapanması Premium'u düşürmez.

## Migration

`supabase/migrations/20260915130000_commerce_authority_foundation.sql`

Yeni tablolar:

- `commerce_orders`
- `premium_entitlements`
- `commerce_provider_events`

Yeni server-only fonksiyonlar:

- `refresh_user_premium(uuid)`
- `apply_revenuecat_subscription_event(...)`

## Bilinen dış bağımlılıklar / henüz kanıtlanamayanlar

Bu ZIP, canlı Supabase schema dump'ını ve mevcut `complete_credit_purchase`, `complete_premium_purchase`, `generate_*_session` RPC tanımlarını içermiyor. Bu nedenle aşağıdakiler yerel/canlı Postgres üzerinde ayrıca doğrulanmalıdır:

1. `complete_credit_purchase` ve `complete_premium_purchase` transaction/idempotency davranışı.
2. `premium_subscriptions` kolon tipleri ve statü değerlerinin migration'daki merkezi değerlendirmeyle uyumu.
3. RevenueCat gerçek webhook örnek payload'ları ve Google Play monthly/annual product id allowlist'i.
4. Refund/revoke/restore event senaryoları gerçek provider sandbox ile.
5. Android tarafında RevenueCat SDK kurulumu ve `Supabase auth user.id -> RevenueCat appUserID` login/logout/restore akışı. Bu repo içinde RevenueCat SDK yok; fake entegrasyon eklenmedi.

## Doğrulama

Arşivde `node_modules` bulunmadığından tam `npm run typecheck`, `npm run lint`, `npm run build` bu çalışma ortamında çalıştırılamadı. Değişen TS/TSX dosyaları TypeScript `transpileModule` ile syntax seviyesinde doğrulandı.

Patch uygulandıktan sonra gerçek proje ortamında:

```powershell
npm run typecheck
npm run lint
npm run build
git diff --check
```

çalıştırılmalıdır. Migration henüz uygulanmadan runtime commerce endpoint'leri `commerce_orders` / yeni RPC'leri bulamayacağı için deployment sırası: **migration -> server env -> uygulama deploy** olmalıdır.
