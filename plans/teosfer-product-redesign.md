# TEOSFER Ürün, UX/UI ve Eğitim Platformu Uygulama Planı

## Amaç ve değişmez sınırlar

Mevcut Next.js/React/TypeScript uygulaması, Supabase projesi, auth akışı, API/RPC/RLS sözleşmeleri, Vercel dağıtımı ve Capacitor/Android paketi korunacak. Yeni Supabase projesi oluşturulmayacak; production veritabanına bağlanılmayacak veya yazılmayacak. Gerçek veri olmayan yerde yalnız açıklayıcı boş durum kullanılacak.

Bu uygulama boyunca:

- Veritabanı migration’ı, RLS, RPC, API sözleşmesi veya Supabase yapılandırması değiştirilmeyecek.
- Commit, push ve production deploy yapılmayacak; değişiklikler çalışma ağacında incelemeye bırakılacak.
- Mevcut untracked `.figma/make/mise.toml`, `.figma/make/site.json`, `supabase/functions/` ve `utils/` içeriklerine dokunulmayacak.
- Her faz sonunda typecheck/lint/build ve ilgili responsive/erişilebilirlik kontrolleri tamamlanmadan sonraki faza geçilmeyecek.

## Kesin ürün mimarisi

Ana navigasyon tam olarak:

1. **Ana Sayfa** → `/panel`
2. **Konu Öğren** → `/panel/konu-ogren`
3. **Denemeler** → `/panel/denemeler`
4. **Düello** → `/duello`
5. **Gelişim** → `/panel/gelisim`

Profil ana sekme olmayacak; uygulama header’ındaki kullanıcı alanından `/panel/profil` ve `/panel/ayarlar` erişimi sağlanacak.

Konu, ünite ve ders testleri **Konu Öğren** hiyerarşisinde sunulacak; ayrı “Testler” ana sekmesi oluşturulmayacak. Mevcut `/panel/brans-testleri/**` URL’leri ve test çalışma mantığı geriye uyumluluk için korunacak.

Denemeler ana ekranı, mevcut çalışan `/panel/denemeler/genel/**` ve `/panel/denemeler/brans/**` akışlarını iki açık kategori olarak sunacak. Soru çözme, süre, sonuç, kredi ve session mantığı değiştirilmeyecek.

## Mevcut veri modeline uyum

### Kullanılabilen gerçek veri

- `subjects`: ders/branş kimliği.
- `test_categories`: `branch_test`, `branch_exam`, `general_exam` kapsamları ve branch-test parent hiyerarşisi.
- `exam_tests`, `exam_test_questions`: yayınlanmış test/deneme katalogları.
- `test_sessions`, `question_attempts`, `user_performance`: gerçek sonuç ve gelişim verileri.
- `catalog_snapshot`: mevcut profile `exam_type` ile yetkilendirilmiş katalog okuma yolu.

### Teknik olarak engelli gereksinimler

- `profiles` yalnız tek `exam_type` saklıyor; çoklu sınav seçimi ve ana sınav tercihi ayrı bir veri sözleşmesi gerektiriyor.
- Yazılı konu anlatımı, video ve konu ilerlemesi için mevcut şemada yayınlanabilir içerik/progress modeli yok.

Bu iki alanda sahte veya localStorage-only kalıcı veri üretilemez. İlk uygulama mevcut tek aktif sınavı koruyacak; Konu Öğren gerçek ders/test hiyerarşisini gösterecek, yazılı/video içerik bulunmayan konularda dürüst “henüz yayımlanmadı” durumu sunacak. Çoklu sınav ve öğrenme içerik modeli, ayrı kullanıcı onayından sonra eklemeli migration/RLS/API tasarımı olarak ele alınacak.

## Tasarım sistemi

Mevcut TEOSFER logosu ve `--ts-*` marka tokenları temel alınacak; `app/globals.css` semantik token katmanına dönüştürülecek:

- Zemin: sakin soğuk nötr arka plan, beyaz/koyu yüzeyler.
- Marka: mevcut lacivert/mavi; birincil aksiyon ve odak için erişilebilir koyuluk.
- Teal: yalnız destekleyici öğrenme/ilerleme vurgusu.
- Başarı, uyarı, hata: yalnız semantik durumlar.
- Tipografi: mevcut Geist wiring korunacak; gövde ve form metni mobilde en az 16px, yardımcı metin çoğunlukla en az 13–14px.
- Radius/gölge: az sayıda seviye; her içerik kartlaştırılmayacak.
- Hareket: kısa durum geçişleri; `prefers-reduced-motion` korunacak.

Mevcut `components/ui` katmanı küçük ve tutarlı şekilde genişletilecek:

- `Button` ve link-button varyantları
- `PageHeader`
- `EmptyState` / `InlineError`
- `Modal` ve `BottomSheet`
- ortak navigasyon öğesi

Yeni ekranlar ham renk/ölçü çoğaltmak yerine bu token ve primitifleri kullanacak. Lucide ve mevcut TEOSFER ikonları dışında yeni ikon sistemi eklenmeyecek.

## Faz 1 — Temel mimari ve kritik UX düzeltmeleri

### 1. Public/Auth bağımlılığını ayırma

- `app/layout.tsx` yalnız global font, tema, CSS ve backend gerektirmeyen provider’ları barındıracak.
- Auth, Exam, Credit ve auth’a bağlı mobil controller’lar korumalı uygulama layout’larına taşınacak.
- Ortak bir `ProtectedAppProviders` istemci bileşeni panel/admin/düello layout’larında kullanılacak.
- `MobileBottomNav` root layout’tan çıkarılıp öğrenci uygulama kabuğuna alınacak.
- `/`, `/marketing/**` ve yasal sayfalar Supabase env olmadan render edilebilecek.
- `/` kullanıcı oturumuna göre metin değiştirmeyecek; “Platforma giriş” ve “Hesap oluştur” public aksiyonları sunacak.
- Marketing header auth context’e ihtiyaç duymayan public varyanta dönüştürülecek.
- Auth ve korumalı alanlar mevcut Supabase istemcisini kullanmaya devam edecek; bağlantı veya auth davranışı değiştirilmeyecek.

### 2. Durum sınırları

- `app/error.tsx`: güvenli mesaj, yeniden deneme (`unstable_retry`) ve ana sayfaya dönüş.
- `app/global-error.tsx`: root-layout hataları için kendi HTML/body kabuğu.
- `app/not-found.tsx`: markalı 404.
- `app/loading.tsx` ve `app/panel/loading.tsx`: erişilebilir, sade yükleme durumu.
- Teknik hata ayrıntıları kullanıcıya gösterilmeyecek.

### 3. Erişilebilirlik

- `Modal`: `role=dialog`, `aria-modal`, başlık ilişkisi, Escape, body scroll lock, ilk odak, focus trap ve tetikleyiciye focus return.
- `BottomSheet`: aynı odak sözleşmesi; mevcut Escape/scroll davranışı korunup tamamlanacak.
- Profil menüsü: Escape, ArrowUp/ArrowDown, Home/End, focus-in/focus-return ve dış tıklama.
- Görsel odak durumları WCAG 2.2 AA’ya uygun hale getirilecek.
- Ana CTA kontrastı marka tokenına geçirilecek; nowrap başlık kırılabilir olacak.
- Keşfet/Konu Öğren ve diğer ana sayfalarda tek, görünür/semantik `h1` sağlanacak.

## Faz 2 — Birleşik öğrenci uygulama kabuğu ve navigasyon

- `app/panel/layout.tsx` ve `app/duello/layout.tsx` aynı öğrenci kabuğu sözleşmesini kullanacak.
- `PanelSidebar`, `MobileBottomNav`, `MobileTopBar`, `PanelHeader` tek navigasyon kaynağından beslenecek.
- `StudentAppShell` ya gerçek ortak kabuk olarak kullanılacak ya da kullanım dışı bırakılıp güvenle kaldırılacak; paralel kabuk bırakılmayacak.
- Desktop: kalıcı sidebar; tablet portre/yatay: okunabilir icon rail veya kompakt sidebar; mobil: beş sekmeli opak alt nav.
- Alt nav ana ve nested öğrenme/deneme/gelişim sayfalarında kalacak; yalnız gerçek sınav çözme, Günlük 10 ve aktif çalışma gibi focus-mode rotalarında gizlenecek.
- Profil/avatar header’da kalacak; Düello ana sekme olarak korunacak.
- `/panel/kesfet` geriye uyumlu şekilde `/panel/konu-ogren` yönlendirmesi olacak.
- Eski `/panel/icerikler` ekranı yeni IA’ya yönlendirilecek; mevcut hedef URL’ler kırılmayacak.

## Faz 3 — Ana Sayfa

- Mevcut gerçek profile/session/progress sorguları korunacak.
- Görsel hero sadeleştirilecek; günlük fotoğraf ve yoğun dekorasyon eğitim odağını bastırmayacak.
- Hiyerarşi: karşılama → kaldığın yer → bugün yapılabilecekler → gerçek gelişim sinyali → Düello erişimi.
- `ContinueStudyCard` sorgu hatasını boş durumdan ayıracak; “veri yok” ile “yüklenemedi” aynı CTA’ya dönüşmeyecek.
- Gerçek veri yoksa sayı/grafik üretilmeyecek.
- Mobil 320px, 390px, tablet 768/1024px ve desktop yerleşimleri ayrı kontrol edilecek.

## Faz 4 — Konu Öğren

- Yeni `/panel/konu-ogren` ana ekranı aktif sınavın gerçek ders/subject listesini sunacak.
- Hiyerarşi gerçek `subjects` ve `test_categories.parent_category_id` verisine göre:
  - Ders
  - Ünite/kategori
  - Alt konu/kategori
  - Konu ekranı
- Mevcut branch-test route’ları konu/ünite/ders testi erişimi olarak yeniden etiketlenecek; session oluşturma davranışı değişmeyecek.
- Konu detayında sıralı bölüm kabuğu:
  1. Yazılı anlatım
  2. Video
  3. Konu testi
- Yazılı/video kaynağı yoksa “Bu içerik henüz yayımlanmadı” açıklaması gösterilecek; uydurma içerik veya video eklenmeyecek.
- Gerçek konu testi varsa mevcut kataloğa bağlanacak.
- İçerik/progress modeline bağlı “kaldığın yerden devam” işlevi bu fazda yalnız mevcut test session’ları için çalışacak; öğrenme içeriği progress’i şema onayına kadar eklenmeyecek.

## Faz 5 — Denemeler

- `/panel/denemeler` redirect olmaktan çıkarılıp gerçek hub olacak.
- Genel ve Branş Denemeleri iki açık bölüm halinde, kapsam/süre/soru bilgisi yalnız mevcut veriden gösterilecek.
- Mevcut katalog snapshot, unlock, kredi, session, süre ve sonuç akışları korunacak.
- Kategori listeleri, empty/error/loading durumları ve back navigation ortak tasarım sistemiyle standardize edilecek.
- Sınav çözme ekranı focus mode’da kalacak; navigasyon sınav sırasında dikkat dağıtmayacak.

## Faz 6 — Düello ve Gelişim

- Düello iş mantığı, RPC’ler, can/kredi/rating ve backend erişimi değiştirilmeyecek; yalnız kabuk, tipografi, responsive ve erişilebilirlik uyumu yapılacak.
- Gelişim metrikleri yalnız gerçek `test_sessions`, `question_attempts` ve `user_performance` verisinden üretilecek.
- Genel deneme, branş denemesi ve test sonuçları açık etiketlerle ayrılacak.
- Veri yükleme hatası, gerçek boş durumdan ayrılacak.
- Grafik olmayan durumlarda anlaşılır metin/öneri kullanılacak; süs amaçlı grafik eklenmeyecek.

## Faz 7 — Auth, onboarding ve hesap

- Sign-in/sign-up form metinleri ve inputlar mobilde en az 16px olacak.
- Hata mesajları teknik Supabase metnini doğrudan göstermeyecek.
- Turnstile, Google OAuth, e-posta doğrulama ve mevcut redirect davranışı korunacak.
- Mevcut tek `exam_type` “aktif/ana sınav” olarak korunacak.
- Günlük hedef adımı eklenmeyecek.
- Çoklu sınav UI’sı kalıcı backend desteği onaylanana kadar sahte olarak sunulmayacak.

## Faz 8 — Kalite ve regresyon

### Statik doğrulama

- `npm run typecheck`
- Değişen dosyalara odaklı ESLint; geniş temel değişikliklerden sonra repository `npm run lint`
- `npm run build` (env kaynaklı blokaj varsa değerleri göstermeden açıkça raporlanacak)
- Hex/raw ölçü ve 9–12px metin kullanımının yalnız gerekli legacy alanlarda kaldığını arama
- Raw interactive element yerine mevcut UI primitiflerinin yeni kodda kullanıldığını kontrol

### Davranışsal doğrulama

- Public `/`, `/marketing`, yasal ve 404 ekranları Supabase env olmadan 2xx/404 UI ile açılır.
- Korumalı rotalar mevcut auth/proxy davranışını korur.
- Navigasyon beş kesin etiketi tüm cihaz sınıflarında korur.
- 320/390/768/1024/1440 genişliklerinde overflow ve safe-area kontrolü.
- Klavye: nav, profil menüsü, modal, bottom sheet, form ve focus return.
- Reduced motion ve light/dark tema.
- Android/Capacitor koşullu yollarında mevcut native davranışların kaybolmadığını statik ve mümkünse mevcut preview üzerinden kontrol.

### Veri güvenliği

- Supabase’e yazma testi yapılmayacak.
- Migration uygulanmayacak.
- `.env*` değerleri okunmayacak/yazdırılmayacak.
- Git commit/push/deploy yapılmayacak.

## Uygulama teslim kapıları

Her faz sonunda şu dört bilgi raporlanacak:

1. Değiştirilen dosyalar ve kullanıcıya etkisi.
2. Çalıştırılan doğrulamalar ve sonuçları.
3. Backend/veri nedeniyle uygulanmayan kısımlar.
4. Sonraki fazın net başlangıç noktası.

Uygulama, ayrıca bir analiz turu açmadan Faz 1’den başlayıp backend onayı gerektirmeyen tüm frontend fazlarında kesintisiz ilerleyecektir. Yalnız çoklu sınav kalıcılığı ile yayınlanabilir yazılı/video içerik ve öğrenme-progress modeli, açık veritabanı/RLS/API onayı gelene kadar bekleyecektir. Her fazın doğrulama kapısı korunur; başarısız bir temel faz düzeltilmeden ona bağlı sonraki faz uygulanmaz.
