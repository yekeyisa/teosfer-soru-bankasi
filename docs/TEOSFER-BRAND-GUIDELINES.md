# TEOSFER MARKA KİMLİĞİ VE KULLANIM STANDARTLARI

**Durum:** Resmî ürün marka standardı  
**Kapsam:** Web, öğrenci paneli, Android uygulaması, mağaza varlıkları, splash, favicon ve pazarlama yüzeyleri

Bu doküman TEOSFER markasının dijital arayüzlerde doğru, ölçeklenebilir ve tutarlı kullanımını tanımlar. Yazılım, tasarım ve ürün ekipleri yeni bir marka yüzeyi üretirken bu dokümanı temel referans olarak kullanır.

---

## 1. Marka mimarisi

TEOSFER marka sistemi üç ayrı unsurdan oluşur. Bu unsurlar tek bir görsele gömülmez; kullanım bağlamına göre modüler biçimde birleştirilir.

### 1.1 Amblem — Icon Only

- Siyah/koyu zemin üzerinde altın çerçeveli dairesel form.
- Merkezde stilize altın **T** işareti.
- Tek başına marka tanımlayıcısı olarak kullanılabilir.
- App icon, favicon, küçük profil yüzeyi ve dar mobil alanlarda öncelikli markadır.
- Amblemin içine **TEOSFER**, sınav adı veya slogan eklenmez.

### 1.2 Logotype — TEOSFER

- Modern, geometrik ve güçlü sans-serif karakter.
- `TEO` ve `SFER` aynı font ağırlığında kalır; ayrım yalnız renk ile yapılır.
- `O–S` dahil bütün harf aralıkları optik olarak homojen görünmelidir.
- Wordmark üzerinde gradient kullanılmaz.

### 1.3 Ana slogan — Claim

**Bilgini Güce Dönüştür**

- Marka imzasıdır; navigasyon öğesi değildir.
- Navbar, panel sidebar ve küçük mobil header içinde kullanılmaz.
- Hero, onboarding, splash alt mesajı, mağaza tanıtımı ve kampanya yüzeylerinde bağlamsal olarak kullanılabilir.
- Sonda nokta kullanılmaz.
- Tracking okunurluğu bozacak şekilde genişletilmez.

---

## 2. Renk sistemi

| Rol | Renk | Hex | Kullanım |
| --- | --- | --- | --- |
| Primary Gold | Teosfer Altın | `#C5A059` | `SFER`, amblem vurguları, kurumsal altın yüzeyler |
| Brand Gold Highlight | Altın vurgu | `#D4AF37` | Pazarlama / büyük ölçekte kontrollü vurgu; wordmark gradienti değildir |
| Dark Base | Antrasit | `#0F1117` | Light mode `TEO`, koyu marka yüzeyleri |
| Deep Base | Siyah | `#121212` | Amblem zemini / koyu görsel yüzey |
| Light Base | Beyaz | `#FFFFFF` | Dark mode `TEO`, temiz açık yüzey |
| Soft Light | Kırık beyaz | `#F8FAFC` | Açık UI yüzeyleri / dark-mode açık metin alternatifi |
| Neutral Muted | Slate Gray | `#64748B` | Slogan, yardımcı metin, düşük öncelikli marka metni |

### Renk prensibi

- Ürün arayüzündeki **flat wordmark** için `SFER = #C5A059` kullanılır.
- `SFER` üzerinde CSS/image gradienti kullanılmaz.
- Koyu temada `TEO` mutlaka açık renk olur; koyu wordmark koyu zemine konmaz.

---

## 3. Resmî logo varyantları

### 3.1 Primary Horizontal Logo

**Yapı:** `[Amblem] TEOSFER`

- Navbar, sidebar, desktop header ve kurumsal küçük alanların ana varyantıdır.
- Amblem ile logotype optik olarak 1:1 yükseklik dengesi kurar.
- Slogan içermez.

### 3.2 Light Mode

- Amblem: orijinal siyah + altın
- `TEO`: `#0F1117`
- `SFER`: `#C5A059`

### 3.3 Dark Mode

- Amblem: orijinal siyah + altın
- `TEO`: `#FFFFFF` veya `#F8FAFC`
- `SFER`: `#C5A059`

### 3.4 Icon Only

- Yalnız amblem.
- 1:1 kare kaynak içinde ortalanır.
- Dış safe-zone minimum **%15** olmalıdır.
- Çember, sistem maskesine veya asset kenarına yapışmaz.
- İç T geometrisi çerçeveye optik olarak yaklaşmamalıdır.

### 3.5 Brand + Claim

**Yapı:** `[Amblem] TEOSFER` + `Bilgini Güce Dönüştür`

Sadece geniş tanıtım yüzeylerinde kullanılır. Claim, logotype ile rekabet etmez ve wordmarkı optik olarak aşacak tracking ile esnetilmez.

---

## 4. Dijital arayüz entegrasyonu

### 4.1 Android / Google Play / App Icon

- Yalnız **Icon Only**.
- 1:1 master asset.
- Metin ve slogan yok.
- `TEOSFER`, `DKAB`, `DHBT`, `MBSTS` gibi metinler ikon içine yerleştirilmez.
- Android adaptive icon için foreground amblem safe-zone içinde tutulur.
- Play mağaza ikonu ile uygulama launcher ikonunun marka geometrisi aynı kaynaktan türetilir.

### 4.2 Splash Screen

Önerilen hiyerarşi:

1. Primary Horizontal Logo
2. Gerekirse aşağıda küçük claim: **Bilgini Güce Dönüştür**

Splash içinde claim opsiyoneldir; logo ana unsur olarak kalır.

### 4.3 Web Header / Navbar

- Format: `[Amblem] TEOSFER`
- Slogan **yasaktır**.
- Logo yüksekliği hedefi: **36–40 px maksimum**.
- Header yüksekliğini marka için şişirme.
- Dark/light tema wordmark rengi otomatik uyarlanır.

### 4.4 Panel Sidebar

Sıra değişmez:

1. `[Amblem] TEOSFER`
2. ince nötr separator
3. **Aktif sınav** seçici
4. ana navigasyon

Kurallar:

- Slogan kullanılmaz.
- Brand block kompakt tutulur.
- Sınav seçici markanın parçası değildir; ayrı işlevsel bileşendir.
- Sınav seçici açılır paneli native gri `<select>` görünümüne bırakılmaz; TEOSFER UI sistemiyle render edilir.

### 4.5 Mobile Header

- `[Amblem] TEOSFER` kompakt kullanılır.
- Slogan yoktur.
- Çok dar yüzeylerde gerekiyorsa yalnız amblem kullanılabilir.

### 4.6 Hero / Onboarding / Tanıtım

Claim'in temel kullanım alanıdır.

**Ana claim:** `Bilgini Güce Dönüştür`

Destekleyici kampanya/motivasyon metinleri claim yerine geçmez. Örnek bağlamsal metinler:

- Adım Adım Zirveye
- Her Soruda Daha Güçlü
- Şansa Yer Yok
- Zirveye Oyna
- Sınırını Zorla

Bu ifadeler ilgili ürün yüzeylerinde kullanılabilir; ana logo lockup'a kalıcı olarak eklenmez.

---

## 5. Tipografi ve kerning

### Font karakteri

- Modern
- geometrik
- keskin
- dijital arayüzde yüksek okunurluk

Uygun aile karakterleri: Inter, Montserrat veya Plus Jakarta Sans benzeri geometrik sans-serif.

### Wordmark

- `TEO` ve `SFER`: aynı weight.
- Önerilen ağırlık: Bold / ExtraBold.
- Harfler yalnız renk ile ayrılır.
- `O–S` arasında yapay birleşme veya aşırı boşluk bulunmaz.
- Tracking negatif kullanılacaksa tüm kelimede tutarlı uygulanır; renk sınırında ayrı tracking uygulanmaz.

### Claim

- Wordmarktan belirgin biçimde düşük görsel ağırlık.
- Aşırı uppercase tracking ile wordmark genişliğine zorla yayılmaz.
- Uzun yatay lockup içinde wordmarkın sağ sınırını optik olarak aşmaz.
- Navbar/sidebar içinde gösterilmez.

---

## 6. Boyut ve safe-zone kuralları

### Yatay logo

- UI hedef yüksekliği: 32–40 px.
- Küçük kullanımda amblem ve wordmark arasında 8–12 px optik boşluk.
- Çevresindeki minimum clear-space, amblem çapının yaklaşık **%25'i** kadar tutulmalıdır.

### Icon Only

- Kaynak canvas: 1:1.
- Minimum dış safe-zone: %15.
- İkon tasarımı dış kenara veya sistem maskesine temas etmez.

### Minimum kullanım

- Wordmark okunmayacak ölçüye düşüyorsa wordmark küçültülmez; **Icon Only** varyantına geçilir.

---

## 7. Tema davranışı

| Yüzey | TEO | SFER | Amblem |
| --- | --- | --- | --- |
| Light | `#0F1117` | `#C5A059` | Siyah + altın |
| Dark | `#FFFFFF` / `#F8FAFC` | `#C5A059` | Siyah + altın |

Tema değişiminde marka okunurluğu CSS/theme token seviyesinde korunur. Koyu zeminde koyu `TEO` render edilmez.

---

## 8. Yasak kullanımlar

- ❌ Wordmark `SFER` üzerinde gradient kullanmak.
- ❌ Navbar/sidebar/mobile header içinde slogan göstermek.
- ❌ Koyu zeminde koyu `TEO` kullanmak.
- ❌ App icon içine TEOSFER veya başka metin eklemek.
- ❌ App icon içine slogan eklemek.
- ❌ Claim'i justify ederek veya tracking'i aşırı açarak wordmark genişliğine zorlamak.
- ❌ Amblemi yatay/dikey germek.
- ❌ Amblemin iç sembolünü çerçeveye yaklaştırmak.
- ❌ Logo etrafına marka sisteminde tanımlanmayan ek glow, outline veya dekoratif ring eklemek.
- ❌ `TEO` ve `SFER` için farklı font-weight kullanmak.

---

## 9. Kod entegrasyon sözleşmesi

`BrandLogo` bileşeni varsayılan olarak **slogansız** render edilir.

```tsx
<BrandLogo />
```

Sidebar:

```tsx
<BrandLogo variant="sidebar" />
```

Header:

```tsx
<BrandLogo variant="header" />
```

Claim yalnız izin verilen geniş tanıtım yüzeyinde açıkça istenir:

```tsx
<BrandLogo variant="hero" showTagline />
```

Icon-only yüzeylerde `BrandMark` kullanılır:

```tsx
<BrandMark size={40} />
```

Bu sözleşmenin amacı sloganın zaman içinde yanlışlıkla navbar/sidebar içine geri dönmesini engellemektir.

---

## 10. Asset üretim matrisi

| Asset | İçerik | Oran | Slogan |
| --- | --- | --- | --- |
| Web/Panel Logo | Amblem + TEOSFER | Yatay | Hayır |
| Mobile Header | Amblem + TEOSFER | Yatay kompakt | Hayır |
| App Icon Master | Amblem | 1:1 | Hayır |
| Favicon | Amblem | 1:1 | Hayır |
| Splash | Amblem + TEOSFER | Yatay | Opsiyonel ayrı metin |
| Hero | Marka + claim | Geniş | Evet |
| Store Feature Graphic | Marka/ürün kompozisyonu | Store standardına göre | Bağlamsal |

---

## 11. Marka karar kaydı

Aşağıdaki kararlar bu sürüm itibarıyla sabittir:

- Ana marka adı: **TEOSFER**
- Ana claim: **Bilgini Güce Dönüştür**
- Navbar/sidebar/mobile header: **slogansız**
- App icon: **yalnız amblem**
- Wordmark `SFER`: **flat `#C5A059`**
- Light `TEO`: **`#0F1117`**
- Dark `TEO`: **`#FFFFFF` / `#F8FAFC`**
- Gradient wordmark: **yasak**
- Slogan sonunda nokta: **kullanılmaz**

Yeni tasarım veya geliştirme bu kararlardan birini değiştirecekse önce bu doküman güncellenir; ardından kod ve assetler güncellenir.
