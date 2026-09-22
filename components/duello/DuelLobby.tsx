"use client";

import {
  useState,
} from "react";

import Link from "next/link";

import {
  ChevronRight,
  Gift,
  Heart,
  Loader2,
  Play,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";

import {
  TeosferDuelIcon,
  TeosferShieldIcon,
} from "@/components/icons/TeosferIcons";

import type {
  DuelLeague,
} from "@/lib/duelLeague";

import {
  DUEL_RULES,
} from "@/lib/exams";

interface DuelLobbyProps {
  duelLives: number;
  loadingLives: boolean;

  credits: number;

  currentRating: number;
  currentRank: number | null;
  currentLeague: DuelLeague;

  wins: number;
  draws: number;
  losses: number;

  creating: boolean;
  canStart: boolean;

  adAvailable: boolean;
  adLoading: boolean;

  onStartMatchmaking:
    () => void | Promise<void>;

  onWatchAd:
    () => void | Promise<void>;
}

function Metric({
  icon,
  label,
  value,
  valueClassName = "",
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="flex min-h-[68px] min-w-0 flex-col items-center justify-center px-2 py-2.5 text-center">
      <div className="flex items-center justify-center gap-1.5 text-[var(--ts-text-secondary)]">
        {icon}

        <span className="text-[10px] font-semibold">
          {label}
        </span>
      </div>

      <div
        className={[
          "mt-1.5 max-w-full truncate text-[15px] font-extrabold leading-none tracking-[-0.02em] text-[var(--ts-text)]",
          valueClassName,
        ].join(" ")}
      >
        {value}
      </div>
    </div>
  );
}

export default function DuelLobby({
  duelLives,
  loadingLives,
  credits,
  currentRating,
  currentRank,
  currentLeague,
  wins,
  draws,
  losses,
  creating,
  canStart,
  adAvailable,
  adLoading,
  onStartMatchmaking,
  onWatchAd,
}: DuelLobbyProps) {
  const [
    confirmCreditSpend,
    setConfirmCreditSpend,
  ] = useState(false);

  const totalGames =
    wins +
    draws +
    losses;

  const maxScore =
    DUEL_RULES.questionCount *
    DUEL_RULES.correctPoints;

  const usesCredits =
    duelLives <
    DUEL_RULES.entryLives;

  const lowLives =
    duelLives <
    DUEL_RULES.entryLives;

  const handlePrimaryAction =
    () => {
      if (
        creating ||
        loadingLives ||
        !canStart
      ) {
        return;
      }

      /*
       * Bu sadece UX onayıdır.
       * Asıl tüketim create_duel RPC
       * tarafından server-authoritative
       * olarak belirlenir.
       */
      if (usesCredits) {
        setConfirmCreditSpend(
          true
        );

        return;
      }

      void onStartMatchmaking();
    };

  const handleConfirmedCreditStart =
    () => {
      setConfirmCreditSpend(
        false
      );

      void onStartMatchmaking();
    };

  return (
    <>
      <div className="space-y-4 xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-5 xl:space-y-0">
        {/* =====================================================
            PAGE HEADER
            ===================================================== */}
        <header className="px-1 xl:col-span-2">
          <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)] xl:text-[24px]">
            Düello
          </h1>

          <p className="mt-1.5 text-[13px] leading-[1.5] text-[var(--ts-text-secondary)]">
            Kısa bir karşılaşmayla
            bilgini test et.
          </p>
        </header>

        {/* =====================================================
            PLAYER STATUS
            ===================================================== */}
        <section
          aria-label="Düello durumu"
          className="grid grid-cols-3 divide-x divide-slate-100 overflow-hidden rounded-[16px] border border-slate-100/90 bg-white shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] xl:col-start-2 xl:row-start-2 dark:divide-white/[0.06] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
        >
          <Metric
            label="Can"
            icon={
              <Heart
                size={14}
                strokeWidth={1.9}
                className={
                  lowLives
                    ? "text-[#F28A47]"
                    : "text-[#D75A68]"
                }
              />
            }
            value={
              loadingLives
                ? "…"
                : `${duelLives}/${DUEL_RULES.maxLives}`
            }
            valueClassName={
              lowLives
                ? "text-[#C96D32]"
                : ""
            }
          />

          <Metric
            label="Rating"
            icon={
              <TrendingUp
                size={14}
                strokeWidth={1.9}
                className="text-[#2464D8]"
              />
            }
            value={
              currentRating
            }
          />

          <Metric
            label="Lig"
            icon={
              <TeosferShieldIcon
                size={15}
                className="text-[#159A9C]"
              />
            }
            value={
              currentLeague.name
            }
          />
        </section>

        {/* =====================================================
            PRIMARY MATCH CARD
            ===================================================== */}
        <section className="relative overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] p-4 text-white shadow-[0_18px_40px_-32px_rgba(9,58,102,0.78)] xl:col-start-1 xl:row-start-2 xl:row-span-3 xl:flex xl:min-h-[360px] xl:items-center xl:p-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-white/[0.08] blur-2xl"
          />

          <div className="relative w-full">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.13] text-white ring-1 ring-inset ring-white/[0.13]">
                <TeosferDuelIcon
                  size={22}
                />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold leading-none text-[#C7E4EF]">
                  Hızlı eşleşme
                </p>

                <h2 className="mt-1.5 text-[18px] font-bold leading-tight tracking-[-0.025em] text-white">
                  Rakip Bul
                </h2>

                <p className="mt-1.5 text-[11px] font-medium leading-[1.4] text-white/[0.74]">
                  {DUEL_RULES.questionCount} soru
                  {" · "}
                  {DUEL_RULES.secondsPerQuestion} sn / soru
                  {" · "}
                  en fazla {maxScore} puan
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={
                handlePrimaryAction
              }
              disabled={
                creating ||
                loadingLives ||
                !canStart
              }
              className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(180deg,#2EA9E4,#168BC7)] px-4 text-[14px] font-bold text-white shadow-[0_9px_22px_-17px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-white/[0.12] transition-[filter,transform] hover:brightness-105 active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              {creating ? (
                <>
                  <Loader2
                    size={16}
                    className="animate-spin"
                  />

                  Düello hazırlanıyor…
                </>
              ) : (
                <>
                  Rakip Bul

                  <ChevronRight
                    size={17}
                    strokeWidth={2.1}
                  />
                </>
              )}
            </button>

            {/* Giriş maliyeti */}
            <div className="mt-3 rounded-xl bg-white/[0.08] px-3 py-2.5 text-center">
              {loadingLives ? (
                <p className="text-[11px] font-medium text-white/[0.72]">
                  Giriş koşulları
                  yükleniyor…
                </p>
              ) : usesCredits ? (
                <>
                  <p className="text-[11px] font-semibold text-white/[0.86]">
                    Girişte{" "}
                    {DUEL_RULES.entryCredits} kredi
                    kullanılır · mevcut{" "}
                    {duelLives} canın korunur.
                  </p>

                  <p className="mt-1 text-[10px] font-medium tabular-nums text-white/[0.58]">
                    Kredi bakiyen:{" "}
                    {credits}
                  </p>
                </>
              ) : (
                <p className="text-[11px] font-semibold text-white/[0.82]">
                  Girişte tam{" "}
                  {DUEL_RULES.entryLives} can
                  kullanılır.
                </p>
              )}
            </div>

            <p className="mt-2 text-center text-[10px] font-medium leading-[1.4] text-white/[0.58]">
              Önce gerçek oyuncu aranır.
              Yaklaşık{" "}
              {DUEL_RULES.humanSearchSeconds} sn
              sonra sistem rakibi devreye
              girebilir.
            </p>

            {!canStart &&
            !loadingLives ? (
              <div className="mt-3 rounded-xl border border-[#F6B97B]/25 bg-[#F6B97B]/10 px-3 py-2.5 text-center">
                <p className="text-[11px] font-semibold leading-[1.4] text-[#FFE3C7]">
                  Düello için en az{" "}
                  {DUEL_RULES.entryLives} can
                  veya{" "}
                  {DUEL_RULES.entryCredits} kredi
                  gerekiyor.
                </p>
              </div>
            ) : null}

            {adAvailable ? (
              <button
                type="button"
                onClick={() => {
                  void onWatchAd();
                }}
                disabled={
                  adLoading ||
                  loadingLives
                }
                className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.15] bg-white/[0.07] px-3 text-[11px] font-semibold text-white/[0.82] transition-colors hover:bg-white/[0.11] active:scale-[0.995] disabled:opacity-45"
              >
                {adLoading ? (
                  <Loader2
                    size={14}
                    className="animate-spin"
                  />
                ) : (
                  <Play
                    size={13}
                    className="fill-current"
                  />
                )}

                Reklam izle · +
                {DUEL_RULES.adLives} Can
              </button>
            ) : null}
          </div>
        </section>

        {/* =====================================================
            SECONDARY ACTIONS
            ===================================================== */}
        <section className="space-y-2.5 xl:col-start-2 xl:row-start-3">
          <Link
            href="/duello/siralama"
            className="group flex min-h-[64px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF4FC] text-[#2464D8] dark:bg-[#2464D8]/15 dark:text-[#74A2F2]">
              <Trophy
                size={20}
                strokeWidth={1.75}
              />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
                Sıralama
              </h3>

              <p className="mt-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
                Arena sıralamasındaki
                yerini gör.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {currentRank ? (
                <span className="text-[11px] font-semibold tabular-nums text-[var(--ts-brand-strong)]">
                  #{currentRank}
                </span>
              ) : null}

              <ChevronRight
                size={17}
                strokeWidth={1.9}
                className="text-[#8090A3] transition-transform group-hover:translate-x-0.5"
              />
            </div>
          </Link>

          {/* Repository'de ayrı ödül route'u yok.
              Bu yüzden clickable olmayan bilgi satırı. */}
          <div className="flex min-h-[64px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E7F7F6] text-[#159A9C] dark:bg-[#159A9C]/15 dark:text-[#52C2C0]">
              <Gift
                size={20}
                strokeWidth={1.75}
              />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold leading-tight tracking-[-0.015em] text-[var(--ts-text)]">
                Düello Ödülleri
              </h3>

              <p className="mt-1 truncate text-[12px] leading-[1.35] text-[var(--ts-text-secondary)]">
                Galibiyet ve beraberliklerde
                kredi ödülü kazan.
              </p>
            </div>
          </div>
        </section>

        {/* =====================================================
            PERFORMANCE
            ===================================================== */}
        <section className="rounded-[16px] border border-slate-100/90 bg-white p-3.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] xl:col-start-2 xl:row-start-4 dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[14px] font-bold text-[var(--ts-text)]">
                Sonuçların
              </h3>

              <p className="mt-0.5 text-[11px] text-[var(--ts-text-secondary)]">
                Düello performans özeti
              </p>
            </div>

            <span className="text-[11px] font-semibold tabular-nums text-[var(--ts-text-secondary)]">
              {totalGames} maç
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#F5FAF8] px-2 py-2.5 text-center dark:bg-emerald-500/[0.06]">
              <p className="text-[16px] font-extrabold tabular-nums text-[#238A68] dark:text-emerald-400">
                {wins}
              </p>

              <p className="mt-1 text-[9px] font-medium text-[var(--ts-text-secondary)]">
                Galibiyet
              </p>
            </div>

            <div className="rounded-xl bg-[#F7F8FA] px-2 py-2.5 text-center dark:bg-white/[0.035]">
              <p className="text-[16px] font-extrabold tabular-nums text-[#66768A] dark:text-slate-300">
                {draws}
              </p>

              <p className="mt-1 text-[9px] font-medium text-[var(--ts-text-secondary)]">
                Beraberlik
              </p>
            </div>

            <div className="rounded-xl bg-[#FCF7F6] px-2 py-2.5 text-center dark:bg-rose-500/[0.06]">
              <p className="text-[16px] font-extrabold tabular-nums text-[#B96562] dark:text-rose-400">
                {losses}
              </p>

              <p className="mt-1 text-[9px] font-medium text-[var(--ts-text-secondary)]">
                Mağlubiyet
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* =======================================================
          LOW-LIFE CREDIT CONFIRMATION
          ======================================================= */}
      {confirmCreditSpend ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/35 px-3 pb-[env(safe-area-inset-bottom)] backdrop-blur-[2px] sm:items-center sm:pb-0"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              setConfirmCreditSpend(
                false
              );
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="duel-credit-confirm-title"
            className="mb-2 w-full max-w-lg rounded-[24px] bg-white p-5 shadow-[0_-12px_48px_rgba(15,23,42,0.18)] sm:mb-0 sm:shadow-[0_24px_70px_-28px_rgba(15,23,42,0.32)] dark:bg-[#111923]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFF3E9] text-[#E57C36]">
                <Heart
                  size={20}
                  strokeWidth={1.9}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setConfirmCreditSpend(
                    false
                  );
                }}
                aria-label="Kapat"
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                <X
                  size={18}
                />
              </button>
            </div>

            <h2
              id="duel-credit-confirm-title"
              className="mt-4 text-[18px] font-extrabold tracking-[-0.025em] text-[var(--ts-text)]"
            >
              9 kredi ile devam et?
            </h2>

            <p className="mt-2 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              3'ten az canın olduğu için
              bu düelloda{" "}
              <strong className="font-bold text-[var(--ts-text)]">
                {DUEL_RULES.entryCredits} kredi
              </strong>{" "}
              kullanılacak. Mevcut{" "}
              <strong className="font-bold text-[var(--ts-text)]">
                {duelLives} canın
              </strong>{" "}
              korunacak.
            </p>

            <div className="mt-3 rounded-xl bg-[#F5F8FB] px-3 py-2.5 text-[12px] font-semibold text-[var(--ts-text-secondary)] dark:bg-white/[0.04]">
              Mevcut kredi bakiyesi:{" "}
              <span className="font-bold tabular-nums text-[var(--ts-text)]">
                {credits}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmCreditSpend(
                    false
                  );
                }}
                className="h-11 rounded-xl border border-slate-200 bg-white text-[13px] font-bold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-200"
              >
                Vazgeç
              </button>

              <button
                type="button"
                onClick={
                  handleConfirmedCreditStart
                }
                className="h-11 rounded-xl bg-[#0B5A86] text-[13px] font-bold text-white transition-colors hover:bg-[#084C72]"
              >
                9 kredi ile devam et
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}