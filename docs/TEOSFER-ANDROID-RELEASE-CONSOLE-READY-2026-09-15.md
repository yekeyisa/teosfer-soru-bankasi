# TEOSFER — Android Release / AAB Console-Ready

Tarih: 2026-09-15
Başlangıç checkpoint: `1aa9827`

## Amaç

Google Play Console hesabı henüz açılmadan Android release katmanını güvenli biçimde hazırlamak. Bu aşama gerçek Play ürünleri, RevenueCat key'leri, AdMob kimlikleri veya upload keystore uydurmaz. Bunlar proje sonunda gerçek sağlayıcı hesaplarından girilir.

## Bu aşamada hazırlananlar

- Android package/application id `com.teosfer.app` korunur.
- `versionCode` ve `versionName` release sırasında environment üzerinden verilir.
- Upload signing bilgileri kaynak koda yazılmaz; environment üzerinden alınır.
- `.jks` / `.keystore` dosyaları Git dışında tutulur.
- Release Gradle akışı eksik signing veya gerçek AdMob app ID ile fail-closed olur.
- Debug build Google test AdMob app ID'sini kullanabilir; release build gerçek `TEOSFER_ADMOB_ANDROID_APP_ID` ister.
- Ödüllü reklam birim kimliği production bundle'a hard-code edilmez. `NEXT_PUBLIC_ADMOB_ANDROID_REWARDED_AD_ID` deployment environment'ından gelir. Production'da kimlik yoksa ödüllü reklam butonu gösterilmez.
- Android backup kapatılır.
- Release build cleartext HTTP trafiğini kapatır; debug build yerel geliştirme için cleartext'e izin verebilir.
- Eski `public/index.html` içindeki sabit Vercel yönlendirmesi kaldırılır. `CAPACITOR_SERVER_URL` doğru üretilmeden uygulama başka bir uzak adrese kendiliğinden gitmez.
- Kaynak, store-build ve deployment ortamı için otomatik release-readiness kontrol script'i eklenir.

## Şimdi çalıştırılabilecek kontrol

Gerçek Console/secret gerekmeden kaynak hazırlığını doğrular:

```bash
npm run android:release:check
```

Bu kontrol yalnız statik/source hazırlığını doğrular; Google Play veya RevenueCat dış entegrasyonunun çalıştığını iddia etmez.

## Console açıldığında store-build environment

Aşağıdaki değerler gerçek verilerle aynı terminal oturumunda verilir:

```text
CAPACITOR_SERVER_URL=https://<production-app-host>
TEOSFER_VERSION_CODE=<monotonik pozitif integer>
TEOSFER_VERSION_NAME=<örn. 1.0.0>
TEOSFER_UPLOAD_STORE_FILE=<absolute path to upload keystore>
TEOSFER_UPLOAD_STORE_PASSWORD=<secret>
TEOSFER_UPLOAD_KEY_ALIAS=<alias>
TEOSFER_UPLOAD_KEY_PASSWORD=<secret>
TEOSFER_ADMOB_ANDROID_APP_ID=<real ca-app-pub-...~...>
```

Sonra:

```bash
npm run android:sync
npm run android:release:check:store
```

Store check `CAPACITOR_SERVER_URL` ile generated `android/app/src/main/assets/capacitor.config.json` URL'sinin eşleşmesini de kontrol eder.

Gerçek uploadable AAB yalnız tüm store değerleri mevcutken oluşturulmalıdır:

```powershell
cd android
.\gradlew.bat bundleRelease
```

Çıktı normalde:

```text
android/app/build/outputs/bundle/release/app-release.aab
```

## Console olmadan release derleme testi

Kaynakların `release` varyantında compile olup olmadığını, gerçek signing/AdMob bilgisi olmadan test etmek gerekirse yalnız yerel doğrulama için:

```powershell
cd android
.\gradlew.bat bundleRelease -PteosferReleaseCompileOnly=true
```

Bu mod signing ve production AdMob kontrolünü kasıtlı olarak atlar. Üretilen dosya **Play Console'a yüklenmemelidir**.

## Production deployment environment

Android wrapper'ın açtığı Next.js deployment için ayrıca gerçek provider değerleri gerekir:

```text
NEXT_PUBLIC_REVENUECAT_ANDROID_API_KEY=<RevenueCat Android public SDK key>
NEXT_PUBLIC_REVENUECAT_ENTITLEMENT_KEY=premium
NEXT_PUBLIC_ADMOB_ANDROID_REWARDED_AD_ID=<real rewarded unit id>
NEXT_PUBLIC_ADMOB_TEST_MODE=false

REVENUECAT_WEBHOOK_AUTH=<secret>
REVENUECAT_WEBHOOK_HMAC_SECRET=<secret>
REVENUECAT_ENTITLEMENT_KEY=premium
REVENUECAT_PRODUCT_PLAN_MAP=<real-monthly>=premium_monthly,<real-annual>=premium_annual
IYZICO_API_KEY=<production>
IYZICO_SECRET_KEY=<production>
IYZICO_URI=<production HTTPS endpoint>
NEXT_PUBLIC_APP_URL=https://<production-app-host>
```

Bu katmanı kontrol etmek için deployment ortamında:

```bash
npm run android:release:check:deployment
```

## Upload key

Upload key Console hesabından bağımsız olarak önceden hazırlanabilir. Private key'in sohbet/artifact üzerinden taşınmaması için repository yalnız güvenli yerel üretim script'ini içerir:

```powershell
npm run android:upload-key:create
```

Script varsayılan olarak private keystore'u `%USERPROFILE%\.teosfer\signing` altında, repository dışında oluşturur ve public upload certificate'i aynı dizine çıkarır. Parolalar script tarafından kaydedilmez. Repository `.jks` ve `.keystore` dosyalarını ignore eder; parolalar hiçbir `.env`, source file veya Git commit'ine eklenmemelidir.

Gerçek provider/deployment değerleri hazır olduğunda final signed AAB tek komutla üretilebilir:

```powershell
npm run android:store:bundle
```

Bu script typecheck/lint/build/sync/store/deployment gate'lerini çalıştırmadan signed AAB üretmez.

## AdMob

Mevcut Google test IDs yalnız debug/non-production kullanım içindir. Gerçek yayın öncesi:

1. gerçek Android AdMob app ID,
2. gerçek rewarded ad unit ID,
3. production test mode = false

zorunlu olarak sağlanmalıdır. Eksik production rewarded ID durumunda uygulama ödüllü reklam özelliğini fail-closed gizler.

## Final Play bağlantısında dışarıda kalanlar

Aşağıdakiler ancak gerçek Google/RevenueCat hesapları açıldıktan sonra doğrulanabilir:

- Play App Signing / upload key kaydı,
- gerçek subscription/base-plan ID'leri,
- RevenueCat Google Play servis bağlantısı,
- gerçek Android public SDK key,
- gerçek purchase token ve webhook teslimatı,
- AdMob production IDs,
- Internal Testing AAB yükleme ve cihaz kurulumu,
- purchase / restore / renewal / cancel / refund / billing issue testleri,
- yayın tarihindeki güncel Google Play policy ve target-SDK kontrolleri.

Bu dış maddeler geçmeden "Play yayını tamamen doğrulandı" denmemelidir.
