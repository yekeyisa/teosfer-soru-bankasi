"use client";
import React from "react";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export default function MesafeliSatisPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0a0d14] text-slate-800 dark:text-slate-300 py-16 px-4 sm:px-8 transition-colors duration-300">
      <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm">
        
        {/* Başlık & Geri Butonu */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-6 mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#C1A15D]/10 border border-[#C1A15D]/20 text-[#C1A15D]">
              <FileText size={26} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white">
                MESAFELİ SATIŞ SÖZLEŞMESİ
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Elektronik hizmet ve dijital içerik koşulları · 4 Ekim 2026
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-[#C1A15D] transition"
          >
            <ArrowLeft size={16} />
            <span>Ana Sayfa</span>
          </Link>
        </div>

        {/* Sözleşme İçeriği */}
        <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              1. TARAFLAR
            </h2>
            <div className="bg-slate-50 dark:bg-slate-950/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1">
              <p><strong className="text-slate-900 dark:text-white">SATICI:</strong></p>
              <div className="space-y-2">
          <p><strong>Hizmet sağlayıcı:</strong> Yasir Karaköy — TEOSFER</p>
          <p><strong>Adres:</strong> Karaköy Mah. Karaköy Sok. No:46/A, Battalgazi / Malatya, Türkiye</p>
          <p><strong>E-posta:</strong> <a href="mailto:7teosfer@gmail.com" className="font-bold underline">7teosfer@gmail.com</a></p>
          <p><strong>Telefon:</strong> <a href="tel:+905537944473" className="font-bold underline">0553 794 44 73</a></p>
        </div>
              <p className="pt-2"><strong className="text-slate-900 dark:text-white">ALICI:</strong></p>
              <p>Teosfer platformu üzerinden dijital ürün, kredi veya deneme paketi satın alan kayıtlı kullanıcı.</p>
            </div>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              2. SÖZLEŞMENİN KONUSU
            </h2>
            <p>
              İşbu Sözleşme, ALICI&apos;nın SATICI&apos;ya ait web sitesi veya mobil uygulama üzerinden elektronik ortamda siparişini verdiği dijital eğitim içeriği, online deneme sınavları, soru bankası ve interaktif platform erişim haklarının satışı ve teslimi ile ilgili olarak 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği hükümleri gereğince tarafların hak ve yükümlülüklerini kapsar.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              3. HİZMETİN TESLİMİ VE İFASI
            </h2>
            <p>
              Satın alınan ürünler gayrimaddi dijital içerik niteliğindedir. Ödeme ve sağlayıcı doğrulaması tamamlandığında satın alınan haklar hesaba tanımlanır. Kredi satın almak ile krediyi bir denemeyi açmak için kullanmak ayrı işlemlerdir. Fiziksel bir kargo gönderimi yapılmaz.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              ÜCRETLİ DENEMELERİN ERİŞİM DÖNEMİ
            </h2>
            <div className="space-y-2"><p>
          Krediyle açılan ücretli branş testleri, branş denemeleri ve genel
          denemelerde mevcut erişim dönemi Türkiye saatine göre takvim yılıdır.
          Açma hakkı ilgili yıl için tanımlanır; takip eden yılın 1 Ocak
          tarihinde saat 00.00 itibarıyla yeni çözüm başlatmak için yeniden
          krediyle açma gerekebilir. Bu süre hesap kayıt tarihinden itibaren
          bir yıl veya açılıştan itibaren 12 ay değildir.
        </p>
        <p>
          Dönem değişikliği geçmiş sonuçları kendiliğinden silmez.
          Başlatılmış ve devam eden oturum mevcut akışta tamamlanabilir.
          Yeni dönem için otomatik ücret tahsilatı veya otomatik kredi kesintisi
          yapılmaz; yeniden açma kullanıcının işlemiyle gerçekleşir.
        </p>
        <p>
          Erişim süresi ve kullanılacak kredi tutarı açma işlemi öncesinde
          açıklanmalıdır. Önceki işlemler için o işlem sırasında bildirilen
          koşullar ve zorunlu tüketici hakları geçerlidir; bu metin güncellemesi
          önceden kazanılmış hakları geriye dönük kısaltmaz.
          Ücretsiz içerik ve Premium abonelik koşulları ayrı değerlendirilir.
        </p></div>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              4. CAYMA HAKKI İSTİSNASI
            </h2>
            <p>
              Cayma hakkı ve istisnaları yürürlükteki tüketici mevzuatına ve
              sunulan ürün veya hizmetin niteliğine göre değerlendirilir.
              Elektronik ortamda anında ifa edilen hizmetler veya anında teslim
              edilen gayrimaddi mallar için kanuni istisna uygulanabilir.
              Satın alma öncesi bilgilendirme ve ilgili onay süreçleri yerine
              getirilmelidir. Kredinin hesaba yüklenmesi her durumda bütün
              tüketici haklarının ortadan kalktığı anlamına gelmez.
            </p>
            <p className="mt-2">
              Eksik teslim, ayıplı hizmet, yanlış kredi düşümü ve mükerrer
              tahsilat gibi durumlarda zorunlu tüketici hakları saklıdır.
              Google Play üzerinden yapılan işlemler ilgili mağaza süreçleri
              ve zorunlu mevzuat birlikte dikkate alınarak incelenir.
              <Link href="/marketing/iade-kosullari" className="ml-1 font-bold underline">
                İptal ve iade koşullarını inceleyin.
              </Link>
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              5. FİKRİ MÜLKİYET VE GÜVENLİK
            </h2>
            <p>
              Platformda yer alan tüm soru havuzu, deneme simülasyonları, çözümler ve analiz yazılımları 5846 sayılı Fikir ve Sanat Eserleri Kanunu ile korunmaktadır. ALICI; edindiği dijital içerikleri üçüncü şahıslara satamaz, kopyalayamaz, ekran görüntüsü veya bot yazılımlar vasıtasıyla çoğaltamaz ve ticari olarak dağıtamaz. Somut ihlallerde SATICI ölçülü güvenlik tedbirleri uygulayabilir ve yasal yollara başvurabilir; zorunlu tüketici hakları korunur.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              6. YÜRÜRLÜK VE UYUŞMAZLIKLAR
            </h2>
            <p>
              İşlem öncesinde ürün, bedel, erişim süresi, sağlayıcı bilgileri ve uygulanabilecek cayma hakkı istisnaları açıkça sunulur. İşlemle ilgili koşullar ve onay kayıtları saklanır. Bu genel sayfa, işleme özgü ön bilgilendirme ve işlem özetinin yerine geçmez. Uyuşmazlık halinde Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.
            </p>
          </section>
        </div>

      </div>
    </div>
  );
}