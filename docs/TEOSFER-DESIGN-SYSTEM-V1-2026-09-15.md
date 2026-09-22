# TEOSFER Design System V1

## Ürün karakteri

TEOSFER öğrenci arayüzü üç ilkeyi birlikte taşır:

1. **Premium EdTech:** sade, rafine, güven veren yüzeyler.
2. **Akademik ciddiyet:** bilgi yoğunluğu kontrollü, hiyerarşi açık, dikkat dağıtıcı oyunlaştırma yok.
3. **Sağlıklı motivasyon:** ilerleme, seri, hedef, düello ve kişisel öneriler öğrencinin geri dönüş alışkanlığını destekler; manipülatif karanlık kalıplar kullanılmaz.

## Ana bilgi mimarisi

- **Bugün:** kişisel çalışma rotası ve bir sonraki en iyi aksiyon.
- **Keşfet:** Çalış / Denemeler / Gelişim / Plan.
- **Düello:** Arena; Can, Rating, Lig, Sıralama ve Ödüller aynı deneyimin modülleridir.
- **Profil:** hesap, sınav tercihi, Premium, Kredi, Ayarlar ve hesap işlemleri.

Mobil alt navigasyon ve desktop sidebar aynı dört destinasyonu korur.

## Marka

- Orijinal kullanıcı logosu: `assets/brand/TEOSFER-logo-original.png`.
- Uygulama için kırpılmış teknik varyant: `public/brand/teosfer-user-mark.png`.
- Amblem, kullanıcının sağladığı özgün TEOSFER işaretidir; şekli yeniden çizilmez. Arayüzde dairesel premium rozet içinde sunulur.
- Wordmark `TEO` açık ton + `SFER` amber olacak şekilde sade, tek kilitli ve yüksek okunabilirlikte kullanılır.
- Marka sarısı yalnız odak, ana CTA, aktif navigasyon ve başarı anlarında kullanılır.
- Slogan ikincil hiyerarşidedir: `SINAVINA HAZIR OL`.

## Renk rolleri

- **Amber / Gold:** marka, CTA, aktif durum, hedef.
- **Graphite / Deep Navy:** ana koyu yüzeyler.
- **Slate:** yardımcı metin ve nötr yüzeyler.
- **Emerald:** başarı / tamamlandı.
- **Rose:** hata / dikkat / tekrar.
- **Violet:** AI ve Premium.
- **Sky:** gelişim / analitik.

## Radius ve yüzey

- Küçük kontrol: 12–16 px.
- Navigasyon / orta kart: 18–24 px.
- Ana hero / büyük yüzey: 28–32 px.
- Gölgeler kısa ve yumuşaktır; içerik kartları “floating dashboard kit” görünümüne düşmez.

## Tipografi

- Plus Jakarta Sans korunur.
- Başlıklar `font-extrabold`, sıkı negatif tracking.
- Gövde metni 500 ağırlıkta ve yüksek okunabilirlikte.
- Kicker/eyebrow alanları küçük, uppercase ve kontrollü tracking kullanır.

## Etkileşim

- Hover hareketi en fazla 1 px yükselme.
- Active state hafif scale ile fiziksel geri bildirim verir.
- Animasyon yalnız başarı, ilerleme ve kritik aksiyonlarda kullanılmalıdır.
- `prefers-reduced-motion` her zaman korunur.

## Mobil

- Desktop sidebar mobilde kullanılmaz.
- Dört ana alt sekme sabittir.
- Alt navigasyon opak yüzeydir; metin ve ikonlar kontrastlıdır.
- Yatay overflow kabul edilmez.
- Dokunma hedefi 44 px altına düşmez.

## Dondurulmuş tasarım kararı

Ana navigasyon bundan sonra yeniden açılmaz:

**BUGÜN · KEŞFET · DÜELLO · PROFİL**
