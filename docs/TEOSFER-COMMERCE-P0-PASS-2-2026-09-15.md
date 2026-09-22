# TEOSFER — Commerce / Premium P0 Pass 2 (2026-09-15)

## Amaç

Bu geçiş, canlı Supabase'ten alınan gerçek RPC tanımları ve tablo kolonları üzerinden Pass 1'de açık bırakılan transaction/idempotency sınırlarını kapatır. Migration additive/non-destructive'tir; `DROP`/`TRUNCATE` içermez.

## Canlı şemadan doğrulanan riskler

- `complete_credit_purchase` ödeme kaydını ve kredi ledger'ını aynı fonksiyon içinde işliyordu, fakat commerce order settlement başka bir HTTP/RPC adımındaydı. Böylece allocation başarılı olup order settlement başarısız olduğunda iki ayrı transaction arasında kalma riski vardı.
- `complete_credit_purchase`, kredi satın alırken `profiles.is_premium` değerini web planı bonus yüzdesine göre yazıyordu. Bu davranış aktif RevenueCat entitlement'ını yanlışlıkla kapatabilecek bir provider-overwrite riskiydi.
- `complete_premium_purchase`, tüm Premium planları için süreyi sabit `1 month` yazıyordu; yıllık planı güvenli biçimde temsil etmiyordu.
- Eski `sync_expired_premium_subscriptions` yalnız web aboneliklerine bakarak `profiles.is_premium=false` yazabiliyordu; mobil provider aktifken Premium'u kapatma riski vardı.
- `spend_user_credits` kullanıcı kontrollü `p_amount` kabul ediyordu. Pass 1 sonrası client EXECUTE kapatılır; Pass 2 bu sınırı ayrıca doğrular.

## Pass 2 değişiklikleri

### 1. Tek transaction Iyzico settlement

Yeni `public.settle_iyzico_commerce_order(...)` RPC'si aşağıdakileri tek PostgreSQL transaction'ında yapar:

- `commerce_orders` satırını `FOR UPDATE` ile kilitler,
- order kind / provider / token / payment id / amount / TRY bağını doğrular,
- aynı payment id'nin ikinci order'a bağlanmasını Pass 1 unique index'i ile engeller,
- kredi paketini veya Premium planını DB'den tekrar doğrular,
- profile kredi değişimini yapar,
- ledger / purchases / premium_subscriptions kaydını yazar,
- Premium cache'ini merkezi entitlement değerlendirmesiyle yeniler,
- en son order'ı `settled` yapar.

Herhangi bir adım hata verirse transaction tamamı rollback olur. Callback artık allocation RPC + ayrı `settleCommerceOrder` çağrısı yapmaz.

### 2. Legacy completion RPC daraltması

`complete_credit_purchase` ve `complete_premium_purchase` artık `service_role` tarafından çağrılamaz; yalnız DB owner (`postgres`) için bakım yolu olarak bırakılır. Uygulama settlement'ı yalnız yeni order-bound RPC üzerinden yapar.

### 3. Web + RevenueCat ortak Premium değerlendirmesi

`refresh_user_premium` web `premium_subscriptions` ile RevenueCat `premium_entitlements` için OR mantığı kullanır. Bir provider kapanırken diğeri aktifse `profiles.is_premium` kapanmaz.

`sync_expired_premium_subscriptions` web-only flag yazmak yerine merkezi `refresh_user_premium` fonksiyonunu kullanacak şekilde değiştirilir.

### 4. Aylık / yıllık web plan süresi

`premium_plans.duration_months` additive kolon olarak eklenir. Mevcut planlar güvenli varsayılan olarak `1` ay alır; yıllık plan satırı gerçek konfigürasyonda `12` yapılmalıdır. Fiyat ve plan seçimi hâlâ DB kaynaklıdır.

### 5. RevenueCat duplicate + out-of-order koruması

`premium_entitlements` için `last_event_at`, `last_event_rank`, `last_event_id` eklenir. Aynı event id tekrarında işlem yapılmaz. Daha eski bir event, daha yeni entitlement state'ini geri alamaz. Aynı timestamp'te `EXPIRATION` / refund gibi daha kesin terminal state'ler daha düşük öncelikli cancellation/billing event'leri tarafından ezilemez.

Desteklenen lifecycle tipleri bu geçişte:

- `INITIAL_PURCHASE`
- `RENEWAL`
- `CANCELLATION`
- `UNCANCELLATION`
- `BILLING_ISSUE`
- `EXPIRATION`
- `PRODUCT_CHANGE`
- `SUBSCRIPTION_PAUSED`
- `SUBSCRIPTION_EXTENDED`
- `REFUND_REVERSED`

`CANCELLATION + CUSTOMER_SUPPORT` refund/revoke olarak ele alınır. Normal cancellation erişimi `expires_at` sonuna kadar kesmez.

### 6. Client write surface daraltması

`authenticated` / `anon` için doğrudan write yetkileri şu hassas tablolardan kaldırılır:

- `credit_transactions`
- `purchases`
- `premium_subscriptions`

Pass 1 zaten `commerce_orders`, `premium_entitlements`, `commerce_provider_events` için doğrudan client erişimini kapatır. `profiles` tablosunda genel profil güncellemeleri korunur; `credits` ve `is_premium` trigger ile server-authoritative kalır.

### 7. Server-only secret boundary

`lib/server/commerce.ts` `server-only` olarak işaretlenir. `SUPABASE_SERVICE_ROLE_KEY` ve Iyzico secretları Client Component tarafından yanlışlıkla import edilirse Next.js build-time sınırı devreye girer.

### 8. Kredi marketi ve mobil Premium görünümü

Kredi marketi Premium varlığını yalnız web `premium_subscriptions` sorgusundan çıkarmak yerine server-refreshed `profiles.is_premium` cache'ini kullanır. RevenueCat Premium kullanıcısı web subscription satırı olmadığı için "Premium değil" görünmez.

Kredi bonus yüzdesi şimdilik mevcut web planına bağlı kalır. RevenueCat ürün → TEOSFER plan mapping'i gerçek Google Play product id'leri kesinleştiğinde ayrıca bağlanmalıdır; sahte mapping eklenmemiştir.

## Doğrulama dosyası

Migrationlardan sonra `supabase/tests/commerce_p0_pass2_catalog_verify.sql` çalıştırılabilir. Bu dosya uygulama verisini değiştirmez ve kritik grant/trigger/index/kolon sınırlarını assert eder.

## Bu geçişten sonra hâlâ dış ortamda doğrulanması gerekenler

1. Pass 1 + Pass 2 migrationlarının gerçek Supabase üzerinde uygulanması.
2. Catalog verify SQL'in `OK` dönmesi.
3. Iyzico sandbox ile gerçek callback: success, replay, concurrent callback, yanlış token, yanlış order, yanlış amount/currency/payment id.
4. Transaction fault testi: ledger/subscription insert'i hata verdiğinde profile/order değişimlerinin rollback olduğunun doğrulanması.
5. RevenueCat dashboard webhook Authorization + HMAC secret + entitlement key + gerçek product id allowlist kurulumu.
6. Android RevenueCat SDK: Supabase `user.id` -> RevenueCat `appUserID`; logout/login, device change ve restore purchases.
7. Gerçek aylık/yıllık Google Play product id'lerinin TEOSFER Premium planlarına eşlenmesi; mobile kredi bonusunun plan mapping'i üzerinden etkinleştirilmesi.
8. RevenueCat sandbox event matrisi: duplicate, out-of-order, cancellation, billing issue/grace, renewal, expiration, refund/revoke, product change, pause/extend.

## P0 kapanış durumu

Bu pass, kod ve DB transaction sınırını güçlendirir; ancak gerçek provider/webhook ve live Supabase testleri yapılmadan P0 "tamamlandı" olarak işaretlenmemelidir.
