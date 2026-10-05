"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, BookOpen, Boxes, CalendarRange, ClipboardList, Coins, Crown, FilePlus2, FolderTree, Loader2, RefreshCw, ShieldCheck, UploadCloud } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/app/context/AuthContext";

interface Stats {
  totalQuestions: number;
  activeQuestions: number;
  totalCategories: number;
  activeCategories: number;
  totalTests: number;
  activeTests: number;
  totalTemplates: number;
}

const EMPTY_STATS: Stats = {
  totalQuestions: 0,
  activeQuestions: 0,
  totalCategories: 0,
  activeCategories: 0,
  totalTests: 0,
  activeTests: 0,
  totalTemplates: 0,
};

export default function AdminContentHubPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuth();
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/");
      return;
    }
    if (!profile) return;
    if (profile.role !== "admin") router.replace("/");
  }, [authLoading, profile, router, user]);

  const loadStats = useCallback(async () => {
    const [questions, activeQuestions, categories, activeCategories, tests, activeTests, templates] = await Promise.all([
      supabase.from("questions").select("id", { count: "exact", head: true }),
      supabase.from("questions").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabase.from("test_categories").select("id", { count: "exact", head: true }),
      supabase.from("test_categories").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabase.from("exam_tests").select("id", { count: "exact", head: true }),
      supabase.from("exam_tests").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabase.from("exam_templates").select("id", { count: "exact", head: true }).eq("is_active", true),
    ]);

    const firstError = [questions, activeQuestions, categories, activeCategories, tests, activeTests, templates].find((result) => result.error)?.error;
    setError(firstError?.message ?? null);
    setStats({
      totalQuestions: questions.count || 0,
      activeQuestions: activeQuestions.count || 0,
      totalCategories: categories.count || 0,
      activeCategories: activeCategories.count || 0,
      totalTests: tests.count || 0,
      activeTests: activeTests.count || 0,
      totalTemplates: templates.count || 0,
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!authLoading && user && profile?.role === "admin") {
      async function load() { await loadStats(); }
      void load();
    }
  }, [authLoading, loadStats, profile?.role, user]);

  if (authLoading || !user || !profile || profile.role !== "admin") {
    return <div className="min-h-[60vh] flex items-center justify-center text-slate-400"><Loader2 className="animate-spin" /></div>;
  }

  const modules = [
    { href: "/admin/sorular", icon: BookOpen, title: "Soru Havuzu", text: "Tekil soruları, durumlarını ve sınav uygunluklarını yönetin.", accent: "cyan" },
    { href: "/admin/sorular/toplu", icon: UploadCloud, title: "Toplu Soru Aktarımı", text: "JSON ile merkezi havuza çok sayıda soru ekleyin.", accent: "violet" },
    { href: "/admin/kategoriler", icon: FolderTree, title: "Kategori Yönetimi", text: "Kolay, Orta, Zor, ÖSYM Tarzı ve özel kategorileri yönetin.", accent: "amber" },
    { href: "/admin/denemeler", icon: ClipboardList, title: "Deneme ve Testler", text: "Blueprint, branş ve yayınlanmış içerikleri oluşturun.", accent: "emerald" },
    { href: "/admin/raporlar", icon: ShieldCheck, title: "Soru Raporları", text: "Öğrenci bildirimlerini inceleyip soru kalitesini koruyun.", accent: "rose" },
    { href: "/admin/yillar", icon: CalendarRange, title: "Test Erişim Yönetimi", text: "İçerikleri koruyarak yıllık krediyle erişim düzenini kontrol edin.", accent: "violet" },
    { href: "/admin/kredi", icon: Coins, title: "Kredi Yönetimi", text: "Kullanıcı kredilerini güvenli yönetim akışı üzerinden artırın veya azaltın.", accent: "amber" },
    { href: "/admin/premium", icon: Crown, title: "Premium Yönetimi", text: "Kullanıcılara Premium üyelik tanımlayın ve mevcut durumlarını yönetin.", accent: "cyan" },
  ];

  return (
    <div className="min-h-screen bg-[#070a0f] text-white p-4 sm:p-8">
      <main className="max-w-7xl mx-auto space-y-8">
        <div className="flex justify-end">
          <button type="button" onClick={() => { setLoading(true); setError(null); void loadStats(); }} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white"><RefreshCw size={14} /> Verileri Yenile</button>
        </div>

        <section className="relative overflow-hidden rounded-3xl border border-[#C1A15D]/20 bg-gradient-to-br from-[#0f2231] via-[#0d1623] to-[#0d111b] p-6 sm:p-9">
          <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-[#C1A15D]/10 blur-3xl" />
          <div className="relative max-w-3xl"><div className="inline-flex items-center gap-2 rounded-full border border-[#C1A15D]/20 bg-[#C1A15D]/10 px-3 py-1 text-xs font-bold text-[#C1A15D]"><Boxes size={14} /> TEOSFER ADMIN</div><h1 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">İçerik Yönetim Merkezi</h1><p className="mt-3 text-sm leading-6 text-slate-300 sm:text-base">Merkezi soru havuzunu, kategorileri, denemeleri ve öğrenciye yayınlanan içerikleri tek bir yönetim akışıyla kontrol edin.</p></div>
        </section>

        {error && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">İstatistikler yüklenirken hata oluştu: {error}</div>}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[{ label: "Toplam soru", value: stats.totalQuestions, detail: `${stats.activeQuestions} aktif`, icon: BookOpen }, { label: "Aktif kategori", value: stats.activeCategories, detail: `${stats.totalCategories} toplam kategori`, icon: FolderTree }, { label: "Aktif deneme/test", value: stats.activeTests, detail: `${stats.totalTests} toplam kayıt`, icon: ClipboardList }, { label: "Manuel içerik", value: stats.totalTemplates, detail: "aktif şablon", icon: FilePlus2 }].map((item) => <div key={item.label} className="rounded-2xl border border-slate-800 bg-[#0d1623] p-5"><div className="flex items-center justify-between text-slate-400"><span className="text-xs font-bold uppercase tracking-wide">{item.label}</span><item.icon size={18} className="text-[#C1A15D]" /></div><div className="mt-3 text-3xl font-black">{loading ? <Loader2 className="animate-spin text-slate-500" size={27} /> : item.value}</div><div className="mt-1 text-xs text-slate-500">{item.detail}</div></div>)}
        </section>

        <section><div className="mb-4 flex items-end justify-between gap-3"><div><h2 className="text-xl font-black">Yönetim alanları</h2><p className="mt-1 text-sm text-slate-500">Her alan aynı merkezi soru havuzuyla çalışır.</p></div><BarChart3 className="text-slate-600" /></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{modules.map((module) => <Link key={module.href} href={module.href} className="group rounded-2xl border border-slate-800 bg-[#0d1623] p-5 transition hover:-translate-y-0.5 hover:border-[#C1A15D]/40 hover:bg-[#101d2d]"><div className="flex items-start justify-between"><div className="rounded-xl bg-slate-900 p-3 text-[#C1A15D]"><module.icon size={21} /></div><span className="text-xs font-bold text-slate-600 transition group-hover:text-[#C1A15D]">Aç →</span></div><h3 className="mt-5 text-lg font-bold">{module.title}</h3><p className="mt-2 text-sm leading-6 text-slate-400">{module.text}</p></Link>)}</div></section>
      </main>
    </div>
  );
}
