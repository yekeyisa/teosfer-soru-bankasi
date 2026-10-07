"use client";

import { useState, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import Link from "next/link";
import InfoLink from "@/components/marketing/InfoLink";
import {
  ArrowLeft,
  ChevronDown,
  Cookie,
  CreditCard,
  Database,
  FileText,
  Fingerprint,
  HardDrive,
  Image,
  LockKeyhole,
  Mail,
  Megaphone,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";

const subscribe = () => () => {};
const getNativeSnapshot = () => Capacitor.isNativePlatform();
const getServerSnapshot = () => false;

const sections = [
  {
    icon: Database,
    title: "1. Toplanan Veriler",
    body: (
      <>
        <p>
          TEOSFER, hizmetin sağlanması için aşağıdaki veri kategorilerini
          işleyebilir:
        </p>

        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-[var(--ts-text)]">
              Hesap ve profil bilgileri:
            </strong>{" "}
            Ad ve soyad, e-posta adresi, kullanıcı hesabı kimliği, sınav
            tercihi, çalışma hedefleri ve kullanıcı tarafından belirlenen diğer
            profil tercihleri.
          </li>

          <li>
            <strong className="text-[var(--ts-text)]">
              Eğitim ve uygulama kullanım verileri:
            </strong>{" "}
            Çözülen sorular, verilen cevaplar, doğru/yanlış durumları, sınav ve
            test sonuçları, net ve puan bilgileri, çalışma süreleri, branş
            performansı, hata kayıtları, günlük çalışma planları, streak
            bilgileri, düello sonuçları ve benzeri uygulama içi ilerleme
            verileri.
          </li>

          <li>
            <strong className="text-[var(--ts-text)]">
              Kullanıcı tarafından oluşturulan içerikler:
            </strong>{" "}
            Kullanıcının isteğe bağlı olarak oluşturduğu kişisel çalışma
            notları ve benzeri içerikler.
          </li>

          <li>
            <strong className="text-[var(--ts-text)]">
              Profil fotoğrafı:
            </strong>{" "}
            Kullanıcının isteğe bağlı olarak yüklediği profil fotoğrafı.
          </li>

          <li>
            <strong className="text-[var(--ts-text)]">
              Satın alma ve abonelik bilgileri:
            </strong>{" "}
            Google Play üzerinden gerçekleştirilen Premium üyelik veya dijital
            ürün işlemlerine ilişkin ürün, abonelik, işlem ve satın alma
            geçmişi bilgileri. TEOSFER, Android uygulamasındaki Google Play
            satın alımlarında kullanıcının tam kredi/banka kartı numarasını
            almaz veya saklamaz. Ödeme işlemleri Google Play&apos;in kendi ödeme
            sistemi tarafından gerçekleştirilir.
          </li>

          <li>
            <strong className="text-[var(--ts-text)]">
              Reklam ve teknik veriler:
            </strong>{" "}
            Android uygulamasındaki ödüllü reklam özelliğinin sağlanması
            kapsamında Google AdMob / Google Mobile Ads SDK; IP adresi,
            yaklaşık konum çıkarımı, uygulama etkileşimleri, reklam
            etkileşimleri, tanılama bilgileri ve Android Advertising ID (AAID),
            App Set ID veya benzeri cihaz/uygulama tanımlayıcılarını
            işleyebilir. Google Mobile Ads SDK verileri aktarım sırasında TLS
            ile şifrelenir.
          </li>

          <li>
            <strong className="text-[var(--ts-text)]">
              Güvenlik ve kötüye kullanım önleme verileri:
            </strong>{" "}
            Hesap oluşturma ve hassas kimlik doğrulama işlemlerinin botlardan ve
            otomatik kötüye kullanımdan korunması için Cloudflare Turnstile
            kullanılabilir.
          </li>

          <li>
            <strong className="text-[var(--ts-text)]">
              Oturum ve güvenlik verileri:
            </strong>{" "}
            Giriş oturumları, gerekli teknik kimlikler, güvenlik doğrulamaları
            ve yetkisiz kullanımın önlenmesi için gerekli teknik kayıtlar
            işlenebilir.
          </li>
        </ul>
      </>
    ),
  },
  {
    icon: ShieldCheck,
    title: "2. Verilerin Kullanım Amaçları",
    body: (
      <ul className="list-disc space-y-2 pl-5">
        <li>Kullanıcı hesabı oluşturmak, doğrulamak ve yönetmek,</li>
        <li>
          TEOSFER&apos;in sınav, test, günlük çalışma ve düello özelliklerini
          sağlamak,
        </li>
        <li>Kullanıcının çalışma geçmişini ve gelişimini kaydetmek,</li>
        <li>
          Zayıf branş, hata tekrarı ve kişiselleştirilmiş çalışma önerileri
          oluşturmak,
        </li>
        <li>Abonelik ve dijital ürün haklarını doğrulamak,</li>
        <li>Ödüllü reklamları göstermek ve reklam ödüllerini doğrulamak,</li>
        <li>
          Güvenlik, sahtekârlık önleme ve kötüye kullanım kontrollerini
          gerçekleştirmek,
        </li>
        <li>
          Kullanıcıya hesap doğrulama, parola sıfırlama ve gerekli hizmet
          bildirimlerini göndermek,
        </li>
        <li>
          Sistemin güvenilirliğini, performansını ve işleyişini ölçmek ve
          iyileştirmek,
        </li>
        <li>Yasal yükümlülükleri yerine getirmek.</li>
      </ul>
    ),
  },
  {
    icon: Users,
    title: "3. Üçüncü Taraf Hizmet Sağlayıcıları",
    body: (
      <ul className="list-disc space-y-2 pl-5">
        <li>
          <strong className="text-[var(--ts-text)]">Supabase:</strong>{" "}
          Kullanıcı kimlik doğrulaması, veritabanı, dosya depolama ve ilgili
          backend hizmetleri.
        </li>

        <li>
          <strong className="text-[var(--ts-text)]">
            Google Play Billing:
          </strong>{" "}
          Android uygulamasındaki dijital satın alma ve abonelik ödemeleri.
        </li>

        <li>
          <strong className="text-[var(--ts-text)]">RevenueCat:</strong>{" "}
          Google Play satın alma ve aboneliklerinin doğrulanması, hak yönetimi
          ve satın alma geçmişinin işlenmesi.
        </li>

        <li>
          <strong className="text-[var(--ts-text)]">
            Google AdMob / Google Mobile Ads SDK:
          </strong>{" "}
          Android uygulamasındaki ödüllü reklamlar, reklam ölçümü, analiz ve
          reklam sahtekârlığının önlenmesi.
        </li>

        <li>
          <strong className="text-[var(--ts-text)]">
            Cloudflare Turnstile:
          </strong>{" "}
          Bot, otomatik saldırı, sahte hesap ve kötüye kullanım girişimlerinin
          tespiti.
        </li>

        <li>
          <strong className="text-[var(--ts-text)]">
            Barındırma ve altyapı sağlayıcıları:
          </strong>{" "}
          Uygulamanın ve web hizmetlerinin güvenli biçimde sunulması için
          gerekli sunucu ve ağ altyapısı.
        </li>
      </ul>
    ),
  },
  {
    icon: Fingerprint,
    title: "4. Android Advertising ID — AAID",
    body: (
      <p>
        TEOSFER Android uygulamasında Google AdMob kullanılmaktadır. Google
        Mobile Ads SDK, Android Advertising ID&apos;yi (AAID) reklam gösterimi,
        ölçümü, kullanıcı analizi ve sahtekârlık önleme amaçlarıyla işleyebilir.
        Kullanıcılar Android cihaz ayarları üzerinden reklam kimliğini diledikleri
        zaman sıfırlama veya silme kontrolüne sahiptir.
      </p>
    ),
  },
  {
    icon: Megaphone,
    title: "5. Reklam Tercihleri ve Rıza",
    body: (
      <p>
        TEOSFER&apos;in Android sürümünde ödüllü reklamlar kullanılabilir.
        Uygulanabilir olduğu durumlarda Google User Messaging Platform (UMP) /
        AdMob consent mekanizmaları aracılığıyla kullanıcının reklam gizlilik
        tercihleri alınır ve geçerli mevzuat ile Google politikaları
        çerçevesinde uygulanır.
      </p>
    ),
  },
  {
    icon: CreditCard,
    title: "6. Ödeme Güvenliği",
    body: (
      <p>
        Android uygulamasındaki dijital Premium ve kredi satın alma işlemleri
        Google Play&apos;in kendi ödeme altyapısı üzerinden gerçekleştirilir.
        TEOSFER Android uygulaması kullanıcının tam kredi kartı veya banka kartı
        numarasını kendi sunucularında almaz ve saklamaz. Android uygulaması
        içindeki dijital ürün alımlarında Iyzico kullanılmaz. Web sürümündeki
        ödemeler Google Play sisteminden ayrıdır.
      </p>
    ),
  },
  {
    icon: Image,
    title: "7. Profil Fotoğrafı ve Kullanıcı İçerikleri",
    body: (
      <p>
        Kullanıcılar isteğe bağlı olarak profil fotoğrafı yükleyebilir veya
        kişisel çalışma notları oluşturabilir. Bu içerikler kullanıcı hesabına
        bağlı olarak saklanır. Kullanıcının düello veya sıralama özelliklerine
        katılması halinde profil adı, profil fotoğrafı ve puan bilgileri diğer
        kullanıcılara ilgili özelliğin gerektirdiği ölçüde gösterilebilir.
      </p>
    ),
  },
  {
    icon: LockKeyhole,
    title: "8. Sınav Güvenliği ve Dijital Filigran",
    body: (
      <p>
        TEOSFER sınav ve soru içeriklerinin yetkisiz kopyalanmasını veya
        paylaşılmasını önlemek amacıyla sınav ekranlarında kullanıcı hesabına
        veya oturuma bağlı tanımlayıcı bilgileri dijital filigran olarak
        gösterebilir.
      </p>
    ),
  },
  {
    icon: ShieldCheck,
    title: "9. Veri Güvenliği",
    body: (
      <p>
        Sunuculara aktarılan tüm veriler HTTPS/TLS gibi güncel aktarım
        şifreleme yöntemleri kullanılarak iletilir. Kullanıcı verilerine erişim
        güçlü kimlik doğrulama, yetkilendirme ve veritabanı erişim kontrolleriyle
        sınırlandırılır.
      </p>
    ),
  },
  {
    icon: HardDrive,
    title: "10. Saklama Süreleri",
    body: (
      <p>
        Kullanıcı hesabına bağlı veriler hesabın aktif kaldığı süre boyunca
        saklanır. Hesap silme işlemi sonrasında kullanıcı hesabına bağlı profil
        ve çalışma verileri silinir veya kimlikle ilişkilendirilemez hale
        getirilir. Yasal veya finansal kayıt zorunlulukları kapsamındaki sınırlı
        kayıtlar ilgili yasal süre boyunca tutulabilir.
      </p>
    ),
  },
  {
    icon: Trash2,
    title: "11. Hesap ve Veri Silme",
    body: (
      <>
        <p>
          Kullanıcı TEOSFER hesabını uygulama içerisinden{" "}
          <strong className="text-[var(--ts-text)]">
            Profil → Ayarlar → Hesabı Sil
          </strong>{" "}
          yolunu kullanarak kolayca silebilir.
        </p>

        <p>
          Uygulamaya doğrudan erişilemediği durumlarda TEOSFER&apos;in herkese
          açık web hesap silme sayfasından talepte bulunulabilir.
        </p>

        <InfoLink
          href="/marketing/hesap-silme"
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 py-2 font-bold text-[var(--ts-brand)] transition hover:border-[var(--ts-brand)]"
        >
          Hesap silme sayfasını aç
          <ArrowLeft
            size={15}
            aria-hidden="true"
            className="rotate-180"
          />
        </InfoLink>
      </>
    ),
  },
  {
    icon: Cookie,
    title: "12. Çerezler ve Yerel Depolama",
    body: (
      <p>
        TEOSFER web uygulaması ve Android WebView arayüzü; oturumun
        sürdürülmesi, oturum güvenliği ve temel uygulama işlevleri için
        çerezler, local storage ve benzeri teknik depolama yöntemlerinden
        yararlanabilir.
      </p>
    ),
  },
  {
    icon: UserRound,
    title: "13. Kullanıcı Hakları",
    body: (
      <>
        <p>
          Kullanıcılar uygulanabilir veri koruma mevzuatı kapsamında kişisel
          verileri hakkında bilgi talep etme, verilerin düzeltilmesini isteme
          ve silinmesini talep etme haklarına sahiptir.
        </p>

        <a
          href="mailto:7teosfer@gmail.com"
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 py-2 font-bold text-[var(--ts-brand)] transition hover:border-[var(--ts-brand)]"
        >
          <Mail size={16} aria-hidden="true" />
          7teosfer@gmail.com
        </a>
      </>
    ),
  },
  {
    icon: FileText,
    title: "14. Politika Değişiklikleri",
    body: (
      <p>
        Hizmet sağlayıcılarının veya veri işleme süreçlerinin güncellenmesi
        halinde bu Gizlilik Politikası güncellenir ve güncel sürüm bu adreste
        yayımlanır.
      </p>
    ),
  },
];

export default function GizlilikPolitikasiPage() {
  const [openSection, setOpenSection] = useState<number | null>(0);
  const nativeApp = useSyncExternalStore(subscribe, getNativeSnapshot, getServerSnapshot);

  return (
    <main className="bg-[var(--ts-bg)] px-4 py-5 text-[var(--ts-text)] sm:px-6 sm:py-8">
      <div className="mx-auto max-w-3xl">
        {/* Native uygulamada geri başlığı marketing layout tarafından gösterilir. */}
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
          {/* Başlık */}
          <header className="flex items-start justify-between gap-4 border-b border-[var(--ts-border)] pb-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-brand)]">
                <ShieldCheck size={23} aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <p className="mb-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[var(--ts-brand)]">
                  Gizlilik ve veri güvenliği
                </p>

                <h1 className="text-xl font-black leading-tight sm:text-2xl">
                  Gizlilik Politikası
                </h1>

                <p className="mt-1 text-xs text-[var(--ts-text-secondary)]">
                  Son güncelleme: 25 Eylül 2026
                </p>
              </div>
            </div>

            {!nativeApp && (
            <Link
              href="/"
              className="hidden shrink-0 items-center gap-1.5 text-xs font-bold text-[var(--ts-text-secondary)] transition hover:text-[var(--ts-brand)] md:inline-flex"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              Ana Sayfa
            </Link>
            )}
          </header>

          {/* Giriş */}
          <div className="mt-5">
            <p className="text-sm leading-6 text-[var(--ts-text-secondary)]">
              Bu Gizlilik Politikası, TEOSFER uygulaması ve ilgili web
              hizmetlerinde kullanıcı verilerinin nasıl toplandığını,
              kullanıldığını, aktarıldığını, saklandığını ve silindiğini açıklar.
            </p>

            <div className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-4">
              <div className="flex items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-brand)]">
                  <UserRound size={18} aria-hidden="true" />
                </div>

                <div className="min-w-0 space-y-1 text-sm leading-6 text-[var(--ts-text-secondary)]">
                  <p>
                    <strong className="text-[var(--ts-text)]">
                      Veri Sorumlusu / Geliştirici:
                    </strong>{" "}
                    TEOSFER (Yasir Karaköy)
                  </p>

                  <p>
                    <strong className="text-[var(--ts-text)]">
                      Yasal Adres:
                    </strong>{" "}
                    Karaköy Mah. Karaköy Sok. No:46/A, Battalgazi / Malatya,
                    Türkiye
                  </p>

                  <p className="break-words">
                    <strong className="text-[var(--ts-text)]">
                      Gizlilik ve Veri Talepleri:
                    </strong>{" "}
                    <a
                      href="mailto:7teosfer@gmail.com"
                      className="font-bold text-[var(--ts-brand)] hover:underline"
                    >
                      7teosfer@gmail.com
                    </a>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Accordion maddeleri */}
          <div className="mt-5 space-y-3">
            {sections.map(({ icon: Icon, title, body }, index) => {
              const isOpen = openSection === index;
              const contentId = `gizlilik-politikasi-${index}`;

              return (
                <section
                  key={title}
                  className={`overflow-hidden rounded-2xl border transition-colors ${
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
                      onClick={() =>
                        setOpenSection(isOpen ? null : index)
                      }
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
                        className={`shrink-0 text-[var(--ts-text-secondary)] transition-transform ${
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
                      <div className="space-y-3 sm:pl-12 text-sm leading-6 text-[var(--ts-text-secondary)]">
                        {body}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* Alt iletişim kartı */}
          <aside className="mt-4 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-4">
            <div className="flex items-start gap-3">
              <Mail
                size={19}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-[var(--ts-brand)]"
              />

              <div className="min-w-0">
                <h2 className="font-extrabold text-[var(--ts-text)]">
                  Gizlilik ve veri talepleri
                </h2>

                <p className="mt-1 text-sm leading-6 text-[var(--ts-text-secondary)]">
                  Kişisel verileriniz, hesap bilgileriniz veya veri silme
                  talepleriniz hakkında bizimle iletişime geçebilirsiniz.
                </p>

                <a
                  href="mailto:7teosfer@gmail.com"
                  className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-3 py-2 text-sm font-bold text-[var(--ts-text)] transition hover:border-[var(--ts-brand)] hover:text-[var(--ts-brand)]"
                >
                  <Mail size={16} aria-hidden="true" />
                  7teosfer@gmail.com
                </a>
              </div>
            </div>
          </aside>
        </article>
      </div>
    </main>
  );
}
