import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Gizlilik Politikası | TEOSFER',
  description: 'TEOSFER uygulaması ve ilgili web hizmetlerinin gizlilik politikası.',
};

export default function GizlilikPolitikasiPage() {
  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto bg-slate-800/80 p-6 sm:p-10 rounded-2xl border border-slate-700 shadow-xl space-y-8">
        
        {/* Başlık */}
        <div className="border-b border-slate-700 pb-6">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            TEOSFER GİZLİLİK POLİTİKASI
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Son güncelleme: 25 Eylül 2026
          </p>
        </div>

        {/* Giriş Bilgileri */}
        <div className="text-slate-300 space-y-4 leading-relaxed">
          <p>
            Bu Gizlilik Politikası, TEOSFER uygulaması ve ilgili web hizmetlerinde kullanıcı verilerinin nasıl toplandığını, kullanıldığını, aktarıldığını, saklandığını ve silindiğini açıklar.
          </p>
          <div className="bg-slate-900/60 p-4 rounded-lg border border-slate-700/60 text-sm space-y-1">
            <p><strong className="text-white">Veri Sorumlusu / Geliştirici:</strong> TEOSFER (Yasir Karaköy)</p>
            <p><strong className="text-white">Yasal Adres:</strong> Karaköy Mah. Karaköy Sok. No:46/A, Battalgazi / Malatya, Türkiye</p>
            <p><strong className="text-white">Gizlilik ve Veri Talepleri İletişim:</strong> <a href="mailto:7teosfer@gmail.com" className="text-indigo-400 hover:underline">7teosfer@gmail.com</a></p>
          </div>
        </div>

        {/* Politika Maddeleri */}
        <div className="space-y-6 text-slate-300 leading-relaxed text-sm sm:text-base">
          <section>
            <h2 className="text-xl font-semibold text-white mb-2">1. Toplanan Veriler</h2>
            <p className="mb-2">TEOSFER, hizmetin sağlanması için aşağıdaki veri kategorilerini işleyebilir:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li><strong className="text-slate-100">Hesap ve profil bilgileri:</strong> Ad ve soyad, e-posta adresi, kullanıcı hesabı kimliği, sınav tercihi, çalışma hedefleri ve kullanıcı tarafından belirlenen diğer profil tercihleri.</li>
              <li><strong className="text-slate-100">Eğitim ve uygulama kullanım verileri:</strong> Çözülen sorular, verilen cevaplar, doğru/yanlış durumları, sınav ve test sonuçları, net ve puan bilgileri, çalışma süreleri, branş performansı, hata kayıtları, günlük çalışma planları, streak bilgileri, düello sonuçları ve benzeri uygulama içi ilerleme verileri.</li>
              <li><strong className="text-slate-100">Kullanıcı tarafından oluşturulan içerikler:</strong> Kullanıcının isteğe bağlı olarak oluşturduğu kişisel çalışma notları ve benzeri içerikler.</li>
              <li><strong className="text-slate-100">Profil fotoğrafı:</strong> Kullanıcının isteğe bağlı olarak yüklediği profil fotoğrafı.</li>
              <li><strong className="text-slate-100">Satın alma ve abonelik bilgileri:</strong> Google Play üzerinden gerçekleştirilen Premium üyelik veya dijital ürün işlemlerine ilişkin ürün, abonelik, işlem ve satın alma geçmişi bilgileri. TEOSFER, Android uygulamasındaki Google Play satın alımlarında kullanıcının tam kredi/banka kartı numarasını almaz veya saklamaz. Ödeme işlemleri Google Play'in kendi ödeme sistemi tarafından gerçekleştirilir.</li>
              <li><strong className="text-slate-100">Reklam ve teknik veriler:</strong> Android uygulamasındaki ödüllü reklam özelliğinin sağlanması kapsamında Google AdMob / Google Mobile Ads SDK; IP adresi, yaklaşık konum çıkarımı, uygulama etkileşimleri, reklam etkileşimleri, tanılama bilgileri ve Android Advertising ID (AAID), App Set ID veya benzeri cihaz/uygulama tanımlayıcılarını işleyebilir. Google Mobile Ads SDK verileri aktarım sırasında TLS ile şifrelenir.</li>
              <li><strong className="text-slate-100">Güvenlik ve kötüye kullanım önleme verileri:</strong> Hesap oluşturma ve hassas kimlik doğrulama işlemlerinin botlardan ve otomatik kötüye kullanımdan korunması için Cloudflare Turnstile kullanılabilir.</li>
              <li><strong className="text-slate-100">Oturum ve güvenlik verileri:</strong> Giriş oturumları, gerekli teknik kimlikler, güvenlik doğrulamaları ve yetkisiz kullanımın önlenmesi için gerekli teknik kayıtlar işlenebilir.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">2. Verilerin Kullanım Amaçları</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Kullanıcı hesabı oluşturmak, doğrulamak ve yönetmek,</li>
              <li>TEOSFER'in sınav, test, günlük çalışma ve düello özelliklerini sağlamak,</li>
              <li>Kullanıcının çalışma geçmişini ve gelişimini kaydetmek,</li>
              <li>Zayıf branş, hata tekrarı ve kişiselleştirilmiş çalışma önerileri oluşturmak,</li>
              <li>Abonelik ve dijital ürün haklarını doğrulamak,</li>
              <li>Ödüllü reklamları göstermek ve reklam ödüllerini doğrulamak,</li>
              <li>Güvenlik, sahtekârlık önleme ve kötüye kullanım kontrollerini gerçekleştirmek,</li>
              <li>Kullanıcıya hesap doğrulama, parola sıfırlama ve gerekli hizmet bildirimlerini göndermek,</li>
              <li>Sistemin güvenilirliğini, performansını ve işleyişini ölçmek ve iyileştirmek,</li>
              <li>Yasal yükümlülükleri yerine getirmek.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">3. Üçüncü Taraf Hizmet Sağlayıcıları</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong className="text-slate-100">Supabase:</strong> Kullanıcı kimlik doğrulaması, veritabanı, dosya depolama ve ilgili backend hizmetleri.</li>
              <li><strong className="text-slate-100">Google Play Billing:</strong> Android uygulamasındaki dijital satın alma ve abonelik ödemeleri.</li>
              <li><strong className="text-slate-100">RevenueCat:</strong> Google Play satın alma ve aboneliklerinin doğrulanması, hak yönetimi ve satın alma geçmişinin işlenmesi.</li>
              <li><strong className="text-slate-100">Google AdMob / Google Mobile Ads SDK:</strong> Android uygulamasındaki ödüllü reklamlar, reklam ölçümü, analiz ve reklam sahtekârlığının önlenmesi.</li>
              <li><strong className="text-slate-100">Cloudflare Turnstile:</strong> Bot, otomatik saldırı, sahte hesap ve kötüye kullanım girişimlerinin tespiti.</li>
              <li><strong className="text-slate-100">Barındırma ve altyapı sağlayıcıları:</strong> Uygulamanın ve web hizmetlerinin güvenli biçimde sunulması için gerekli sunucu ve ağ altyapısı.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">4. Android Advertising ID — AAID</h2>
            <p>
              TEOSFER Android uygulamasında Google AdMob kullanılmaktadır. Google Mobile Ads SDK, Android Advertising ID'yi (AAID) reklam gösterimi, ölçümü, kullanıcı analizi ve sahtekârlık önleme amaçlarıyla işleyebilir. Kullanıcılar Android cihaz ayarları üzerinden reklam kimliğini diledikleri zaman sıfırlama veya silme kontrolüne sahiptir.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">5. Reklam Tercihleri ve Rıza</h2>
            <p>
              TEOSFER'in Android sürümünde ödüllü reklamlar kullanılabilir. Uygulanabilir olduğu durumlarda Google User Messaging Platform (UMP) / AdMob consent mekanizmaları aracılığıyla kullanıcının reklam gizlilik tercihleri alınır ve geçerli mevzuat ile Google politikaları çerçevesinde uygulanır.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">6. Ödeme Güvenliği</h2>
            <p>
              Android uygulamasındaki dijital Premium ve kredi satın alma işlemleri Google Play'in kendi ödeme altyapısı üzerinden gerçekleştirilir. TEOSFER Android uygulaması kullanıcının tam kredi kartı veya banka kartı numarasını kendi sunucularında almaz ve saklamaz. Android uygulaması içindeki dijital ürün alımlarında Iyzico kullanılmaz. Web sürümündeki ödemeler Google Play sisteminden ayrıdır.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">7. Profil Fotoğrafı ve Kullanıcı İçerikleri</h2>
            <p>
              Kullanıcılar isteğe bağlı olarak profil fotoğrafı yükleyebilir veya kişisel çalışma notları oluşturabilir. Bu içerikler kullanıcı hesabına bağlı olarak saklanır. Kullanıcının düello veya sıralama özelliklerine katılması halinde profil adı, profil fotoğrafı ve puan bilgileri diğer kullanıcılara ilgili özelliğin gerektirdiği ölçüde gösterilebilir.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">8. Sınav Güvenliği ve Dijital Filigran</h2>
            <p>
              TEOSFER sınav ve soru içeriklerinin yetkisiz kopyalanmasını veya paylaşılmasını önlemek amacıyla sınav ekranlarında kullanıcı hesabına veya oturuma bağlı tanımlayıcı bilgileri dijital filigran olarak gösterebilir.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">9. Veri Güvenliği</h2>
            <p>
              Sunuculara aktarılan tüm veriler HTTPS/TLS gibi güncel aktarım şifreleme yöntemleri kullanılarak iletilir. Kullanıcı verilerine erişim güçlü kimlik doğrulama, yetkilendirme ve veritabanı erişim kontrolleriyle sınırlandırılır.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">10. Saklama Süreleri</h2>
            <p>
              Kullanıcı hesabına bağlı veriler hesabın aktif kaldığı süre boyunca saklanır. Hesap silme işlemi sonrasında kullanıcı hesabına bağlı profil ve çalışma verileri silinir veya kimlikle ilişkilendirilemez hale getirilir. Yasal veya finansal kayıt zorunlulukları kapsamındaki sınırlı kayıtlar ilgili yasal süre boyunca tutulabilir.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">11. Hesap ve Veri Silme</h2>
            <p>
              Kullanıcı TEOSFER hesabını uygulama içerisinden <strong>Profil → Ayarlar → Hesabı Sil</strong> yolunu kullanarak kolayca silebilir. Uygulamaya doğrudan erişilemediği durumlarda TEOSFER'in herkese açık web hesap silme sayfasından (<code className="text-xs bg-slate-700 px-1 py-0.5 rounded">/marketing/hesap-silme</code>) talepte bulunulabilir.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">12. Çerezler ve Yerel Depolama</h2>
            <p>
              TEOSFER web uygulaması ve Android WebView arayüzü; oturumun sürdürülmesi, oturum güvenliği ve temel uygulama işlevleri için çerezler, local storage ve benzeri teknik depolama yöntemlerinden yararlanabilir.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">13. Kullanıcı Hakları</h2>
            <p>
              Kullanıcılar uygulanabilir veri koruma mevzuatı kapsamında kişisel verileri hakkında bilgi talep etme, verilerin düzeltilmesini isteme ve silinmesini talep etme haklarına sahiptir. Talepler için: <a href="mailto:7teosfer@gmail.com" className="text-indigo-400 hover:underline">7teosfer@gmail.com</a>
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-2">14. Politika Değişiklikleri</h2>
            <p>
              Hizmet sağlayıcılarının veya veri işleme süreçlerinin güncellenmesi halinde bu Gizlilik Politikası güncellenir ve güncel sürüm bu adreste yayımlanır.
            </p>
          </section>
        </div>

      </div>
    </div>
  );
}