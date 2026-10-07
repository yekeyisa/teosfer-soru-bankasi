"use client";

import { useState, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  ExternalLink,
  Mail,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

const subscribe = () => () => {};
const getNativeSnapshot = () => Capacitor.isNativePlatform();
const getServerSnapshot = () => false;

const sections = [
  {
    icon: ShieldCheck,
    title: "Dijital içerik ve cayma hakkı",
    body: (
      <>
        <p>
          Kredi, deneme ve diğer dijital içerikler elektronik ortamda sunulur.
          Cayma hakkı ve istisnaları hizmetin niteliğine ve yürürlükteki
          tüketici mevzuatına göre değerlendirilir. Elektronik ortamda anında
          ifa veya anında teslim için kanuni istisna uygulanabilir; işlem
          öncesinde gerekli bilgilendirme ve ilgili onaylar sağlanmalıdır.
          Her kredi yüklemesi tüm tüketici haklarını otomatik olarak kaldırmaz.
        </p>
        <p>
          Bu şartlar oluşmadan teslim edilen, hiç teslim edilmeyen, ayıplı
          sunulan veya mükerrer ücretlendirilen işlemlerde tüketicinin emredici
          mevzuattan doğan hakları saklıdır.
        </p>
      </>
    ),
  },
  {
    icon: CreditCard,
    title: "Tek seferlik kredi alımları",
    body: (
      <p>
        Kredi paketleri tek seferlik satın alımdır ve kendiliğinden yenilenmez.
        Teslim edilmiş ve kullanılmaya başlanmış dijital kredilere ilişkin
        talepler; satın alma anındaki onaylar, kullanım durumu ve yürürlükteki
        mevzuat birlikte değerlendirilerek sonuçlandırılır.
      </p>
    ),
  },
  {
    icon: RefreshCw,
    title: "Premium abonelik, yenileme ve iptal",
    body: (
      <>
        <p>
          Bu bölüm yalnızca Google Play üzerinden satın alınan Premium planlar
          için geçerlidir. Plan, Google Play satın alma ekranında otomatik
          yenilenen abonelik olarak belirtilmişse dönem sonunda yenilenebilir;
          yenileme tarihi ve bedeli ödeme onayından önce Google Play tarafından
          gösterilir.
        </p>
        <p>
          İptal, sonraki yenilemeyi durdurur; mevcut erişim süresi ve olası
          iade, ilgili mağaza koşulları ile emredici tüketici mevzuatına göre
          belirlenir. Uygulamayı silmek aboneliği iptal etmez.
        </p>
        <a
          href="https://play.google.com/store/account/subscriptions"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 py-2 font-bold text-[var(--ts-brand)] hover:border-[var(--ts-brand)]"
        >
          Google Play aboneliklerini aç
          <ExternalLink size={15} aria-hidden="true" />
        </a>
      </>
    ),
  },
  {
    icon: CheckCircle2,
    title: "Teknik sorunlar ve hatalı işlemler",
    body: (
      <p>
        Teosfer altyapısından kaynaklanan erişim sorunu, eksik teslim, hatalı
        kredi düşümü veya mükerrer tahsilat bildirimi işlem kayıtlarıyla
        incelenir. Doğrulanan durumda uygun kredi düzeltmesi, yeniden erişim
        veya mevzuata ve ödeme kanalının kurallarına uygun iade uygulanır.
      </p>
    ),
  },
  {
    icon: CreditCard,
    title: "Deneme erişim süresi ve eski işlemler",
    body: (
      <>
        <p>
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
        </p>
      </>
    ),
  },
];

export default function IadeKosullariPage() {
  const [openSection, setOpenSection] = useState<number | null>(0);
  const nativeApp = useSyncExternalStore(subscribe, getNativeSnapshot, getServerSnapshot);

  return (
    <main className="bg-[var(--ts-bg)] px-4 py-5 text-[var(--ts-text)] sm:px-6 sm:py-8">
      <div className="mx-auto max-w-3xl">
        {!nativeApp && (
        <Link
          href="/panel/ayarlar"
          aria-label="Ayarlara geri dön"
          className="mb-4 inline-flex size-10 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text)] md:hidden"
        >
          <ArrowLeft size={19} aria-hidden="true" />
        </Link>
        )}

        <article className="rounded-3xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 shadow-sm sm:p-8">
          <header className="flex items-start justify-between gap-4 border-b border-[var(--ts-border)] pb-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-brand)]">
                <RefreshCw size={23} aria-hidden="true" />
              </div>
              <div>
                <p className="mb-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[var(--ts-brand)]">
                  Ödeme güvencesi
                </p>
                <h1 className="text-xl font-black leading-tight sm:text-2xl">
                  İptal ve İade Koşulları
                </h1>
                <p className="mt-1 text-xs text-[var(--ts-text-secondary)]">
                  Son güncelleme: 4 Ekim 2026
                </p>
              </div>
            </div>
            {!nativeApp && (
            <Link
              href="/"
              className="hidden shrink-0 items-center gap-1.5 text-xs font-bold text-[var(--ts-text-secondary)] hover:text-[var(--ts-brand)] md:inline-flex"
            >
              <ArrowLeft size={15} aria-hidden="true" /> Ana Sayfa
            </Link>
            )}
          </header>

          <div className="mt-5 space-y-3">
            {sections.map(({ icon: Icon, title, body }, index) => {
              const isOpen = openSection === index;
              const contentId = `iade-kosulu-${index}`;

              return (
                <section
                  key={title}
                  className={`overflow-hidden rounded-2xl border ${
                    isOpen
                      ? "border-[var(--ts-brand)]/45 bg-[var(--ts-brand-soft)]"
                      : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)]"
                  }`}
                >
                  <h2>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={contentId}
                      onClick={() => setOpenSection(isOpen ? null : index)}
                      className="flex w-full items-center gap-3 p-4 text-left sm:p-5"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-brand)]">
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 font-extrabold text-[var(--ts-text)]">
                        {title}
                      </span>
                      <ChevronDown
                        size={19}
                        aria-hidden="true"
                        className={`shrink-0 text-[var(--ts-text-secondary)] ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </h2>

                  {isOpen && (
                    <div
                      id={contentId}
                      className="border-t border-[var(--ts-border)] px-4 pb-4 pt-3 sm:px-5 sm:pb-5"
                    >
                      <div className="space-y-2 sm:pl-12 text-sm leading-6 text-[var(--ts-text-secondary)]">
                        {body}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          <aside className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-4">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 shrink-0 text-[var(--ts-brand)]"
                size={19}
                aria-hidden="true"
              />
              <div>
                <h2 className="font-extrabold">Talep oluşturma</h2>
                <p className="mt-1 text-sm leading-6 text-[var(--ts-text-secondary)]">
                  Kayıtlı e-posta adresinizden sipariş numarası ve sorun
                  açıklamasıyla bize ulaşın. Kart numarası, şifre veya CVV
                  göndermeyin.
                </p>
                <a
                  href="mailto:7teosfer@gmail.com"
                  className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 py-2 text-sm font-bold text-[var(--ts-text)] hover:border-[var(--ts-brand)] hover:text-[var(--ts-brand)]"
                >
                  <Mail size={16} aria-hidden="true" /> 7teosfer@gmail.com
                </a>
              </div>
            </div>
          </aside>

          <section className="mt-4 rounded-2xl border border-[var(--ts-border)] p-4 text-sm">
            <h2 className="mb-3 font-extrabold">Hizmet sağlayıcı ve başvuru bilgileri</h2>
            <div className="space-y-2">
          <p><strong>Hizmet sağlayıcı:</strong> Yasir Karaköy — TEOSFER</p>
          <p><strong>Adres:</strong> Karaköy Mah. Karaköy Sok. No:46/A, Battalgazi / Malatya, Türkiye</p>
          <p><strong>E-posta:</strong> <a href="mailto:7teosfer@gmail.com" className="font-bold underline">7teosfer@gmail.com</a></p>
          <p><strong>Telefon:</strong> <a href="tel:+905537944473" className="font-bold underline">0553 794 44 73</a></p>
        </div>
          </section>

          <p className="mt-4 text-xs leading-5 text-[var(--ts-text-secondary)]">
            Bu koşullar, 6502 sayılı Kanun ve ilgili ikincil mevzuattan doğan
            zorunlu tüketici haklarını sınırlamaz.
          </p>
        </article>
      </div>
    </main>
  );
}
