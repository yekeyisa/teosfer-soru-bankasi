"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  FileText,
  PlayCircle,
  RotateCcw,
  ShoppingBag,
  UserCheck,
} from "lucide-react";

import {
  classifyStudyMedia,
  formatSecondsMmSs,
  formatTlPrice,
  type StudyInstructorContent,
} from "@/lib/guided-study";

const FREE_PREVIEW_LIMIT_SECONDS = 120;

interface GuidedInstructorMediaCardProps {
  content: StudyInstructorContent;
  subjectTitle: string;
  onProceedToPractice?: () => void;
  standaloneWatchHref?: string | null;
}

export default function GuidedInstructorMediaCard({
  content,
  subjectTitle,
  onProceedToPractice,
  standaloneWatchHref,
}: GuidedInstructorMediaCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  const [failedMediaKey, setFailedMediaKey] = useState<string | null>(null);
  const [previewProgress, setPreviewProgress] = useState<{
    contentId: string;
    seconds: number;
    limitReached: boolean;
  }>({
    contentId: content.id,
    seconds: 0,
    limitReached: false,
  });

  const currentSeconds =
    previewProgress.contentId === content.id ? previewProgress.seconds : 0;
  const previewLimitReached =
    previewProgress.contentId === content.id
      ? previewProgress.limitReached
      : false;

  const mediaFailed =
    failedMediaKey !== null &&
    failedMediaKey === `${content.id}:${content.media_url ?? ""}`;

  const classification = useMemo(
    () =>
      mediaFailed
        ? ({ kind: "summary_only" } as const)
        : classifyStudyMedia(content),
    [content, mediaFailed]
  );

  const isPaidOrPremiumLocked = !content.has_full_access;
  const isControllablePreview =
    isPaidOrPremiumLocked && classification.kind === "direct_video";

  const priceLabel = useMemo(() => {
    if (content.price > 0) return formatTlPrice(content.price);
    if (content.is_premium) return "Premium Üyelik";
    return "Ücretsiz";
  }, [content.is_premium, content.price]);

  const purchaseHref =
    content.is_premium && content.price <= 0
      ? "/panel/premium"
      : "/panel/market";

  const purchaseLabel =
    content.is_premium && content.price <= 0
      ? "Premium ile Erişimi Aç"
      : `${priceLabel} · İçeriği Satın Al`;

  const enforcePreviewGate = useCallback(
    (video: HTMLVideoElement) => {
      if (!isControllablePreview) return;

      if (video.currentTime >= FREE_PREVIEW_LIMIT_SECONDS) {
        video.pause();
        video.currentTime = FREE_PREVIEW_LIMIT_SECONDS;
        setPreviewProgress({
          contentId: content.id,
          seconds: FREE_PREVIEW_LIMIT_SECONDS,
          limitReached: true,
        });
      } else {
        setPreviewProgress((prev) => ({
          contentId: content.id,
          seconds: video.currentTime,
          limitReached:
            prev.contentId === content.id &&
            prev.limitReached &&
            video.currentTime >= FREE_PREVIEW_LIMIT_SECONDS - 0.5,
        }));
      }
    },
    [content.id, isControllablePreview]
  );

  const handleRestartPreview = useCallback(() => {
    const video = videoRef.current;
    setPreviewProgress({
      contentId: content.id,
      seconds: 0,
      limitReached: false,
    });
    if (video) {
      video.currentTime = 0;
      void video.play().catch(() => {});
    }
  }, [content.id]);

  return (
    <article className="overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-sm">
      {/* Üst Başlık: Ana Eğitmen & İçerik Bilgisi */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--ts-border)] px-4 py-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--ts-text)]">
              <UserCheck size={14} strokeWidth={1.75} aria-hidden="true" />
              {content.instructor_name}
            </span>

            {content.topic_title ? (
              <span className="rounded-lg bg-black/[0.05] px-2.5 py-1 text-xs font-medium text-[var(--ts-text-secondary)] dark:bg-white/[0.08]">
                {content.topic_title}
              </span>
            ) : null}

            <span
              className={[
                "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold",
                content.has_full_access
                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300"
                  : "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
              ].join(" ")}
            >
              {content.has_full_access
                ? content.price <= 0 && !content.is_premium
                  ? "Ücretsiz İçerik"
                  : "Erişime Açık"
                : priceLabel}
            </span>
          </div>

          <h3 className="mt-2.5 text-lg font-extrabold tracking-tight text-[var(--ts-text)] sm:text-xl">
            {content.title}
          </h3>
        </div>

        {standaloneWatchHref ? (
          <Link
            href={standaloneWatchHref}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ts-text)] transition hover:border-[var(--ts-border-strong)]"
          >
            <span>İzleme Sayfası</span>
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {/* Gövde: Oynatıcı veya Şık Önizleme / İçerik Özeti Kartı */}
      <div className="p-4 sm:p-6">
        {classification.kind === "direct_video" ? (
          <div>
            {isControllablePreview ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3.5 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ts-text)]">
                  <Clock size={15} strokeWidth={1.75} aria-hidden="true" />
                  Ücretsiz Önizleme: İlk 2:00 dakika açık
                </span>
                <span className="tabular-nums font-semibold text-[var(--ts-text-secondary)]">
                  {formatSecondsMmSs(currentSeconds)} / 2:00
                </span>
              </div>
            ) : null}

            <div className="relative overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-slate-950">
              <video
                key={`${content.id}:${classification.src}`}
                ref={videoRef}
                src={classification.src}
                controls={!previewLimitReached}
                controlsList="nodownload"
                playsInline
                preload="metadata"
                className="aspect-video w-full bg-slate-950 object-contain"
                onTimeUpdate={(event) =>
                  enforcePreviewGate(event.currentTarget)
                }
                onSeeking={(event) => enforcePreviewGate(event.currentTarget)}
                onPlay={(event) => {
                  if (
                    isControllablePreview &&
                    event.currentTarget.currentTime >=
                      FREE_PREVIEW_LIMIT_SECONDS - 0.25
                  ) {
                    event.currentTarget.pause();
                    event.currentTarget.currentTime = FREE_PREVIEW_LIMIT_SECONDS;
                    setPreviewProgress({
                      contentId: content.id,
                      seconds: FREE_PREVIEW_LIMIT_SECONDS,
                      limitReached: true,
                    });
                  }
                }}
                onError={() =>
                  setFailedMediaKey(`${content.id}:${content.media_url ?? ""}`)
                }
              />

              {/* 2. Dakika Önizleme Sonu Satın Alma Uyarısı */}
              {isControllablePreview && previewLimitReached ? (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm sm:p-6">
                  <div className="w-full max-w-md rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-5 text-[var(--ts-text)] shadow-2xl">
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300">
                      <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
                      2 Dakikalık Ücretsiz Önizleme Tamamlandı
                    </div>

                    <h4 className="mt-3 text-base font-extrabold text-[var(--ts-text)] sm:text-lg">
                      Dersin tamamına kesintisiz devam edin
                    </h4>
                    <p className="mt-1.5 text-xs leading-5 text-[var(--ts-text-secondary)] sm:text-sm">
                      {content.instructor_name} tarafından hazırlanan “
                      {content.title}” dersinin kalan bölümünü açarak konuyu
                      eksiksiz tamamlayabilirsiniz.
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                      <Link
                        href={purchaseHref}
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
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
                        <span>{purchaseLabel}</span>
                      </Link>

                      <button
                        type="button"
                        onClick={handleRestartPreview}
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--ts-text)] transition hover:border-[var(--ts-border-strong)]"
                      >
                        <RotateCcw
                          size={15}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>Baştan Önizle</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : classification.kind === "embed_video" ? (
          <div className="overflow-hidden rounded-2xl border border-[var(--ts-border)] bg-slate-950">
            <iframe
              src={classification.embedUrl}
              title={content.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="aspect-video w-full border-0"
            />
          </div>
        ) : classification.kind === "pdf_document" ? (
          <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text)]">
                  <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div>
                  <h4 className="text-sm font-bold text-[var(--ts-text)] sm:text-base">
                    PDF Ders Kaynağı Erişime Açık
                  </h4>
                  <p className="mt-1 text-xs leading-5 text-[var(--ts-text-secondary)] sm:text-sm">
                    {content.description ||
                      `${subjectTitle} dersi için eğitmen PDF ders dokümanını yeni sekmede inceleyebilirsiniz.`}
                  </p>
                </div>
              </div>

              <a
                href={classification.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
              >
                <span>Dokümanı Aç</span>
                <ExternalLink size={15} strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>
          </div>
        ) : (
          /* Embed kısıtlı veya doğrudan oynatılamayan ücretli içerik:
             Dev kilit ikonu yerine şık "Önizleme / İçerik Özeti" kartı */
          <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ts-text)]">
                <PlayCircle size={15} strokeWidth={1.75} aria-hidden="true" />
                Önizleme · İçerik Özeti
              </span>

              {isPaidOrPremiumLocked ? (
                <span className="text-xs font-bold text-[var(--ts-text)]">
                  {priceLabel}
                </span>
              ) : null}
            </div>

            <p className="mt-3.5 text-sm leading-6 text-[var(--ts-text-secondary)]">
              {content.description ||
                `${subjectTitle}${
                  content.topic_title ? ` — ${content.topic_title}` : ""
                } kapsamında temel kavramları, sınavda sık sorulan noktaları ve örnek soru yaklaşımlarını ele alan eğitmen anlatımı.`}
            </p>

            <ul className="mt-4 grid gap-2.5 sm:grid-cols-3">
              <li className="flex items-start gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-3 text-xs text-[var(--ts-text-secondary)]">
                <BookOpen
                  size={16}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-[var(--ts-text)]"
                  aria-hidden="true"
                />
                <span>1. Oku adımındaki ders özetleriyle uyumlu konu akışı</span>
              </li>
              <li className="flex items-start gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-3 text-xs text-[var(--ts-text-secondary)]">
                <CheckCircle2
                  size={16}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-[var(--ts-text)]"
                  aria-hidden="true"
                />
                <span>Sınav müfredatındaki kritik kavram ve ayrımlar</span>
              </li>
              <li className="flex items-start gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-3 text-xs text-[var(--ts-text-secondary)]">
                <PlayCircle
                  size={16}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-[var(--ts-text)]"
                  aria-hidden="true"
                />
                <span>Satın alım sonrası tam süre kesintisiz ders erişimi</span>
              </li>
            </ul>

            {isPaidOrPremiumLocked ? (
              <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-bold text-[var(--ts-text)]">
                    Tam ders anlatımını açın
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--ts-text-secondary)]">
                    Harici oynatıcı kısıtı nedeniyle bu içerikte özeti inceleyip
                    tam erişimi anında başlatabilirsiniz.
                  </p>
                </div>

                <Link
                  href={purchaseHref}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] sm:text-sm"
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
                  <span>{purchaseLabel}</span>
                </Link>
              </div>
            ) : null}
          </div>
        )}

        {/* Açıklama metni (oynatıcı açıkken altında göster) */}
        {classification.kind !== "summary_only" && content.description ? (
          <p className="mt-4 text-sm leading-6 text-[var(--ts-text-secondary)]">
            {content.description}
          </p>
        ) : null}

        {onProceedToPractice ? (
          <div className="mt-5 flex justify-end border-t border-[var(--ts-border)] pt-4">
            <button
              type="button"
              onClick={onProceedToPractice}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 py-2 text-xs font-bold text-[var(--ts-text)] transition hover:border-[var(--ts-border-strong)] sm:text-sm"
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
