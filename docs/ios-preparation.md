# iOS hazırlığı

HTTPS uygulama adresi eklendi. RevenueCat yardımcısı platforma göre Android veya Apple public SDK anahtarını seçer; iOS kredi ürünleri ayrı eşleştirilir. Android akışı korunmuştur. iOS satın alma ekranlarının mevcut engeli, Apple sandbox doğrulaması tamamlanıncaya kadar korunmuştur.

Gerekli gerçek bilgiler:

- `NEXT_PUBLIC_REVENUECAT_IOS_API_KEY`: RevenueCat Apple public SDK anahtarı (`appl_...`). Secret API anahtarı kullanma.
- `NEXT_PUBLIC_REVENUECAT_IOS_CREDIT_PRODUCT_MAP`: `apple_urun_id=pkg_test,...` formatında gerçek App Store ürünleri.
- `TEOSFER_ADMOB_IOS_APP_ID`: AdMob'da iOS uygulamasına ait `ca-app-pub-...~...` kimliği. Android kimliğini kullanma.

Bu bilgiler ortam değişkenlerine eklendikten sonra `node scripts/prepare-ios.mjs --write` gerçek reklam kimliğini Info.plist içine yazar. `npx cap sync ios` sonrasında Mac/Xcode üzerinde imzalama, provisioning, gizlilik manifestleri, ATT/UMP gereksinimleri ve satın alma sandbox testleri tamamlanmalıdır. iOS mağaza yayımı yapılmadı. Gerçek kimlikler yokken hazır olduğu söylenmemelidir.
