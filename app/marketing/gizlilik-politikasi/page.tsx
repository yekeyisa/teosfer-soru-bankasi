"use client";
import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export default function GizlilikPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0a0d14] text-slate-800 dark:text-slate-300 py-16 px-4 sm:px-8 transition-colors duration-300">
      <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm">
        
        {/* Başlık & Geri Butonu */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-6 mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#C1A15D]/10 border border-[#C1A15D]/20 text-[#C1A15D]">
              <ShieldCheck size={26} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white">
                GİZLİLİK VE ÇEREZ POLİTİKASI (KVKK)
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Son Güncelleme: 2026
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

        {/* Metin İçeriği */}
        <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              1. VERİ SORUMLUSU
            </h2>
            <p>
              6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca, kullanıcılarımızın kişisel bilgileri Teosfer Akademi bünyesinde gizlilik ve güvenlik esaslarına tam uyumlu olarak korunmaktadır.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              2. ÖDEME VE KART GÜVENLİĞİ
            </h2>
            <p>
              Kredi kartı ve banka kartı bilgileriniz sunucularımızda kesinlikle saklanmaz. Kredi yükleme ve üyelik işlemleri 256-bit SSL şifreleme ve lisanslı güvenli ödeme altyapıları üzerinden yürütülmektedir.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              3. TOPLANAN VERİLER VE KULLANIM AMACI
            </h2>
            <p>
              Kullanıcıların platformda çözdüğü deneme ve test istatistikleri, net analizleri ve hesap güvenliğini sağlamak amacıyla temel kullanıcı verileri işlenmektedir. Bu veriler üçüncü şahıslarla ticari amaçla paylaşılmaz.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              4. SINAV GÜVENLİĞİ VE DİJİTAL FİLİGRAN
            </h2>
            <p>
              5846 sayılı Fikir ve Sanat Eserleri Kanunu kapsamında platformdaki soru ve deneme içeriklerinin telif hakları korunmaktadır. Sınav esnasında olası soru hırsızlığı ve yetkisiz paylaşımların tespiti amacıyla ekrana kullanıcının e-posta adresi ve oturum bilgisi şeffaf dijital filigran olarak işlenmektedir.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              5. ÇEREZLER, REKLAM VE ÜÇÜNCÜ TARAF HİZMETLER
            </h2>
            <p>
              Web oturumunun ve teknik işlevlerin yürütülmesi için zorunlu teknik çerezler kullanılabilir. Android uygulamasında ödüllü reklam özelliği etkinleştirildiğinde Google AdMob / Google Mobile Ads altyapısı cihaz veya reklam tanımlayıcıları gibi teknik verileri kendi politikaları kapsamında işleyebilir. Ödeme ve dijital üyelik işlemlerinde Iyzico, Google Play ve RevenueCat gibi sağlayıcılar yalnız ilgili işlemin yürütülmesi ve doğrulanması için devreye girebilir.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              6. HESAP VE VERİ SİLME
            </h2>
            <p>
              TEOSFER hesabınızı uygulama içinde Profil → Ayarlar → Hesabı Sil yolundan silebilirsiniz.
              Uygulamaya erişemiyorsanız {" "}
              <Link href="/marketing/hesap-silme" className="font-semibold text-[#C1A15D] hover:underline dark:text-[#C1A15D]">
                hesap silme sayfası
              </Link>{" "}
              üzerinden talep oluşturabilirsiniz. Yasal yükümlülük, dolandırıcılık önleme veya finansal kayıt saklama zorunluluğu bulunan sınırlı kayıtlar gerektiği ölçüde tutulabilir veya kullanıcı kimliğiyle bağlantısı kaldırılabilir.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              7. İLETİŞİM VE VERİ HAKLARI
            </h2>
            <p>
              Gizlilik haklarınız ve kişisel verilerinizle ilgili talepleriniz için{" "}
              <span className="font-semibold text-slate-900 dark:text-white">7teosfer@gmail.com</span> adresi üzerinden bizimle iletişime geçebilirsiniz.
            </p>
          </section>
        </div>

      </div>
    </div>
  );
}