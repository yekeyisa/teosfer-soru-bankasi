"use client";
import React from "react";
import Link from "next/link";
import { ArrowLeft, Mail, MessageCircle, Clock, MapPin, Sparkles } from "lucide-react";

export default function IletisimPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0a0d14] text-slate-800 dark:text-slate-300 py-16 px-4 sm:px-8 transition-colors duration-300">
      <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm">
        
        {/* Üst Başlık & Geri Butonu */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-6 mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#C1A15D]/10 border border-[#C1A15D]/20 text-[#C1A15D]">
              <Mail size={26} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white">
                İLETİŞİM VE DESTEK
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Sorularınız, iş birliği ve teknik destek talepleriniz için bize ulaşın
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

        {/* İletişim Kartları */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-3 text-[#C1A15D] dark:text-[#C1A15D]">
              <Mail size={20} />
              <h3 className="font-bold text-sm text-slate-950 dark:text-white">E-Posta Destek</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Resmi talepler, telafi ve kurumsal yazışmalar:
            </p>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-200">
              7teosfer@gmail.com
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400">
              <MessageCircle size={20} />
              <h3 className="font-bold text-sm text-slate-950 dark:text-white">WhatsApp Hattı</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Anlık bakiye yükleme ve canlı teknik destek:
            </p>
            <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              WhatsApp Destek Ekibi
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-3 text-[#C1A15D] dark:text-[#C1A15D]">
              <Clock size={20} />
              <h3 className="font-bold text-sm text-slate-950 dark:text-white">Çalışma Saatleri</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Haftanın 7 Günü: 09:00 - 23:00
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-3 text-[#C1A15D] dark:text-[#C1A15D]">
              <MapPin size={20} />
              <h3 className="font-bold text-sm text-slate-950 dark:text-white">Hizmet Kapsamı</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tüm Türkiye geneli kesintisiz online erişim
            </p>
          </div>
        </div>

        {/* Bilgilendirme Notu */}
        <div className="p-4 rounded-2xl bg-[#C1A15D]/10 border border-[#C1A15D]/20 flex items-center gap-3 text-xs text-[#C1A15D] dark:text-[#C1A15D]">
          <Sparkles size={18} className="shrink-0 text-[#C1A15D]" />
          <span>
            Gönderdiğiniz tüm destek talepleri en geç 24 saat içerisinde teknik ekibimiz tarafından yanıtlanmaktadır.
          </span>
        </div>

      </div>
    </div>
  );
}