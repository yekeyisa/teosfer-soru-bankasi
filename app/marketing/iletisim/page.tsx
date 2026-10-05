"use client";
import Link from "next/link";
import { ArrowLeft, Mail, MessageCircle, ShieldCheck } from "lucide-react";

export default function IletisimPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-4 text-[var(--ts-text)] sm:px-6 sm:py-6">
      <Link
        href="/panel/profil"
        aria-label="Profile dön"
        className="mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] transition-colors hover:bg-[var(--ts-surface-soft)] hover:text-[var(--ts-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
      >
        <ArrowLeft size={18} aria-hidden="true" />
      </Link>

      <div className="rounded-3xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 shadow-[var(--ts-shadow)] sm:p-6">
        
        {/* Sayfa başlığı */}
        <div className="mb-4 flex items-center border-b border-[var(--ts-border)] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
              <Mail size={21} />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-[var(--ts-text)] sm:text-2xl">
                İletişim ve Destek
              </h1>
              <p className="mt-1 text-xs text-[var(--ts-text-secondary)]">
                Soruların ve destek taleplerin için bize ulaşabilirsin.
              </p>
            </div>
          </div>
        </div>

        {/* İletişim Kartları */}
        <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-4">
            <div className="flex items-center gap-3 text-[var(--ts-brand)]">
              <Mail size={19} />
              <h3 className="text-sm font-bold text-[var(--ts-text)]">E-posta desteği</h3>
            </div>
            <p className="text-xs text-[var(--ts-text-secondary)]">
              Resmî talepler ve kurumsal yazışmalar
            </p>
            <p className="text-sm font-semibold text-[var(--ts-text)]">
              <a href="mailto:7teosfer@gmail.com" className="hover:underline">7teosfer@gmail.com</a>
            </p>
          </div>

          <div className="space-y-2 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-4">
            <div className="flex items-center gap-3 text-[var(--ts-brand)]">
              <MessageCircle size={19} />
              <h3 className="text-sm font-bold text-[var(--ts-text)]">Telefon desteği</h3>
            </div>
            <p className="text-xs text-[var(--ts-text-secondary)]">
              Bakiye ve teknik destek talepleri
            </p>
            <p className="text-sm font-semibold text-[var(--ts-brand)]">
              <a href="tel:+905537944473" className="hover:underline">0553 794 44 73</a>
            </p>
          </div>

        </div>

        <section className="mb-4 rounded-2xl border border-[var(--ts-border)] p-4 text-sm">
          <h2 className="mb-3 font-bold">Hizmet sağlayıcı</h2>
          <div className="space-y-2">
          <p><strong>Hizmet sağlayıcı:</strong> Yasir Karaköy — TEOSFER</p>
          <p><strong>Adres:</strong> Karaköy Mah. Karaköy Sok. No:46/A, Battalgazi / Malatya, Türkiye</p>
          <p><strong>E-posta:</strong> <a href="mailto:7teosfer@gmail.com" className="font-bold underline">7teosfer@gmail.com</a></p>
          <p><strong>Telefon:</strong> <a href="tel:+905537944473" className="font-bold underline">0553 794 44 73</a></p>
        </div>
        </section>

        {/* Bilgilendirme Notu */}
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-brand-soft)] px-4 py-3 text-xs text-[var(--ts-text-secondary)]">
          <ShieldCheck size={18} className="shrink-0 text-[var(--ts-brand)]" />
          <span>
            Destek taleplerinizi kayıtlı e-posta adresinizden işlem bilgileriyle
            iletebilirsiniz. Şifre, kart numarası veya CVV göndermeyin.
          </span>
        </div>
      </div>
    </div>
  );
}
