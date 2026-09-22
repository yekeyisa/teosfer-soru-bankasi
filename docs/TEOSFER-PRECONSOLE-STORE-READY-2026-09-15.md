# TEOSFER — Pre-Console Store-Ready Preparation

Baseline: `ff7ba62` — Complete final production and release hardening

Amaç: Google Play Console ücreti ödenmeden ve gerçek Play/RevenueCat/AdMob ürünleri bağlanmadan yapılabilecek launch hazırlıklarını tamamlamak.

## Tamamlanan pre-console hazırlıkları

- Android package: `com.teosfer.app`.
- `compileSdkVersion = 36`, `targetSdkVersion = 36`; 31 Ağustos 2026 sonrası yeni Play gönderimleri için API 36 şartına hazır.
- Release signing environment tabanlı ve fail-closed.
- Upload keystore repository dışında üretmek için `scripts/create-upload-key.ps1` hazır.
- Gerçek provider/env değerleri girildiğinde typecheck/lint/build/sync/config gate/signed AAB zincirini tek komutta çalıştıran `scripts/build-android-store-release.ps1` hazır.
- Google Play 512×512 app icon hazır: `store/google-play/assets/app-icon-512.png`.
- Google Play 1024×500 feature graphic hazır: `store/google-play/assets/feature-graphic-1024x500.png`.
- Android launcher icon ve splash kaynakları mevcut TEOSFER marka görseline geçirildi.
- Next.js `app/icon.png` ve favicon TEOSFER markasına geçirildi.
- Türkçe mağaza adı/kısa açıklama/tam açıklama taslağı hazır.
- İlk release notes taslağı hazır.
- Data Safety hazırlık matrisi hazır.
- Content Rating hazırlık notları hazır.
- Gerçek build'den alınacak Play Store ekran görüntüleri için sahne listesi hazır.
- Google Play account deletion politikası için uygulama içi silme yolu eklendi.
- Uygulamaya erişemeyen kullanıcı için public web hesap-silme kaynağı eklendi.
- Gizlilik politikası hesap/veri silme kaynağına bağlandı.
- Account deletion FK davranışını staging/remote DB'de doğrulayan SQL testi eklendi.

## Upload key — şimdi yapılabilir, Console gerekmez

Windows/PowerShell'de proje kökünde:

```powershell
npm run android:upload-key:create
```

Script private key'i varsayılan olarak repository dışında `%USERPROFILE%\.teosfer\signing` altında oluşturur. Parolaları script kaydetmez; `keytool` etkileşimli ister. Parolaları bir parola yöneticisinde saklayın.

Oluşacaklar:

- `teosfer-upload.jks` — gizli/private, paylaşmayın.
- `teosfer-upload-certificate.pem` — public sertifika; Play Console istediğinde yüklenebilir.

## Signed production AAB — gerçek provider değerleri gelince tek komut

Console açılmadan gerçek Google Play product ID'leri ve RevenueCat/AdMob bağlantısı olmadığı için production AAB şu anda sahte değerlerle üretilmez. Gerekli gerçek env'ler sağlandığında:

```powershell
npm run android:store:bundle
```

Script sırasıyla:

1. Java 21 kontrolü,
2. `npm run typecheck`,
3. `npm run lint`,
4. `npm run build`,
5. `npm run android:sync`,
6. `android:release:check:store`,
7. `android:release:check:deployment`,
8. gerçek signed `bundleRelease`,
9. AAB kopyalama + SHA-256

adımlarını çalıştırır.

## Google Play account deletion launch gate

TEOSFER hesap oluşturduğu için aşağıdakiler release öncesi zorunlu kabul edilir:

- In-app: `Profil → Ayarlar → Hesabı Sil`.
- Web resource: `https://<production-host>/marketing/hesap-silme`.
- Play Console Data Safety formuna bu web URL'si girilir.
- Staging/remote DB'de `supabase/tests/account_deletion_readiness_verify.sql` PASS olmalıdır.
- Aktif Play aboneliği olan kullanıcıya mağaza aboneliğinin ayrıca iptal edilmesi gerektiği açıkça gösterilir.

## Play Console açılmadan bilerek tamamlanamayanlar

Not: 30 Eylül 2026 itibarıyla Play package name registration zorunluluğu devreye girer; Console açıldığında `com.teosfer.app` identity/package registration adımı atlanmamalıdır.

Bunlar sahte değerlerle kapatılmayacaktır:

- Google Play Developer account ve identity/package registration.
- Play App Signing aktivasyonu.
- Gerçek subscription product/base-plan ID'leri.
- Gerçek one-time kredi product ID'leri.
- RevenueCat Google Play credentials / gerçek Android SDK key / server-only customer deletion secret API key.
- RevenueCat offering/package/product bağları.
- Play RTDN / Pub/Sub gerçek bağlantısı.
- Gerçek AdMob app ID ve rewarded unit ID.
- Internal Testing üzerinden gerçek Play Billing purchase/restore/refund/renewal testleri.
- Gerçek provider değerleriyle final signed uploadable AAB.

Bu maddeler dışında yeni bir mimari geliştirme planlanmamalıdır; release günü config + gerçek store/provider validation yapılmalıdır.
