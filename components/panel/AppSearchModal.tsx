"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpenText,
  CalendarCheck,
  ChartLineUp,
  ClockCounterClockwise,
  Coins,
  Crown,
  Exam,
  Gift,
  GearSix,
  Lightning,
  MagnifyingGlass,
  NotePencil,
  ShieldCheck,
  SquaresFour,
  Target,
  Trophy,
  UserCircle,
  X,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";

import { useAuth } from "@/app/context/AuthContext";
import { useExam } from "@/app/context/ExamContext";
import { registerAndroidBackHandler } from "@/components/mobile/AndroidBackButtonController";
import { useDialogFocus } from "@/components/ui/useDialogFocus";
import { examBranches } from "@/lib/exams";

type SearchEntry = {
  id: string;
  title: string;
  subtitle: string;
  group: string;
  href: string;
  keywords: string;
  icon: PhosphorIcon;
};

interface AppSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export default function AppSearchModal({ open, onClose }: AppSearchModalProps) {
  const router = useRouter();
  const { profile } = useAuth();
  const { selectedExam } = useExam();
  const [query, setQuery] = useState("");
  const dialogRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useDialogFocus({
    open,
    onClose,
    containerRef: dialogRef,
  });

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);

    const unregister = registerAndroidBackHandler({
      priority: 240,
      handler: () => {
        onClose();
        return true;
      },
    });

    return () => {
      window.clearTimeout(focusTimer);
      unregister();
    };
  }, [open, onClose]);

  const entries = useMemo<SearchEntry[]>(() => {
    const base: SearchEntry[] = [
      {
        id: "nav-home",
        title: "Ana Sayfa",
        subtitle: "Günlük özet ve çalışma merkezi",
        group: "Ana Menü",
        href: "/panel",
        keywords: "bugün ana sayfa panel özet",
        icon: SquaresFour,
      },
      {
        id: "nav-learn",
        title: "Konu Öğren",
        subtitle: "Ders içerikleri ve konu özetleri",
        group: "Ana Menü",
        href: "/panel/konu-ogren",
        keywords: "konu öğren ders özet içerik",
        icon: BookOpenText,
      },
      {
        id: "nav-exams",
        title: "Denemeler",
        subtitle: "Genel ve branş deneme sınavları",
        group: "Ana Menü",
        href: "/panel/denemeler",
        keywords: "deneme genel deneme branş denemesi sınav",
        icon: Exam,
      },
      {
        id: "nav-duel",
        title: "Canlı Düello",
        subtitle: "Gerçek zamanlı soru düellosu",
        group: "Ana Menü",
        href: "/duello",
        keywords: "canlı düello rekabet maç yarışma",
        icon: Lightning,
      },
      {
        id: "nav-growth",
        title: "Gelişim",
        subtitle: "Performans analizi, hedef ve sonuçlar",
        group: "Ana Menü",
        href: "/panel/gelisim",
        keywords: "gelişim analiz istatistik net sonuç hedef",
        icon: ChartLineUp,
      },
      {
        id: "study-today",
        title: "Bugünkü Planım",
        subtitle: "Günlük kişisel soru çalışma oturumu",
        group: "Çalışma Araçları",
        href: "/panel/calisma/bugun",
        keywords: "bugünkü planım günlük çalışma",
        icon: CalendarCheck,
      },
      {
        id: "study-daily10",
        title: "Günlük 10 Soru",
        subtitle: "Hızlı günlük pratik seti",
        group: "Çalışma Araçları",
        href: "/panel/gunluk-10",
        keywords: "günlük 10 soru pratik",
        icon: Target,
      },
      {
        id: "study-errors",
        title: "Hata Defteri",
        subtitle: "Yanlış yapılan soruların aralıklı tekrarı",
        group: "Çalışma Araçları",
        href: "/panel/calisma/hata-defteri",
        keywords: "hata defteri yanlışlar tekrar leitner",
        icon: ClockCounterClockwise,
      },
      {
        id: "study-notes",
        title: "Notlarım",
        subtitle: "Hazır konu özetleri ve kişisel notlar",
        group: "Çalışma Araçları",
        href: "/panel/calisma/notlar",
        keywords: "notlarım konu özeti not ekle",
        icon: NotePencil,
      },
      {
        id: "duel-rank",
        title: "Düello Sıralaması",
        subtitle: "Lig ve puan tablosu",
        group: "Düello",
        href: "/duello/siralama",
        keywords: "düello sıralama lig liderlik",
        icon: Trophy,
      },
      {
        id: "duel-rewards",
        title: "Düello Ödülleri",
        subtitle: "Kazanılan düello kredi ödülleri",
        group: "Düello",
        href: "/duello/oduller",
        keywords: "düello ödüller kredi",
        icon: Gift,
      },
      {
        id: "acc-profile",
        title: "Profil",
        subtitle: "Hesap bilgileri ve çalışma hedefleri",
        group: "Hesap",
        href: "/panel/profil",
        keywords: "profil hesap hedef sınav",
        icon: UserCircle,
      },
      {
        id: "acc-market",
        title: "Kredi ve Market",
        subtitle: "Kredi paketleri ve bakiye yönetimi",
        group: "Hesap",
        href: "/panel/market",
        keywords: "kredi market bakiye satın al",
        icon: Coins,
      },
      {
        id: "acc-premium",
        title: "Premium Üyelik",
        subtitle: "Premium planlar ve üyelik avantajları",
        group: "Hesap",
        href: "/panel/premium",
        keywords: "premium üyelik abonelik",
        icon: Crown,
      },
      {
        id: "acc-settings",
        title: "Ayarlar",
        subtitle: "Tema, şifre ve hesap güvenliği",
        group: "Hesap",
        href: "/panel/ayarlar",
        keywords: "ayarlar tema karanlık mod şifre çıkış",
        icon: GearSix,
      },
    ];

    const branches = examBranches(selectedExam);
    for (const branch of branches) {
      base.push({
        id: `branch-${branch.slug}`,
        title: branch.name,
        subtitle: `${selectedExam} rehberli konu akışı`,
        group: `${selectedExam} Dersleri`,
        href: `/panel/konu-ogren/${branch.slug}`,
        keywords: `${branch.name} ${branch.slug} ders konu testi`,
        icon: BookOpenText,
      });
    }

    if (profile?.role === "admin") {
      base.push({
        id: "admin-root",
        title: "Yönetici Paneli",
        subtitle: "Soru, deneme ve kullanıcı yönetimi",
        group: "Yönetim",
        href: "/admin",
        keywords: "admin yönetici paneli",
        icon: ShieldCheck,
      });
    }

    return base;
  }, [profile?.role, selectedExam]);

  const filteredEntries = useMemo(() => {
    const clean = query.trim().toLocaleLowerCase("tr-TR");
    if (!clean) return entries.slice(0, 12);

    return entries.filter((entry) => {
      const haystack =
        `${entry.title} ${entry.subtitle} ${entry.group} ${entry.keywords}`.toLocaleLowerCase(
          "tr-TR"
        );
      return haystack.includes(clean);
    });
  }, [entries, query]);

  if (!open) return null;

  const handleSelect = (href: string) => {
    setQuery("");
    onClose();
    router.push(href);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-slate-950/50 px-4 pt-[max(3.5rem,env(safe-area-inset-top))] backdrop-blur-[2px] sm:pt-20"
      role="presentation"
    >
      <button
        type="button"
        aria-label="Arama penceresini kapat"
        onClick={onClose}
        className="absolute inset-0"
      />

      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative z-10 flex max-h-[75dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-2xl outline-none"
      >
        <h2 id={titleId} className="sr-only">
          Uygulama içi hızlı arama
        </h2>

        <div className="flex items-center gap-3 border-b border-[var(--ts-border)] px-4 py-3">
          <MagnifyingGlass
            size={20}
            weight="regular"
            className="shrink-0 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && filteredEntries.length > 0) {
                event.preventDefault();
                handleSelect(filteredEntries[0].href);
              }
            }}
            placeholder="Sayfa, ders veya çalışma aracı ara..."
            className="min-w-0 flex-1 bg-transparent text-sm font-medium text-[var(--ts-text)] outline-none placeholder:text-[var(--ts-muted)]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Aramayı kapat"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <X size={18} weight="regular" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {filteredEntries.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm font-medium text-[var(--ts-muted)]">
              Aramanızla eşleşen bir bölüm bulunamadı.
            </p>
          ) : (
            <ul className="space-y-1">
              {filteredEntries.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(item.href)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-slate-900/[0.04] focus-visible:bg-slate-900/[0.04] focus-visible:outline-none dark:hover:bg-white/[0.05] dark:focus-visible:bg-white/[0.05]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-slate-600 dark:text-slate-300"
                        >
                          <Icon size={20} weight="regular" />
                        </span>
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          {item.group}
                        </span>
                        <ArrowRight
                          size={16}
                          weight="regular"
                          className="shrink-0 text-slate-400 dark:text-slate-500"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
