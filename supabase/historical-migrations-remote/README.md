# Historical Remote Migrations

Bu klasör yalnızca tarihsel referans/arşiv amacıyla tutulur.

## Önemli

- Bu klasördeki `.remote.sql` dosyaları `supabase/migrations/` altında değildir.
- Bu nedenle Supabase CLI tarafından migration olarak uygulanmaz.
- Dosyalar production veritabanında geçmişte gerçekten uygulanmış olan orijinal remote SQL sürümlerini korur.
- `supabase/migrations/` altındaki karşılıklarında fresh/empty database bootstrap güvenliği için ek korumalar bulunabilir.
- Bu arşiv dosyaları yeni migration oluşturmak için doğrudan kopyalanmamalı veya yeniden çalıştırılmamalıdır.
- Production migration geçmişini değiştirmek amacıyla bu dosyaların adı, timestamp'i veya içeriği kullanılmamalıdır.

## Amaç

Bu klasörün amacı:

1. Production'da geçmişte uygulanmış SQL'in özgün halini korumak.
2. Local/fresh database için düzeltilmiş migration sürümleriyle tarihsel remote sürümler arasındaki farkı izlenebilir tutmak.
3. Migration history reconciliation sırasında denetim izi sağlamaktır.

Aktif ve uygulanabilir migration'ların tek kaynağı:

`supabase/migrations/`
