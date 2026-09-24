"use client";
import React from "react";
import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck, Scale, AlertTriangle } from "lucide-react";

export default function KullanimKosullariPage() {
  return (
    <main className="bg-[var(--ts-bg)] px-4 py-4 text-[var(--ts-text)] transition-colors duration-300 sm:px-8 md:py-16">
      <div className="mx-auto mb-2.5 max-w-4xl md:hidden">
        <Link
          href="/panel/ayarlar"
          aria-label="Ayarlara dön"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-muted)] transition-colors hover:bg-[var(--ts-surface-2)] hover:text-[var(--ts-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
      </div>

      <div className="mx-auto max-w-4xl rounded-3xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 shadow-sm sm:p-10">
        
        {/* Üst Başlık & Geri Butonu */}
        <div className="mb-8 flex items-start justify-between gap-4 border-b border-[var(--ts-border)] pb-6">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] p-2.5 text-[var(--ts-brand)]">
              <FileText size={26} />
            </div>
            <div>
              <h1 className="text-lg font-black text-[var(--ts-text)] sm:text-2xl">
                KULLANIM KOŞULLARI VE ÜYELİK SÖZLEŞMESİ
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
        <div className="space-y-8 text-sm leading-relaxed text-[var(--ts-text-muted)]">
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-base font-bold text-[var(--ts-brand)]">
              <ShieldCheck size={18} />
              <h2>1. TARAFLAR VE HİZMETİN KAPSAMI</h2>
            </div>
            <p>
              Bu sözleşme, Teosfer platformuna kayıt olan kullanıcı ile Teosfer Akademi arasında düzenlenmiştir. Teosfer; adaylara online karma denemeler, branş testleri, 1v1 canlı düellolar ve konu notları sunan dijital bir sınav hazırlık platformudur. Siteye kayıt olan her kullanıcı bu şartları peşinen kabul etmiş sayılır.
            </p>
          </section>

          <section className="space-y-2">
            <div className="flex items-center gap-2 text-base font-bold text-[var(--ts-brand)]">
              <Scale size={18} />
              <h2>2. FİKRİ VE SINAİ MÜLKİYET HAKLARI</h2>
            </div>
            <p>
              Platformda yer alan tüm özgün sorular, deneme sınavları, konu özetleri, arayüz tasarımları, yazılım kodları ve grafik materyallerinin fikri mülkiyet hakları 5846 sayılı Fikir ve Sanat Eserleri Kanunu kapsamında Teosfer Akademi&apos;ye aittir. İçeriklerin izinsiz kopyalanması, ekran görüntüsü alınarak çoğaltılması, dijital filigranların silinmeye çalışılması veya ticari platformlarda paylaşılması durumunda hukuki ve cezai yollara başvurulur.
            </p>
          </section>

          <section className="space-y-2">
            <div className="flex items-center gap-2 text-base font-bold text-[var(--ts-brand)]">
              <AlertTriangle size={18} />
              <h2>3. HESAP GÜVENLİĞİ VE KULLANIM KURALLARI</h2>
            </div>
            <p>
              Kullanıcılar hesap giriş bilgilerinin güvenliğinden bizzat sorumludur. Hesabın birden fazla kullanıcı tarafından ortak kullanımı, sistem açıklarını istismar eden yazılımlar veya bot hesapların tespiti halinde Teosfer Akademi hesabı uyarı yapmaksızın süresiz kapatma ve erişimi engelleme hakkını saklı tutar.
            </p>
          </section>

          <section className="space-y-2 border-t border-[var(--ts-border)] pt-6">
            <h2 className="text-base font-bold text-[var(--ts-brand)]">
              4. DEĞİŞİKLİK VE BİLDİRİMLER
            </h2>
            <p>
              Teosfer Akademi, platformda sunulan içeriklerin kapsamını, soru havuzunu ve kredi tarifelerini önceden bildirmeksizin güncelleme hakkına sahiptir. Tüm bildirimler kullanıcının kayıtlı e-posta adresi ve platform duyuruları üzerinden yapılır.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
