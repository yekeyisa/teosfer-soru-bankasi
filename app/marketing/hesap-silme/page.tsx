"use client";

import { useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Mail, ShieldAlert, Trash2 } from "lucide-react";

const SUPPORT_EMAIL = "7teosfer@gmail.com";

const subscribe = () => () => {};
const getNativeSnapshot = () => Capacitor.isNativePlatform();
const getServerSnapshot = () => false;

export default function HesapSilmePage() {
  const nativeApp = useSyncExternalStore(subscribe, getNativeSnapshot, getServerSnapshot);
  const mailSubject = encodeURIComponent("TEOSFER hesap silme talebi");
  const mailBody = encodeURIComponent(
    "TEOSFER hesabımın ve hesabımla ilişkili kişisel verilerin silinmesini talep ediyorum.\n\nKayıtlı e-posta adresim: "
  );

  return (
    <main className="bg-[var(--ts-bg)] px-4 py-4 text-[var(--ts-text)] sm:px-6 md:py-12">
      <div className="mx-auto max-w-2xl">
        <header className="mb-4 flex items-center gap-3">
        {!nativeApp && (
        <Link
          href="/panel/ayarlar"
          aria-label="Ayarlara dön"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] transition-colors hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
        )}
          <h1 className="text-[21px] font-extrabold tracking-[-0.03em] text-[var(--ts-text)]">
            Hesap silme
          </h1>
        </header>

        <section className="rounded-3xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-rose-500/20 bg-rose-500/10 text-rose-500">
              <Trash2 size={21} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold tracking-[-0.02em] text-[var(--ts-text)]">
                Hesabını kalıcı olarak sil
              </h2>
              <p className="mt-1 text-sm leading-6 text-[var(--ts-text-secondary)]">
                Hesabına erişebiliyorsan silme işlemini güvenli biçimde Ayarlar içinden başlat.
              </p>
            </div>
          </div>

          <Link
            href="/panel/ayarlar"
            className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 text-sm font-bold text-white transition-colors hover:bg-[var(--ts-brand-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
          >
            Hesap ayarlarına git
            <ChevronRight size={17} aria-hidden="true" />
          </Link>

          <p className="mt-3 text-center text-xs leading-5 text-[var(--ts-text-secondary)]">
            Yol: Profil → Ayarlar → Hesabı sil
          </p>
        </section>

        <section className="mt-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert size={19} className="mt-0.5 shrink-0 text-[var(--ts-brand)]" aria-hidden="true" />
            <div>
              <h2 className="font-bold text-[var(--ts-text)]">Google Play aboneliğini kontrol et</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                Hesabı silmek yenilenen Google Play aboneliğini otomatik iptal etmeyebilir. Aktif aboneliğin varsa önce Google Play abonelik yönetiminden iptal et.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
              <Mail size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-[var(--ts-text)]">Uygulamaya erişemiyor musun?</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
                Kayıtlı e-posta adresinden destek ekibine hesap silme talebi gönder. Kimlik doğrulaması için yalnız gerekli bilgiler istenir.
              </p>
              <a
                href={`mailto:${SUPPORT_EMAIL}?subject=${mailSubject}&body=${mailBody}`}
                className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3 text-xs font-bold text-[var(--ts-text-secondary)] transition-colors hover:border-[var(--ts-brand)]/35 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
              >
                <Mail size={15} aria-hidden="true" /> {SUPPORT_EMAIL}
              </a>
            </div>
          </div>
        </section>

        <section className="mt-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 shadow-sm">
          <h2 className="font-bold text-[var(--ts-text)]">Silme işleminden sonra</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)]">
            Kullanıcı hesabın ile bağlı profil ve çalışma verilerin silinmek üzere işleme alınır. Yasal yükümlülük, dolandırıcılık önleme veya finansal kayıt saklama zorunluluğu bulunan sınırlı kayıtlar gerektiği ölçüde tutulabilir ya da kullanıcı kimliğiyle bağlantısı kaldırılabilir.
          </p>
        </section>
      </div>
    </main>
  );
}
