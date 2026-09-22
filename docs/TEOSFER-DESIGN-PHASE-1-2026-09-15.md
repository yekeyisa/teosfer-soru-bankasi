# TEOSFER — Öğrenci Tasarım Fazı 1

Tarih: 2026-09-15
Kaynak: Kullanıcının bu oturumda yüklediği mevcut TEOSFER proje kodu.

## Kapsam

Bu faz öğrenci ürününün `Bugün` ve `Keşfet` yüzeylerini gerçek proje kodu üzerinde düzenler. Ödeme, deneme oturumu, soru içeriği güvenliği, Supabase yetkileri ve mevcut commerce akışları değiştirilmedi.

## Bugün

- `/panel` tekrar kullanılabilir dashboard bileşenleriyle tek hiyerarşide toplandı.
- Hero alanında aktif sınav, günlük dakika hedefi, server profilinden streak ve hedef puan görünür hale getirildi.
- Birincil CTA `Bugünkü Plan`, ikincil CTA `Keşfet` olarak netleştirildi.
- Günlük 10, AI Koç ve Hata Tekrarları `Bugünün görevleri` bölümünde toplandı.
- Zayıf Branşa Hızlı Müdahale, streak ve Düello `Kişisel müdahale` katmanına alındı.
- Ana sayfadaki localStorage streak kullanımı kaldırıldı; profilin `streak_days` değeri esas alınır.
- Doğrulanmış sınav takvimi bulunmadığı için sahte geri sayım eklenmedi.

## Keşfet

- Keşfet hero alanı Bugün ekranıyla aynı ürün diliyle yeniden kuruldu.
- Aktif sınav bağlamı görünür tutuldu.
- Branş Testleri / Genel Denemeler / Branş Denemeleri birincil çalışma katmanında ayrıştırıldı.
- Hata Defteri / Gelişim / Aylık Program ikinci katmanda toplandı.
- `Tüm İçerikler` için yeni `/panel/icerikler` katalog ekranı eklendi.
- Masaüstü sidebar, mobil alt navigasyon ve panel header yeni katalog route'unu doğru bölüm altında tanır.
- Header'daki işlevsiz bildirim butonu ayarlara yönlenen gerçek bir aksiyona dönüştürüldü.

## Teknik notlar

- Auth profil tipi mevcut DB alanlarıyla uyumlu olacak şekilde `target_score`, `daily_minutes_target`, `daily_study_hours` ve `weekly_study_days` alanlarıyla genişletildi.
- Değiştirilen TS/TSX dosyaları TypeScript `transpileModule` ile sözdizimi düzeyinde doğrulandı.
- Değiştirilen dosyalarda trailing whitespace bulunmadığı kontrol edildi.
- Sandbox'ta dependency kurulumu zaman aşımına uğradığı için tam `npm run lint` / `next build` doğrulaması yapılmadı. Kullanıcının yerel projesinde çalıştırılmalıdır.
