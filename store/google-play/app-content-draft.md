# TEOSFER — Google Play App Content hazırlık taslağı

Nihai seçimler Play Console'daki güncel sorulara göre yapılmalıdır.

## Ads declaration

TEOSFER Android uygulamasında ödüllü reklam altyapısı (AdMob) vardır. Production'da etkinleştirilecekse **Contains ads = Yes** beyanı yapılmalıdır. Reklam gösterimi Premium/özellik mantığıyla sınırlı olsa bile üçüncü taraf reklam SDK'sı üzerinden reklam sunuluyorsa ads declaration doğru verilmelidir.

## App access

Uygulamanın ana öğrenci bölümleri giriş gerektirir; bazı içerikler Premium/kredi ile sınırlıdır. `app-access-draft.md` içindeki kalıcı reviewer hesabı ve English instructions Play Console'a girilmelidir.

## Target audience

Ürün DKAB ÖABT, DHBT ve MBSTS sınavlarına hazırlanan adaylara yöneliktir ve mevcut ürün tasarımı çocuklara özel olarak tasarlanmamıştır. Nihai yaş grubu seçimi gerçek pazarlama/dağıtım hedefiyle uyumlu yapılmalı; 13 yaş altı bir hedef kitle seçilecekse Google Play Families şartları ayrıca devreye girer.

## Privacy policy

Production URL: `https://<production-host>/marketing/gizlilik-politikasi`

## Account deletion

Production URL: `https://<production-host>/marketing/hesap-silme`

In-app path: `Profil → Ayarlar → Hesabı Sil`

## Content rating

`content-rating-draft.md` hazırlık notlarını kullan; gerçek question bankası ve production reklam ayarlarıyla IARC formunu son kez doğrula.

## Permissions

Mevcut Android manifest kaynak seviyesinde yalnız `android.permission.INTERNET` ister. Final merged release manifest de AAB üretildikten sonra kontrol edilmelidir; plugin manifest merge'i ek permission getirebilir.
