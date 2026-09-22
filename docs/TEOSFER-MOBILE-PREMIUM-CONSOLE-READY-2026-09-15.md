# TEOSFER — Mobil Premium Console-Ready Hazırlığı

Tarih: 2026-09-15
Başlangıç checkpoint: `6f9100d`

## Amaç

Google Play Console hesabı ve gerçek mağaza ürünleri henüz oluşturulmadan Android Premium akışını sonradan bağlanabilir hale getirmek. Gerçek mağaza kimlikleri, public SDK key ve webhook secret değerleri bu değişiklikte uydurulmaz veya kaynak koda gömülmez.

## Hazırlanan mimari

- Android paket adı: `com.teosfer.app`
- Web Premium ödeme sağlayıcısı: Iyzico
- Android Premium ödeme sağlayıcısı: Google Play Billing -> RevenueCat
- RevenueCat App User ID: Supabase `auth.user.id` UUID
- Premium entitlement anahtarı: `premium`
- Yetki kaynağı: TEOSFER sunucu tarafı `profiles.is_premium` / provider entitlement kayıtları
- RevenueCat `CustomerInfo`: yalnız satın alma/restore sonrası UI sinyali; yetkilendirme kaynağı değildir.
- Hesap çıkışında RevenueCat `logOut()` çağrılmaz. Yeni Supabase kullanıcısı geldiğinde custom UUID ile `logIn()` kullanılır; anonim RevenueCat kimliği üretilmez.

## Mobil Premium plan haklarının normalize edilmesi

`apply_revenuecat_subscription_event_v2` doğrulanmış RevenueCat eventini mevcut P0 event-ordering/idempotency katmanından geçirir ve gerçek ürün kimliğini sunucu ortamındaki product->plan eşlemesine göre `premium_monthly` veya `premium_annual` planına bağlar.

RevenueCat entitlement daha sonra `premium_subscriptions` tablosuna provider=`revenuecat` olarak normalize edilir. Böylece web ve mobil Premium aynı sunucu modelinden:

- aylık 150 kredi hakedişi,
- kredi paketlerinde %15 plan bonusu,
- merkezi Premium değerlendirmesi

alır.

Her RevenueCat billing `transaction_id` ayrı bir normalize abonelik dönemi olarak saklanır; `original_transaction_id` ise bütün zincirin kullanıcı sahipliğini korur. Böylece aylık yenileme yeni bir 1 aylık dönem ve 150 kredi hakedişi oluşturur, yıllık satın alma ise 12 aylık snapshot ile her ay 150 kredi verir. Yıllık yenileme de yeni bir 12 aylık billing dönemi olur. Bu model, aboneliği bittikten aylar sonra yeniden başlayan kullanıcıya aradaki kullanılmayan aylar için yanlış kredi backfill edilmesini önler. Duplicate webhook veya tekrar sync aynı `(subscription_id, period_index)` kaydını ikinci kez kredilendiremez.

## Android kredi paketleri

Premium abonelikten ayrı olan tüketilebilir kredi paketleri bu aşamada Google Play one-time-product olarak kurulmamıştır. Android native uygulama bu nedenle Iyzico/web kredi checkout'unu açmaz ve fail-closed kalır.

Mobil kredi paketi satışı istenirse ayrı bir aşamada Google Play one-time products + RevenueCat `NON_RENEWING_PURCHASE`/server fulfillment akışı kurulmalıdır. O zamana kadar Android'de mevcut krediler kullanılabilir ancak native kredi satın alma kapalıdır.

## Proje sonunda gerçek Console bağlantısı

1. Google Play Console geliştirici hesabını aç ve TEOSFER uygulamasını `com.teosfer.app` paketiyle oluştur.
2. Aylık ve yıllık gerçek abonelik/base-plan yapılarını oluştur.
3. RevenueCat projesinde Android app'i Play Console'a bağla.
4. RevenueCat entitlement: `premium`.
5. RevenueCat current/default offering içine aylık ve yıllık package ekle.
6. Restore Behavior: TEOSFER hesap modeline uygun şekilde satın almayı ilk custom App User ID ile bağlı tutacak davranışı seç.
7. Resmî Capacitor SDK'yı kur:

   ```bash
   npm install @revenuecat/purchases-capacitor
   npx cap sync
   ```

8. Android public RevenueCat SDK key'i ve server webhook ayarlarını gerçek deployment environment'a ekle.
9. RevenueCat webhook URL'sini `/api/revenuecat/webhook` endpoint'ine bağla ve Authorization header değerini `REVENUECAT_WEBHOOK_AUTH` ile birebir aynı gir.
10. AAB oluştur, Play Internal Testing track'ine yükle.
11. Gerçek test hesabıyla aylık satın alma, yıllık satın alma, restore, renewal, cancellation, billing issue/expiry ve hesap/cihaz değişimi akışlarını doğrula.
12. Bu dış-provider testleri geçmeden mağaza yayınına çıkma.

## Son aşamada girilecek environment değerleri

İstemci/public:

```text
NEXT_PUBLIC_REVENUECAT_ANDROID_API_KEY=<RevenueCat Android public SDK key>
NEXT_PUBLIC_REVENUECAT_ENTITLEMENT_KEY=premium
```

Sunucu/private:

```text
REVENUECAT_WEBHOOK_AUTH=Bearer <strong random webhook authorization secret>
REVENUECAT_WEBHOOK_HMAC_SECRET=<RevenueCat webhook signature secret>
REVENUECAT_ENTITLEMENT_KEY=premium
REVENUECAT_PRODUCT_PLAN_MAP=<REAL_MONTHLY_PRODUCT_ID>=premium_monthly,<REAL_ANNUAL_PRODUCT_ID>=premium_annual
```

İsteğe bağlı defense-in-depth:

```text
REVENUECAT_ALLOWED_PRODUCT_IDS=<REAL_MONTHLY_PRODUCT_ID>,<REAL_ANNUAL_PRODUCT_ID>
```

Gerçek product ID değerleri Play Console / RevenueCat oluşturulmadan önce yazılmamalıdır.

## Android Activity

RevenueCat/Google Play ödeme akışının banka/3DS uygulaması gibi dış Activity geçişlerinden güvenli dönmesi için `MainActivity` launch mode `singleTop` olarak hazırlanmıştır. Önceki `singleTask` kullanılmaz.

## Bu aşamada doğrulanamayacak dış bağımlılıklar

Play Console hesabı açılmadığı için şu maddeler ancak proje sonunda doğrulanabilir:

- gerçek Google Play product/base-plan ID'leri,
- gerçek RevenueCat Android public key,
- Google Play <-> RevenueCat servis bağlantısı,
- gerçek Play Billing purchase token,
- gerçek webhook teslimatı ve RevenueCat hesabında webhook özelliğinin etkin olması,
- restore/renew/cancel/refund davranışları,
- Play Internal Testing AAB kurulumu ve mağaza onayı.

Kod ve DB hazırlığı bu değerleri sonradan environment/config üzerinden kabul edecek şekilde yapılmıştır; gerçek sağlayıcı doğrulaması yapılmış gibi raporlanmamalıdır.
