"use client";

import { useState, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import Link from "next/link";
import InfoLink from "@/components/marketing/InfoLink";
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  ChevronDown,
  FileText,
  Scale,
  ShieldCheck,
} from "lucide-react";

const subscribe = () => () => {};
const getNativeSnapshot = () => Capacitor.isNativePlatform();
const getServerSnapshot = () => false;

const sections = [
  {
    icon: ShieldCheck,
    title: "1. Taraflar ve Hizmetin Kapsamı",
    body: (
      <>
        <p>
          TEOSFER, Yasir Karaköy tarafından sunulan dijital sınav hazırlık
          platformudur. Branş testleri, denemeler, günlük çalışma, düello ve
          gelişim takibi gibi hizmetlerin kullanılmasına ilişkin koşulları
          açıklar. Ücretli işlemlerde ayrıca işlem öncesi bilgilendirme,
          ilgili sözleşme ve zorunlu tüketici mevzuatı uygulanır.
        </p>
        <div className="space-y-2">
          <p><strong>Hizmet sağlayıcı:</strong> Yasir Karaköy — TEOSFER</p>
          <p><strong>Adres:</strong> Karaköy Mah. Karaköy Sok. No:46/A, Battalgazi / Malatya, Türkiye</p>
          <p><strong>E-posta:</strong> <a href="mailto:7teosfer@gmail.com" className="font-bold underline">7teosfer@gmail.com</a></p>
          <p><strong>Telefon:</strong> <a href="tel:+905537944473" className="font-bold underline">0553 794 44 73</a></p>
        </div>
      </>
    ),
  },
  {
    icon: Scale,
    title: "2. Fikri ve Sınai Mülkiyet Hakları",
    body: (
      <p>
        Platformda yer alan tüm özgün sorular, deneme sınavları, konu özetleri,
        arayüz tasarımları, yazılım kodları ve grafik materyallerinin fikri
        mülkiyet hakları 5846 sayılı Fikir ve Sanat Eserleri Kanunu kapsamında
        ilgili hak sahiplerine aittir. İçeriklerin izinsiz kopyalanması, ekran
        görüntüsü alınarak çoğaltılması, dijital filigranların silinmeye
        çalışılması veya ticari platformlarda paylaşılması durumunda hukuki ve
        cezai yollara başvurulur.
      </p>
    ),
  },
  {
    icon: AlertTriangle,
    title: "3. Hesap Güvenliği ve Kullanım Kuralları",
    body: (
      <p>
        Kullanıcılar giriş bilgilerini gizli tutmalı; hesap paylaşımı,
        izinsiz içerik dağıtımı ve sistemin kötüye kullanılması önlenmelidir.
        Güvenlik riski veya somut ihlal halinde ölçülü erişim kısıtlaması
        uygulanabilir. Kullanıcı uygun olduğunda bilgilendirilir ve
        itirazını destek kanallarına iletebilir. Bu işlemler zorunlu tüketici
        haklarını ve sağlayıcının güvenlik yükümlülüklerini ortadan kaldırmaz.
      </p>
    ),
  },
  {
    icon: BellRing,
    title: "4. Değişiklik ve Bildirimler",
    body: (
      <>
        <p>
          Yeni işlemlere uygulanacak içerik kapsamı, kredi tutarı ve erişim
          koşulları işlem öncesinde açıklanır. Mevcut sözleşme süresi içinde
          koşullar tüketici aleyhine değiştirilmez; satın alınmış erişim hakları
          ve zorunlu tüketici hakları korunur.
        </p>
        <p>
          Kullanıcıyı etkileyen önemli değişiklikler kayıtlı e-posta ve
          platform üzerinden bildirilir. Koşulların yalnızca bu sayfada
          değiştirilmesi, önceki işlemlerde verilmiş hakları ortadan kaldırmaz.
        </p>
      </>
    ),
  },
  {
    icon: FileText,
    title: "5. Ücretli Denemelerin Erişim Dönemi",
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
  {
    icon: Scale,
    title: "6. Kredi, Premium ve Tüketici Hakları",
    body: (
      <>
        <p>
          Deneme erişim dönemi, hesabınızdaki kredilerin son kullanma tarihi
          anlamına gelmez. Kredi paketinin ve Premium planın kendi koşulları
          satın alma öncesinde ayrıca açıklanır. TEOSFER sınav başarısı veya
          belirli bir puan garantisi vermez.
        </p>
        <p>
          <InfoLink href="/marketing/mesafeli-satis" className="font-bold underline">Mesafeli satış bilgileri</InfoLink>
          {" ve "}
          <InfoLink href="/marketing/iade-kosullari" className="font-bold underline">iptal ve iade koşulları</InfoLink>
          {" "}ayrıca uygulanır. Hiçbir hüküm zorunlu tüketici haklarını sınırlamaz.
          Uyuşmazlıklarda yasal başvuru koşullarına göre tüketici hakem heyetlerine
          ve tüketici mahkemelerine başvurulabilir.
        </p>
      </>
    ),
  },
];

export default function KullanimKosullariPage() {
  const [openSection, setOpenSection] = useState<number | null>(0);
  const nativeApp = useSyncExternalStore(subscribe, getNativeSnapshot, getServerSnapshot);

  return (
    <main className="bg-[var(--ts-bg)] px-4 py-5 text-[var(--ts-text)] sm:px-6 sm:py-8">
      <div className="mx-auto max-w-3xl">
        {/* Mobil geri butonu */}
        {!nativeApp && (
        <Link
          href="/panel/ayarlar"
          aria-label="Ayarlara geri dön"
          className="
            mb-4
            inline-flex
            size-10
            items-center
            justify-center
            rounded-xl
            border
            border-[var(--ts-border)]
            bg-[var(--ts-surface)]
            text-[var(--ts-text)]
            transition
            hover:border-[var(--ts-brand)]/40
            hover:text-[var(--ts-brand)]
            md:hidden
          "
        >
          <ArrowLeft size={19} aria-hidden="true" />
        </Link>
        )}

        <article
          className="
            rounded-3xl
            border
            border-[var(--ts-border)]
            bg-[var(--ts-surface)]
            p-5
            shadow-sm
            sm:p-8
          "
        >
          {/* Üst başlık */}
          <header
            className="
              flex
              items-start
              justify-between
              gap-4
              border-b
              border-[var(--ts-border)]
              pb-5
            "
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="
                  flex
                  size-11
                  shrink-0
                  items-center
                  justify-center
                  rounded-2xl
                  border
                  border-[var(--ts-border)]
                  bg-[var(--ts-surface-soft)]
                  text-[var(--ts-brand)]
                "
              >
                <FileText size={23} aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <p
                  className="
                    mb-1
                    text-[11px]
                    font-extrabold
                    uppercase
                    tracking-[0.16em]
                    text-[var(--ts-brand)]
                  "
                >
                  Hukuki bilgiler
                </p>

                <h1
                  className="
                    text-xl
                    font-black
                    leading-tight
                    text-[var(--ts-text)]
                    sm:text-2xl
                  "
                >
                  Kullanım Koşulları ve Üyelik Sözleşmesi
                </h1>

                <p className="mt-1 text-xs text-[var(--ts-text-secondary)]">
                  Son güncelleme: 4 Ekim 2026
                </p>
              </div>
            </div>

            {!nativeApp && (
            <Link
              href="/"
              className="
                hidden
                shrink-0
                items-center
                gap-1.5
                text-xs
                font-bold
                text-[var(--ts-text-secondary)]
                transition
                hover:text-[var(--ts-brand)]
                md:inline-flex
              "
            >
              <ArrowLeft size={15} aria-hidden="true" />
              Ana Sayfa
            </Link>
            )}
          </header>

          {/* Accordion */}
          <div className="mt-5 space-y-3">
            {sections.map(({ icon: Icon, title, body }, index) => {
              const isOpen = openSection === index;
              const contentId = `kullanim-kosulu-${index}`;

              return (
                <section
                  key={title}
                  className={[
                    "overflow-hidden rounded-2xl border transition-colors",
                    isOpen
                      ? "border-[var(--ts-brand)]/45 bg-[var(--ts-brand-soft)]"
                      : "border-[var(--ts-border)] bg-[var(--ts-surface-soft)]",
                  ].join(" ")}
                >
                  <h2>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={contentId}
                      onClick={() =>
                        setOpenSection(isOpen ? null : index)
                      }
                      className="
                        flex
                        w-full
                        items-center
                        gap-3
                        p-4
                        text-left
                        sm:p-5
                      "
                    >
                      <span
                        className="
                          flex
                          size-9
                          shrink-0
                          items-center
                          justify-center
                          rounded-xl
                          border
                          border-[var(--ts-border)]
                          bg-[var(--ts-surface)]
                          text-[var(--ts-brand)]
                        "
                      >
                        <Icon size={18} aria-hidden="true" />
                      </span>

                      <span
                        className="
                          min-w-0
                          flex-1
                          font-extrabold
                          text-[var(--ts-text)]
                        "
                      >
                        {title}
                      </span>

                      <ChevronDown
                        size={19}
                        aria-hidden="true"
                        className={[
                          "shrink-0 text-[var(--ts-text-secondary)] transition-transform duration-200",
                          isOpen ? "rotate-180" : "",
                        ].join(" ")}
                      />
                    </button>
                  </h2>

                  {isOpen && (
                    <div
                      id={contentId}
                      className="
                        border-t
                        border-[var(--ts-border)]
                        px-4
                        pb-4
                        pt-3
                        sm:px-5
                        sm:pb-5
                      "
                    >
                      <div
                        className="
                          space-y-3
                          sm:pl-12
                          text-sm
                          leading-6
                          text-[var(--ts-text-secondary)]
                        "
                      >
                        {body}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* Alt bilgi */}
          <aside
            className="
              mt-4
              rounded-2xl
              border
              border-[var(--ts-border)]
              bg-[var(--ts-surface-soft)]
              p-4
            "
          >
            <div className="flex items-start gap-3">
              <ShieldCheck
                size={19}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-[var(--ts-brand)]"
              />

              <div>
                <h2 className="font-extrabold text-[var(--ts-text)]">
                  Sözleşme hükümleri
                </h2>

                <p
                  className="
                    mt-1
                    text-sm
                    leading-6
                    text-[var(--ts-text-secondary)]
                  "
                >
                  Platformun kullanılması, yukarıdaki kullanım koşulları ve
                  üyelik hükümleri kapsamında değerlendirilir.
                </p>
              </div>
            </div>
          </aside>
        </article>
      </div>
    </main>
  );
}
