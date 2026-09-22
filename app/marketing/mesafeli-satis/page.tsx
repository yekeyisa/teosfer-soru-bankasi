"use client";
import React from "react";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export default function MesafeliSatisPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0a0d14] text-slate-800 dark:text-slate-300 py-16 px-4 sm:px-8 transition-colors duration-300">
      <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm">
        
        {/* Başlık & Geri Butonu */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-6 mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#C1A15D]/10 border border-[#C1A15D]/20 text-[#C1A15D]">
              <FileText size={26} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white">
                MESAFELİ SATIŞ SÖZLEŞMESİ
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Elektronik Hizmet ve Dijital İçerik Teslim Sözleşmesi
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

        {/* Sözleşme İçeriği */}
        <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              1. TARAFLAR
            </h2>
            <div className="bg-slate-50 dark:bg-slate-950/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1">
              <p><strong className="text-slate-900 dark:text-white">SATICI:</strong></p>
              <p>Unvan / Hizmet Sağlayıcı: Teosfer Akademi</p>
              <p>E-posta: 7teosfer@gmail.com</p>
              <p className="pt-2"><strong className="text-slate-900 dark:text-white">ALICI:</strong></p>
              <p>Teosfer platformu üzerinden dijital ürün, kredi veya deneme paketi satın alan kayıtlı kullanıcı.</p>
            </div>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              2. SÖZLEŞMENİN KONUSU
            </h2>
            <p>
              İşbu Sözleşme, ALICI'nın SATICI'ya ait web sitesi üzerinden elektronik ortamda siparişini verdiği dijital eğitim içeriği, online deneme sınavları, soru bankası ve interaktif platform erişim haklarının satışı ve teslimi ile ilgili olarak 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği hükümleri gereğince tarafların hak ve yükümlülüklerini kapsar.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              3. HİZMETİN TESLİMİ VE İFASI
            </h2>
            <p>
              Satın alınan ürünler gayrimaddi dijital içerik niteliğindedir. Ödeme onaylandığı anda ilgili krediler veya deneme sınavı erişim hakları ALICI'nın platform hesabına anında tanımlanır. Fiziksel bir kargo gönderimi yapılmaz.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              4. CAYMA HAKKI İSTİSNASI
            </h2>
            <p>
              Mesafeli Sözleşmeler Yönetmeliği'nin 15. maddesinin (ğ) bendi uyarınca; <em>"Elektronik ortamda anında ifa edilen hizmetler veya tüketiciye anında teslim edilen gayrimaddi mallara ilişkin sözleşmeler"</em> kapsamında yasal cayma hakkı bulunmamaktadır. ALICI, dijital içerik erişimi sağlandığı veya krediler hesaba yüklendiği andan itibaren cayma hakkının sona ereceğini peşinen kabul ve taahhüt eder.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              5. FİKRİ MÜLKİYET VE GÜVENLİK
            </h2>
            <p>
              Platformda yer alan tüm soru havuzu, deneme simülasyonları, çözümler ve analiz yazılımları 5846 sayılı Fikir ve Sanat Eserleri Kanunu ile korunmaktadır. ALICI; edindiği dijital içerikleri üçüncü şahıslara satamaz, kopyalayamaz, ekran görüntüsü veya bot yazılımlar vasıtasıyla çoğaltamaz ve ticari olarak dağıtamaz. Tespit edilen ihlallerde SATICI'nın yasal yollara başvurma ve hesabı süresiz askıya alma hakkı saklıdır.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#C1A15D] dark:text-[#C1A15D] mb-2">
              6. YÜRÜRLÜK VE UYUŞMAZLIKLAR
            </h2>
            <p>
              ALICI, platform üzerinden sipariş ve ödeme adımını tamamladığında işbu sözleşmenin tüm koşullarını kabul etmiş sayılır. Uyuşmazlık halinde Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.
            </p>
          </section>
        </div>

      </div>
    </div>
  );
}