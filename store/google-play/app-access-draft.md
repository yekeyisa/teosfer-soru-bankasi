# TEOSFER — Google Play inceleme erişimi hazırlık taslağı

TEOSFER'in önemli bölümleri oturum ve bazı durumlarda Premium/kredi erişimi gerektirir. Play review için Console'da sürekli geçerli, konumdan bağımsız bir demo/reviewer hesabı verilmelidir.

## Console'a girilecek erişim açıklaması taslağı

**Instruction name:** TEOSFER reviewer access

**Username / email:** `<PLAY_REVIEW_DEMO_EMAIL>`

**Password:** `<PLAY_REVIEW_DEMO_PASSWORD>`

**Other instructions (English):**

> Sign in with the reusable review account above. The account must remain active throughout review and must not require one-time passwords or location-dependent verification. Use the bottom navigation to access Today, Discover, Duel and Profile. Premium/credit-restricted areas must be preconfigured on this review account so Google Play reviewers can inspect the complete app without making a real purchase. Account deletion is available under Profile > Settings > Delete Account; do not delete the shared reviewer account during routine review unless specifically testing that policy flow.

## Release günü yapılacaklar

- Production Supabase üzerinde yalnız Play review için ayrı hesap oluştur.
- Hesapta gerekiyorsa review amacıyla Premium/test erişimini kontrollü server-side admin yoluyla tanımla; client flag veya sahte purchase kullanma.
- Hesapta gerçek kişisel veri kullanma.
- MFA / tek kullanımlık kod / konum bağımlı giriş kullanma.
- Şifreyi repository, `.env` veya bu dosyaya yazma; yalnız Play Console Sign-in details alanına gir.
- Review tamamlanana kadar hesabın parolasını değiştirme veya hesabı silme.
