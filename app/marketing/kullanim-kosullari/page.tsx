"use client";
import React from "react";
import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck, Scale, AlertTriangle } from "lucide-react";

export default function KullanimKosullariPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0a0d14] text-slate-800 dark:text-slate-300 py-16 px-4 sm:px-8 transition-colors duration-300">
      <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm">
        
        {/* Üst Başlık & Geri Butonu */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-6 mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#C1A15D]/10 border border-[#C1A15D]/20 text-[#C1A15D]">
              <FileText size={26} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white">
                KULLANIM KOŞULLARI VE ÜYELİK SÖZLEŞMESİ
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
        <div className="space-y-8 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[#C1A15D] dark:text-[#C1A15D] font-bold text-base">
              <ShieldCheck size={18} />
              <h2>1. TARAFLAR VE HİZMETİN KAPSAMI</h2>
            </div>
            <p>
              Bu sözleşme, Teosfer platformuna kayıt olan kullanıcı ile Teosfer Akademi arasında düzenlenmiştir. Teosfer; adaylara online karma denemeler, branş testleri, 1v1 canlı düellolar ve konu notları sunan dijital bir sınav hazırlık platformudur. Siteye kayıt olan her kullanıcı bu şartları peşinen kabul etmiş sayılır.
            </p>
          </section>

          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[#C1A15D] dark:text-[#C1A15D] font-bold text-base">
              <Scale size={18} />
              <h2>2. FİKRİ VE SINAİ MÜLKİYET HAKLARI</h2>
            </div>
            <p>
              Platformda yer alan tüm özgün sorular, deneme sınavları, konu özetleri, arayüz tasarımları, yazılım kodları ve grafik materyallerinin fikri mülkiyet hakları 5846 sayılı Fikir ve Sanat Eserleri Kanunu kapsamında Teosfer Akademi&apos;ye aittir. İçeriklerin izinsiz kopyalanması, ekran görüntüsü alınarak çoğaltılması, dijital filigranların silinmeye çalışılması veya ticari platformlarda paylaşılması durumunda hukuki ve cezai yollara başvurulur.
            </p>
          </section>

          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[#C1A15D] dark:text-[#C1A15D] font-bold text-base">
              <AlertTriangle size={18} />
              <h2>3. HESAP GÜVENLİĞİ VE KULLANIM KURALLARI</h2>
            </div>
            <p>
              Kullanıcılar hesap giriş bilgilerinin güvenliğinden bizzat sorumludur. Hesabın birden fazla kullanıcı tarafından ortak kullanımı, sistem açıklarını istismar eden yazılımlar veya bot hesapların tespiti halinde Teosfer Akademi hesabı uyarı yapmaksızın süresiz kapatma ve erişimi engelleme hakkını saklı tutar.
            </p>
          </section>

          <section className="space-y-2 border-t border-slate-100 dark:border-slate-800/80 pt-6">
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D]">
              4. DEĞİŞİKLİK VE BİLDİRİMLER
            </h2>
            <p>
              Teosfer Akademi, platformda sunulan içeriklerin kapsamını, soru havuzunu ve kredi tarifelerini önceden bildirmeksizin güncelleme hakkına sahiptir. Tüm bildirimler kullanıcının kayıtlı e-posta adresi ve platform duyuruları üzerinden yapılır.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}