"use client";
import React from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, ShieldAlert, CheckCircle2, HelpCircle } from "lucide-react";

export default function IadeKosullariPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0a0d14] text-slate-800 dark:text-slate-300 py-16 px-4 sm:px-8 transition-colors duration-300">
      <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm">
        
        {/* Üst Başlık & Geri Dön Butonu */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-6 mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#C1A15D]/10 border border-[#C1A15D]/20 text-[#C1A15D]">
              <RefreshCw size={26} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white">
                İPTAL VE İADE KOŞULLARI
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

        {/* İçerik Maddeleri */}
        <div className="space-y-8 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          
          {/* 1. Cayma Hakkı İstisnası */}
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[#C1A15D] dark:text-[#C1A15D] font-bold text-base">
              <ShieldAlert size={18} />
              <h2>1. DİJİTAL İÇERİK VE CAYMA HAKKI İSTİSNASI</h2>
            </div>
            <p>
              Teosfer platformunda sunulan online karma denemeler, branş testleri, 1v1 düellolar ve kredi paketleri <strong>6502 sayılı Tüketicinin Korunması Hakkında Kanun</strong> ve <strong>Mesafeli Sözleşmeler Yönetmeliği&apos;nin 15. maddesinin 1. fıkrasının (ğ) bendi</strong> uyarınca:
            </p>
            <blockquote className="border-l-2 border-[#C1A15D]/40 pl-4 py-2 text-xs italic text-slate-700 dark:text-slate-300 bg-[#C1A15D]/5 rounded-r-lg">
              &quot;Elektronik ortamda anında ifa edilen hizmetler veya tüketiciye anında teslim edilen gayrimaddi mallara ilişkin sözleşmelerde cayma hakkı kullanılamaz.&quot;
            </blockquote>
            <p>
              Bu yasal hüküm gereği, satın alınan kredi ve deneme paketleri kullanıcının hesabına tanımlandığı andan itibaren iade ve iptal işlemi gerçekleştirilemez.
            </p>
          </section>

          {/* 2. Teknik Hata ve Bakiye Telafisi */}
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[#C1A15D] dark:text-[#C1A15D] font-bold text-base">
              <CheckCircle2 size={18} />
              <h2>2. TEKNİK ARIZA, ERİŞİM SORUNU VE TELAFİ</h2>
            </div>
            <p>
              Platform sunucularından veya yazılımsal altyapıdan kaynaklanan kesintiler nedeniyle başlatılamayan, donan veya eksik yüklenen deneme sınavlarında harcanan krediler zayi sayılmaz.
            </p>
            <ul className="list-disc list-inside space-y-1 text-xs pl-2">
              <li>Teknik inceleme neticesinde kullanıcı haklı bulunduğu takdirde düşen kredi miktarı 24 saat içerisinde hesaba iade edilir.</li>
              <li>Kullanıcının kendi internet bağlantısı, cihaz donanımı veya tarayıcı eklentilerinden kaynaklanan kesintiler telafi kapsamı dışındadır.</li>
            </ul>
          </section>

          {/* 3. Abonelik ve Otomatik Çekim Olmaması */}
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[#C1A15D] dark:text-[#C1A15D] font-bold text-base">
              <HelpCircle size={18} />
              <h2>3. ABONELİK VE OTOMATİK ÇEKİM POLİTİKASI</h2>
            </div>
            <p>
              Teosfer üzerinde yapılan tüm kredi ve paket alımları <strong>tek seferliktir</strong>. Platformumuzda kullanıcının izni olmadan periyodik olarak kartından para çeken yinelenen abonelik (recurring payment) sistemi uygulanmaz. Kullanıcı yalnızca onayladığı bakiye kadar ödeme yapar.
            </p>
          </section>

          {/* 4. İletişim ve Talep Bildirimi */}
          <section className="space-y-2 border-t border-slate-100 dark:border-slate-800/80 pt-6">
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D]">
              4. İLETİŞİM VE İADE/HATA TALEPLERİ
            </h2>
            <p>
              Ödeme ve bakiye tanımlamalarıyla ilgili her türlü hata bildiriminiz için hesap e-posta adresiniz ve ödeme dekontunuzla birlikte{" "}
              <span className="font-semibold text-slate-900 dark:text-white">7teosfer@gmail.com</span> adresine e-posta gönderebilir veya WhatsApp destek hattımız üzerinden doğrudan destek alabilirsiniz.
            </p>
          </section>

        </div>
      </div>
    </div>
  );
}