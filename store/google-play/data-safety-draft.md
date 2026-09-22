# TEOSFER — Google Play Data Safety hazırlık taslağı

Bu belge Play Console formunun yerine geçmez. Form, yayın gününde gerçek production SDK/provider yapılandırmasına göre son kez doğrulanmalıdır.

## Uygulamanın bildiğimiz veri akışları

| Veri sınıfı | TEOSFER kullanım amacı | Kaynak / işlemci | Launch kontrolü |
|---|---|---|---|
| E-posta adresi | Hesap oluşturma, oturum, hesap güvenliği, destek | Supabase Auth | Zorunlu hesap verisi |
| Ad-soyad / profil bilgisi | Profil ve uygulama kişiselleştirmesi | Supabase | Kullanıcı düzenleyebilir |
| Sınav tercihi ve çalışma hedefleri | Çalışma planı / içerik kişiselleştirmesi | Supabase | Hesaba bağlı |
| Soru/test/deneme performansı | Sonuç, gelişim, hata defteri, çalışma analizi | Supabase | Hesaba bağlı |
| Notlar / hata kayıtları | Kullanıcının çalışma geçmişi | Supabase | Hesaba bağlı |
| Düello sonucu/rating | Rekabet ve sıralama | Supabase | Hesaba bağlı |
| Kredi hareketleri ve entitlement durumu | Dijital ürün erişimi ve muhasebe tutarlılığı | Supabase + Iyzico/RevenueCat/Google Play | Server-authoritative |
| Ödeme işlem kimlikleri | Ödeme doğrulama, replay/idempotency, destek | Iyzico / Google Play / RevenueCat | Kart bilgisi TEOSFER'de saklanmamalı |
| Reklam/device identifiers | Ödüllü reklam sunumu için SDK tarafından işlenebilir | Google Mobile Ads / AdMob | Consent ve gerçek production ayarları yayın öncesi doğrulanmalı |
| Teknik servis logları | Güvenlik, hata ayıklama, hizmet işletimi | Hosting/Supabase/provider altyapısı | Saklama ve sağlayıcı politikaları doğrulanmalı |

## Data Safety formunda özellikle kontrol edilecekler

- Kullanıcının TEOSFER hesabı vardır ve hesap oluşturma özelliği bulunur.
- Uygulama içi hesap silme yolu: `Profil → Ayarlar → Hesabı Sil`.
- Harici hesap silme web kaynağı: `/marketing/hesap-silme` production URL'si.
- Gizlilik politikası URL'si: `/marketing/gizlilik-politikasi` production URL'si.
- Veri aktarımı HTTPS üzerinden yapılır.
- Kart numarası/CVV gibi ham ödeme kartı verileri TEOSFER sunucularında tutulmamalıdır; ödeme sağlayıcısı tarafından işlenir.
- AdMob kullanılıyorsa Google Mobile Ads SDK'nın gerçek production veri toplama davranışı ve gerekli consent akışı yayın gününde Google'ın güncel Data Safety rehberine göre beyan edilmelidir.
- RevenueCat ve Google Play dijital satın alma kimliklerinin kullanım amacı "app functionality / account management / fraud prevention" kapsamlarıyla yayın günündeki form seçeneklerine göre eşleştirilmelidir.
- Yasal yükümlülük veya dolandırıcılık önleme için tutulacak finansal/audit kayıtları gizlilik politikasındaki saklama açıklamasıyla tutarlı olmalıdır.

## Account deletion kabul kriteri

1. Giriş yapmış öğrenci Ayarlar'dan silme talebini doğrudan başlatabilir.
2. Kullanıcıya aktif Google Play aboneliğinin mağaza üzerinden ayrıca iptal edilmesi gerektiği açıkça gösterilir.
3. RevenueCat App User ID server-side secret API ile silinir; ardından Auth kullanıcısı service-role admin API ile silinir. Client `user_id` seçemez.
4. `auth.users(id)` referanslı kullanıcı tablolarının `ON DELETE CASCADE` / gerekli audit tablolarında `SET NULL` davranışı staging DB'de doğrulanır.
5. Uygulamaya erişemeyen kullanıcı production web sayfasındaki destek yolu üzerinden talep gönderebilir.
