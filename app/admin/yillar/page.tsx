"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldCheck, LockKeyhole, BookOpen, Loader2 } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

export default function AccessManagementPage() {
  const router = useRouter();
  const { user, profile, loading } = useAuth();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (loading) return;
    if (!user || (profile && profile.role !== "admin")) router.replace("/");
  }, [loading, user, profile, router]);

  useEffect(() => {
    if (loading || !user || profile?.role !== "admin") return;
    let cancelled = false;
    const check = async () => {
      try {
        const { data, error } = await supabase.rpc("current_catalog_access_cycle");
        if (!cancelled) setStatus(!error && Number.isInteger(data) ? "ready" : "error");
      } catch {
        if (!cancelled) setStatus("error");
      }
    };
    void check();
    return () => { cancelled = true; };
  }, [loading, user, profile?.role]);

  if (loading || !user || !profile || profile.role !== "admin") {
    return <div className="flex min-h-[60vh] items-center justify-center text-slate-400"><Loader2 className="animate-spin" aria-label="Yükleniyor" /></div>;
  }

  return (
    <div className="min-h-screen bg-[#070a0f] p-4 text-white sm:p-8">
      <main className="mx-auto max-w-5xl space-y-6">
        <Link href="/admin/icerik" className="inline-flex items-center gap-2 rounded-xl border border-slate-800 px-4 py-2 text-sm text-slate-300"><ArrowLeft size={16} /> İçerik Merkezine Dön</Link>
        <section className="rounded-3xl border border-[#C1A15D]/20 bg-gradient-to-br from-[#0f2231] to-[#0d111b] p-6 sm:p-9">
          <span className="inline-flex items-center gap-2 text-xs font-bold text-[#C1A15D]"><ShieldCheck size={16} /> TEOSFER ADMIN</span>
          <h1 className="mt-4 text-3xl font-black sm:text-4xl">Test Erişim Yönetimi</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">İçerikleriniz yerinde kalır. Ücretli testlerin çözüm hakkı yıl içinde korunur; yeni yılda tekrar krediyle açılır. Yıllık test veya blueprint oluşturmanız gerekmez.</p>
        </section>
        <div role="status" className="rounded-2xl border border-slate-800 bg-[#0d1623] p-4 text-sm text-slate-300">
          {status === "loading" ? "Erişim servisi kontrol ediliyor…" : status === "ready" ? "Erişim dönemi servisine bağlantı başarılı. Saat dilimi: Türkiye." : "Erişim servisi doğrulanamadı. SQL kurulumu, oturum veya bağlantı kontrol edilmeli."}
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-slate-800 bg-[#0d1623] p-6">
            <LockKeyhole className="text-[#C1A15D]" size={24} />
            <h2 className="mt-4 text-lg font-bold">Krediyle aç, tekrar çöz</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">İlk açılışta kredi alınır. Aynı yıl tekrar çözümde alınmaz. Yıl değişiminde bakiye kendiliğinden azalmaz; öğrenci ücretli testi yeniden açarsa kredi kullanılır.</p>
          </section>
          <section className="rounded-2xl border border-slate-800 bg-[#0d1623] p-6">
            <BookOpen className="text-emerald-300" size={24} />
            <h2 className="mt-4 text-lg font-bold">İçerik ve geçmiş korunur</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">Testler arşivlenmez, başlıklarına yıl eklenmez. Ücretsiz içerik ücretsiz kalır. Sorular bu işlemle değiştirilmez; önceki sonuçlar ve ödeme kayıtları korunur.</p>
          </section>
        </div>
        <p className="text-sm leading-6 text-slate-400">Bu düzenleme otomatik katalog denemeleri ve branş testleri içindir. Manuel şablonların ayrı başlatma ve ödeme akışı ayrıca kontrol edilmelidir.</p>
        <Link href="/admin/denemeler" className="inline-flex rounded-xl bg-[#C1A15D] px-5 py-3 text-sm font-bold text-slate-950 hover:bg-[#b0914d]/20">Deneme ve Testleri Yönet</Link>
      </main>
    </div>
  );
}
