"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Crown,
  ExternalLink,
  FileText,
  PlayCircle,
  ShoppingBag,
  UserCheck,
} from "lucide-react";

import {
  classifyEntitledStudyMedia,
  formatTlPrice,
  type StudyInstructorContent,
} from "@/lib/guided-study";

interface GuidedInstructorMediaCardProps {
  content: StudyInstructorContent;
  subjectTitle: string;
  onMarkWatched?: () => void;
  onProceedToPractice?: () => void;
  standaloneWatchHref?: string | null;
}

export default function GuidedInstructorMediaCard({
  content,
  subjectTitle,
  onMarkWatched,
  onProceedToPractice,
  standaloneWatchHref,
}: GuidedInstructorMediaCardProps) {
  const [failedMediaKey, setFailedMediaKey] = useState<string | null>(null);

  const mediaFailed =
    failedMediaKey !== null &&
    failedMediaKey === `${content.id}:${content.media_url ?? ""}`;

  const mediaState = useMemo(() => {
    if (!content.has_full_access) {
      return { kind: "locked_paywall" } as const;
    }
    if (mediaFailed) {
      return { kind: "unavailable_entitled" } as const;
    }
    return classifyEntitledStudyMedia(content);
  }, [content, mediaFailed]);

  const priceDisplay = useMemo(() => {
    if (content.price > 0) return formatTlPrice(content.price);
    if (content.is_premium) return "Premium Üyelik";
    return "Ücretsiz";
  }, [content.is_premium, content.price]);

  const purchaseHref =
    content.is_premium && content.price <= 0
      ? "/panel/premium"
      : "/panel/market";

  const outcomes = useMemo(() => {
    const topicScope = content.topic_title
      ? `${subjectTitle} — ${content.topic_title}`
      : subjectTitle;

    return [
      `${topicScope} kapsamındaki temel kavramlar, tanımlar ve kritik sınav ayrımları`,
      "ÖSYM ve Diyanet sınav formatına uygun örnek soru çözüm yaklaşımları",
      "Satın alım sonrası sınırsız tekrar izleme ve 3. Çöz adımındaki testlerle ustalık takibi",
    ];
  }, [content.topic_title, subjectTitle]);

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Üst Başlık: Ana Eğitmen & Durum Bilgisi */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
              <UserCheck size={14} strokeWidth={1.75} aria-hidden="true" />
              {content.instructor_name}
            </span>

            {content.topic_title ? (
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {content.topic_title}
              </span>
            ) : null}

            <span
              className={[
                "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold",
                content.has_full_access
                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300",
              ].join(" ")}
            >
              {content.has_full_access
                ? content.price <= 0 && !content.is_premium
                  ? "Ücretsiz İçerik"
                  : "Erişime Açık"
                : priceDisplay}
            </span>
          </div>

          <h3 className="mt-2.5 text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-50 sm:text-xl">
            {content.title}
          </h3>
        </div>

        {standaloneWatchHref ? (
          <Link
            href={standaloneWatchHref}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-700"
          >
            <span>İçerik Sayfası</span>
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {/* İçerik Gövdesi */}
      <div className="p-4 sm:p-6">
        {mediaState.kind === "locked_paywall" ? (
          /* GÜVENLİ SOFT PAYWALL:
             Tam URL/embed kesinlikle istemciye gelmez.
             Arka plan görsel katmanına hafif bulanıklık (backdrop-blur-sm) uygulanır;
             üzerinde kristal netliğinde "İçerik Özeti ve Kazanımlar" kartı yer alır. */
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-800 dark:bg-slate-950 sm:p-8">
            {/* Dekoratif Ders Sahnesi Arka Plan Görseli */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 select-none overflow-hidden"
            >
              <div className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-sky-500/15 dark:bg-sky-500/10" />
              <div className="absolute -bottom-20 -right-12 h-64 w-64 rounded-full bg-teal-500/15 dark:bg-teal-400/10" />
              <div className="flex h-full flex-col justify-between p-6 opacity-45 dark:opacity-35">
                <div className="flex items-center justify-between">
                  <div className="h-3 w-36 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <div className="h-6 w-16 rounded-md bg-slate-300 dark:bg-slate-800" />
                </div>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-slate-300 bg-white/60 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
                  <PlayCircle size={30} strokeWidth={1.75} />
                </div>
                <div className="space-y-2">
                  <div className="h-2 w-full rounded-full bg-slate-300 dark:bg-slate-800" />
                  <div className="flex justify-between">
                    <div className="h-2.5 w-20 rounded-full bg-slate-300 dark:bg-slate-800" />
                    <div className="h-2.5 w-24 rounded-full bg-slate-300 dark:bg-slate-800" />
                  </div>
                </div>
              </div>
            </div>

            {/* Bulanıklık Katmanı (backdrop-blur-sm) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-slate-50/55 backdrop-blur-sm dark:bg-slate-950/60"
            />

            {/* Net, Okunaklı Ön Plan Kartı: İçerik Özeti ve Kazanımlar */}
            <div className="relative z-10 mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                  <BookOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                  İçerik Özeti ve Kazanımlar
                </span>

                <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-sm font-extrabold text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white">
                  {priceDisplay}
                </span>
              </div>

              <h4 className="mt-3.5 text-base font-extrabold text-slate-900 dark:text-white sm:text-lg">
                {content.title}
              </h4>

              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                {content.description ||
                  `${content.instructor_name} tarafından hazırlanan bu ders içeriği, ${subjectTitle} müfredatındaki temel konuları ve sınav odaklı soru çözüm stratejilerini adım adım ele alır.`}
              </p>

              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Bu İçerikle Elde Edeceğiniz Kazanımlar
                </p>
                <ul className="mt-2.5 space-y-2">
                  {outcomes.map((outcome) => (
                    <li
                      key={outcome}
                      className="flex items-start gap-2.5 text-xs leading-5 text-slate-700 dark:text-slate-300 sm:text-sm"
                    >
                      <CheckCircle2
                        size={16}
                        strokeWidth={1.75}
                        className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span>{outcome}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 flex flex-col justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Erişim Bedeli
                  </p>
                  <p className="text-base font-extrabold text-slate-900 dark:text-white">
                    {priceDisplay}
                  </p>
                </div>

                <Link
                  href={purchaseHref}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
                >
                  {content.is_premium && content.price <= 0 ? (
                    <Crown size={16} strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <ShoppingBag
                      size={16}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                  <span>İçeriğin Tamamını Aç / Satın Al</span>
                </Link>
              </div>
            </div>
          </div>
        ) : mediaState.kind === "direct_video" ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-slate-800">
            <video
              key={`${content.id}:${mediaState.src}`}
              src={mediaState.src}
              controls
              controlsList="nodownload"
              playsInline
              preload="metadata"
              className="aspect-video w-full bg-slate-950 object-contain"
              onEnded={() => onMarkWatched?.()}
              onError={() =>
                setFailedMediaKey(`${content.id}:${content.media_url ?? ""}`)
              }
            />
          </div>
        ) : mediaState.kind === "embed_video" ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-slate-800">
            <iframe
              src={mediaState.embedUrl}
              title={content.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="aspect-video w-full border-0"
            />
          </div>
        ) : mediaState.kind === "pdf_document" ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
                  <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white sm:text-base">
                    PDF Ders Dokümanı Erişime Açık
                  </h4>
                  <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400 sm:text-sm">
                    {content.description ||
                      `${subjectTitle} dersi için hazırlanan PDF kaynağını yeni sekmede açabilirsiniz.`}
                  </p>
                </div>
              </div>

              <a
                href={mediaState.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onMarkWatched?.()}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
              >
                <span>Dokümanı Aç</span>
                <ExternalLink size={15} strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {content.title}
            </p>
            <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">
              {content.description ||
                "Bu ders kaydının video bağlantısı şu anda güncelleniyor."}
            </p>
          </div>
        )}

        {/* Açık içerikte açıklama metni */}
        {mediaState.kind !== "locked_paywall" && content.description ? (
          <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {content.description}
          </p>
        ) : null}

        {onProceedToPractice ? (
          <div className="mt-5 flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                if (content.has_full_access) {
                  onMarkWatched?.();
                }
                onProceedToPractice();
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800 transition hover:border-slate-300 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-700 sm:text-sm"
            >
              <span>3. Adıma Geç: Konu Testlerini Çöz</span>
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
