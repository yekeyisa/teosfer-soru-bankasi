"use client";
import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export default function GizlilikPage() {
  return (
    <main className="bg-[var(--ts-bg)] px-4 py-4 text-[var(--ts-text)] transition-colors duration-300 sm:px-8 md:py-16">
      <div className="mx-auto mb-2.5 max-w-4xl md:hidden">
        <Link
          href="/panel/ayarlar"
          aria-label="Ayarlara dön"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-muted)] transition-colors hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
      </div>

      <div className="mx-auto max-w-4xl rounded-3xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-6 shadow-sm sm:p-10">
        
        {/* Başlık & Geri Butonu */}
        <div className="mb-8 flex items-start justify-between gap-4 border-b border-[var(--ts-border)] pb-6">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] p-2.5 text-[var(--ts-brand)]">
              <ShieldCheck size={26} />
            </div>
            <div>
              <h1 className="text-xl font-black text-[var(--ts-text)] sm:text-2xl">
                GİZLİLİK VE ÇEREZ POLİTİKASI (KVKK)
              </h1>
              <p className="mt-0.5 text-xs text-[var(--ts-text-muted)]">
                Son Güncelleme: 2026
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="hidden items-center gap-1.5 text-xs font-bold text-[var(--ts-text-muted)] transition hover:text-[var(--ts-brand)] md:inline-flex"
          >
            <ArrowLeft size={16} />
            <span>Ana Sayfa</span>
          </Link>
        </div>

        {/* Metin İçeriği */}
        <div className="space-y-6 text-sm leading-relaxed text-[var(--ts-text-muted)]">
          <section>
            <h2 className="mb-2 text-base font-bold text-[var(--ts-brand)]">
              1. VERİ SORUMLUSU
            </h2>
            <p>
              6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca, kullanıcılarımızın kişisel bilgileri Teosfer Akademi bünyesinde gizlilik ve güvenlik esaslarına tam uyumlu olarak korunmaktadır.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold text-[var(--ts-brand)]">
              2. ÖDEME VE KART GÜVENLİĞİ
            </h2>
            <p>
              Kredi kartı ve banka kartı bilgileriniz sunucularımızda kesinlikle saklanmaz. Kredi yükleme ve üyelik işlemleri 256-bit SSL şifreleme ve lisanslı güvenli ödeme altyapıları üzerinden yürütülmektedir.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold text-[var(--ts-brand)]">
              3. TOPLANAN VERİLER VE KULLANIM AMACI
            </h2>
            <p>
              Kullanıcıların platformda çözdüğü deneme ve test istatistikleri, net analizleri ve hesap güvenliğini sağlamak amacıyla temel kullanıcı verileri işlenmektedir. Bu veriler üçüncü şahıslarla ticari amaçla paylaşılmaz.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold text-[var(--ts-brand)]">
              4. SINAV GÜVENLİĞİ VE DİJİTAL FİLİGRAN
            </h2>
            <p>
              5846 sayılı Fikir ve Sanat Eserleri Kanunu kapsamında platformdaki soru ve deneme içeriklerinin telif hakları korunmaktadır. Sınav esnasında olası soru hırsızlığı ve yetkisiz paylaşımların tespiti amacıyla ekrana kullanıcının e-posta adresi ve oturum bilgisi şeffaf dijital filigran olarak işlenmektedir.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold text-[var(--ts-brand)]">
              5. ÇEREZLER, REKLAM VE ÜÇÜNCÜ TARAF HİZMETLER
            </h2>
            <p>
              Web oturumunun ve teknik işlevlerin yürütülmesi için zorunlu teknik çerezler kullanılabilir. Android uygulamasında ödüllü reklam özelliği etkinleştirildiğinde Google AdMob / Google Mobile Ads altyapısı cihaz veya reklam tanımlayıcıları gibi teknik verileri kendi politikaları kapsamında işleyebilir. Ödeme ve dijital üyelik işlemlerinde Iyzico, Google Play ve RevenueCat gibi sağlayıcılar yalnız ilgili işlemin yürütülmesi ve doğrulanması için devreye girebilir.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold text-[var(--ts-brand)]">
              6. HESAP VE VERİ SİLME
            </h2>
            <p>
              TEOSFER hesabınızı uygulama içinde Profil → Ayarlar → Hesabı Sil yolundan silebilirsiniz.
              Uygulamaya erişemiyorsanız {" "}
              <Link href="/marketing/hesap-silme" className="font-semibold text-[var(--ts-brand)] hover:underline">
                hesap silme sayfası
              </Link>{" "}
              üzerinden talep oluşturabilirsiniz. Yasal yükümlülük, dolandırıcılık önleme veya finansal kayıt saklama zorunluluğu bulunan sınırlı kayıtlar gerektiği ölçüde tutulabilir veya kullanıcı kimliğiyle bağlantısı kaldırılabilir.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-bold text-[var(--ts-brand)]">
              7. İLETİŞİM VE VERİ HAKLARI
            </h2>
            <p>
              Gizlilik haklarınız ve kişisel verilerinizle ilgili talepleriniz için{" "}
              <span className="font-semibold text-[var(--ts-text)]">7teosfer@gmail.com</span> adresi üzerinden bizimle iletişime geçebilirsiniz.
            </p>
          </section>
        </div>

      </div>
    </main>
  );
}
