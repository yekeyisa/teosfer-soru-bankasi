import Link from "next/link";
import { ArrowLeft, Mail, ShieldAlert, Trash2 } from "lucide-react";

const SUPPORT_EMAIL = "7teosfer@gmail.com";

export default function HesapSilmePage() {
  const mailSubject = encodeURIComponent("TEOSFER hesap silme talebi");
  const mailBody = encodeURIComponent(
    "TEOSFER hesabımın ve hesabımla ilişkili kişisel verilerin silinmesini talep ediyorum.\n\nKayıtlı e-posta adresim: "
  );

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-14 text-slate-800 dark:bg-[#0a0d14] dark:text-slate-300 sm:px-8">
      <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/60 sm:p-10">
        <div className="mb-8 flex items-start justify-between gap-4 border-b border-slate-100 pb-6 dark:border-slate-800/80">
          <div className="flex items-start gap-3">
            <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-2.5 text-rose-500">
              <Trash2 size={25} />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.16em] text-rose-500">
                Veri kontrolü
              </p>
              <h1 className="mt-1 text-2xl font-black text-slate-950 dark:text-white">
                TEOSFER hesabını silme
              </h1>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 transition hover:text-[#C1A15D]"
          >
            <ArrowLeft size={16} /> Ana Sayfa
          </Link>
        </div>

        <div className="space-y-6 text-sm leading-7 text-slate-600 dark:text-slate-400">
          <section>
            <h2 className="text-base font-black text-slate-950 dark:text-white">
              Uygulama içinden silme
            </h2>
            <p className="mt-2">
              Hesabınıza erişebiliyorsanız en hızlı yol <strong>Profil → Ayarlar → Hesabı Sil</strong>
              bölümüdür. İşlem kalıcıdır ve yeniden giriş yapılamaz.
            </p>
            <Link
              href="/panel/ayarlar"
              className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-rose-600 px-4 text-xs font-black text-white transition hover:bg-rose-500"
            >
              Hesap ayarlarına git
            </Link>
          </section>

          <section className="rounded-2xl border border-[#C1A15D]/20 bg-[#C1A15D]/[0.07] p-4">
            <div className="flex items-start gap-3">
              <ShieldAlert size={19} className="mt-0.5 shrink-0 text-[#C1A15D]" />
              <div>
                <h2 className="font-black text-slate-950 dark:text-white">
                  Aktif Google Play aboneliği
                </h2>
                <p className="mt-1">
                  Hesabın silinmesi Google Play&apos;deki yenilenen aboneliği otomatik olarak iptal
                  etmeyebilir. Aktif aboneliğiniz varsa hesabı silmeden önce Google Play abonelik
                  yönetiminden iptal edin.
                </p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-base font-black text-slate-950 dark:text-white">
              Uygulamaya erişemiyorsanız
            </h2>
            <p className="mt-2">
              Kayıtlı e-posta adresinizden aşağıdaki destek adresine hesap silme talebi gönderebilirsiniz.
              Kimlik doğrulaması için yalnızca talebi işlemek için gerekli bilgiler istenir.
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${mailSubject}&body=${mailBody}`}
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-4 text-xs font-black text-slate-700 transition hover:border-[#C1A15D]/35 hover:text-[#C1A15D] dark:border-white/10 dark:text-slate-200"
            >
              <Mail size={16} /> {SUPPORT_EMAIL}
            </a>
          </section>

          <section>
            <h2 className="text-base font-black text-slate-950 dark:text-white">
              Silinen veriler
            </h2>
            <p className="mt-2">
              Hesap silme işlemi kullanıcı hesabını ve hesaba bağlı profil/çalışma verilerini silmek için
              tasarlanmıştır. Yasal yükümlülük, dolandırıcılık önleme veya finansal kayıt saklama zorunluluğu
              bulunan sınırlı kayıtlar gerektiği ölçüde tutulabilir veya kullanıcı kimliğiyle bağlantısı kaldırılabilir.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
