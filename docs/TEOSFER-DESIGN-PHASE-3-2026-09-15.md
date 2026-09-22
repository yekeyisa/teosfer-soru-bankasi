# TEOSFER — Tasarım Faz 3: Düello

Bu faz, checkpoint `40dfa03` üzerinden yalnızca Düello deneyimini ve istemci tarafındaki kural sunumunu düzenler. Mevcut Supabase RPC akışları, skor/ödül/rating otoritesi ve eşleşme backend'i yeniden yazılmamıştır.

## Düzeltilen ürün kuralları

- Düello: 10 soru, soru başına 25 saniye, doğru cevap +20, maksimum 200 puan.
- Giriş kaynağı: 3 veya daha fazla can varsa 3 can; 0/1/2 can varsa mevcut canlar korunur ve 9 kredi kullanılır.
- Can üst sınırı 5, ödüllü reklam can kazanımı +3 olarak korunur.
- İnsan rakip önceliği ve yaklaşık 8 saniye sonrası sistem rakibi davranışı arayüzde açıkça anlatılır.
- Sistem rakibi server state üzerinden ayırt edilebildiğinde eşleşme, aktif maç ve sonuç ekranlarında açıkça “Sistem Rakibi” olarak gösterilir.
- Rating başlangıç değeri, soru sayısı, süre, puan, can/kredi kuralları `DUEL_RULES` üzerinden tek kaynaktan okunur.

## UX değişiklikleri

- Lobby'deki eski 15 saniye ve 5 can metinleri kaldırıldı.
- 3/4 canı olan kullanıcının istemci tarafından hatalı biçimde engellenmesi giderildi.
- Düello giriş ekranlarında hangi kaynağın kullanılacağı net gösterilir.
- Yanlış `/giris` yönlendirmeleri mevcut `/sign-in` rotasına düzeltildi.
- Eşleşme bekleme ekranı insan-rakip önceliğini ve sistem eşleşmesi fallback'ini açıklar.
- Sonuç ekranında iptal edilmiş düello mağlubiyet gibi gösterilmez.
- Sonuç ekranına lig adı eklenir; sıralama ekranında mevcut lig ve bir sonraki lige kalan rating görünür.
- Aktif maçta sistem rakibi açık bir “Sistem” etiketiyle ayrıştırılır.

## Değiştirilmeyen otorite alanları

- `create_duel`, `find_duel_match`, `submit_duel_answer`, `finish_duel_reward` ve diğer Düello RPC'leri değiştirilmedi.
- Skor, kazanan, ödül ve rating hesapları istemciye taşınmadı.
- Aynı düelloda yeniden bağlanma/ücretlendirme gibi server idempotency davranışları bu fazda yeniden uygulanmadı.

## Doğrulama

Bu çalışma ortamında değişen TSX dosyaları TypeScript parser ile sözdizimi açısından kontrol edildi. Tam `npm run typecheck`, `npm run lint` ve `npm run build` doğrulaması bağımlılıkların eksiksiz kurulu olduğu gerçek proje ortamında yapılmalıdır.
