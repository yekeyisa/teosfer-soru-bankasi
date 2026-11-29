"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpenText,
  CalendarCheck2,
  ChartNoAxesCombined,
  ClipboardCheck,
  Coins,
  Crown,
  FileCheck2,
  Gift,
  Home,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  StickyNote,
  Swords,
  Trophy,
  UserRound,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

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
  icon: LucideIcon;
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
        icon: Home,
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
        id: "nav-branch-tests",
        title: "Branş Testleri",
        subtitle: `${selectedExam} ders ve ünite testleri`,
        group: "Ana Menü",
        href: "/panel/brans-testleri",
        keywords: "branş testleri ünite konu soru çöz",
        icon: FileCheck2,
      },
      {
        id: "nav-exams",
        title: "Denemeler",
        subtitle: "Genel ve branş deneme sınavları",
        group: "Ana Menü",
        href: "/panel/denemeler",
        keywords: "deneme genel deneme branş denemesi sınav",
        icon: ClipboardCheck,
      },
      {
        id: "nav-duel",
        title: "Canlı Düello",
        subtitle: "Gerçek zamanlı soru düellosu",
        group: "Ana Menü",
        href: "/duello",
        keywords: "canlı düello rekabet maç yarışma",
        icon: Swords,
      },
      {
        id: "nav-growth",
        title: "Gelişim",
        subtitle: "Performans analizi, hedef ve sonuçlar",
        group: "Ana Menü",
        href: "/panel/gelisim",
        keywords: "gelişim analiz istatistik net sonuç hedef",
        icon: ChartNoAxesCombined,
      },
      {
        id: "study-today",
        title: "Bugünkü Planım",
        subtitle: "Günlük kişisel soru çalışma oturumu",
        group: "Çalışma Kısayolları",
        href: "/panel/calisma/bugun",
        keywords: "bugünkü planım günlük çalışma",
        icon: CalendarCheck2,
      },
      {
        id: "study-daily10",
        title: "Günlük 10 Soru",
        subtitle: "Hızlı günlük pratik seti",
        group: "Çalışma Kısayolları",
        href: "/panel/gunluk-10",
        keywords: "günlük 10 soru pratik",
        icon: Zap,
      },
      {
        id: "study-errors",
        title: "Hata Defteri",
        subtitle: "Yanlış yapılan soruların aralıklı tekrarı",
        group: "Çalışma Kısayolları",
        href: "/panel/calisma/hata-defteri",
        keywords: "hata defteri yanlışlar tekrar leitner",
        icon: RotateCcw,
      },
      {
        id: "study-notes",
        title: "Notlarım",
        subtitle: "Hazır konu özetleri ve kişisel notlar",
        group: "Çalışma Kısayolları",
        href: "/panel/calisma/notlar",
        keywords: "notlarım konu özeti not ekle",
        icon: StickyNote,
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
        icon: UserRound,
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
        icon: Settings,
      },
    ];

    const branches = examBranches(selectedExam);
    for (const branch of branches) {
      base.push({
        id: `branch-${branch.slug}`,
        title: branch.name,
        subtitle: `${selectedExam} Branş Testleri`,
        group: `${selectedExam} Dersleri`,
        href: `/panel/brans-testleri/${branch.slug}`,
        keywords: `${branch.name} ${branch.slug} ders branş testi`,
        icon: FileCheck2,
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
          <Search
            size={18}
            strokeWidth={1.5}
            className="shrink-0 text-[var(--ts-muted)]"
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
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--ts-muted)] transition hover:bg-black/[0.04] hover:text-[var(--ts-text)] dark:hover:bg-white/[0.06]"
          >
            <X size={16} strokeWidth={1.5} />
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
                      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-black/[0.04] focus-visible:bg-black/[0.04] focus-visible:outline-none dark:hover:bg-white/[0.05] dark:focus-visible:bg-white/[0.05]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] text-[var(--ts-text-secondary)]"
                        >
                          <Icon size={17} strokeWidth={1.5} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--ts-text)]">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-[var(--ts-text-secondary)]">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>

                      <ArrowRight
                        size={15}
                        strokeWidth={1.5}
                        className="shrink-0 text-[var(--ts-muted)]"
                        aria-hidden="true"
                      />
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
