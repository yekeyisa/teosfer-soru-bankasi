"use client";

import Link from "next/link";

import {
  ChevronRight,
  Gift,
  Heart,
  Minus,
  Play,
  TrendingDown,
  TrendingUp,
  Trophy,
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

        <span className="text-[11px] font-semibold">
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

/* =========================================================
   DUEL ANIMATION
   ========================================================= */

function DuelBattleAnimation() {
  return (
    <section
      aria-label="Düello animasyonu"
      className="relative overflow-hidden rounded-[16px] border border-slate-100/90 bg-white px-4 py-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
    >
      {/* ambient background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-12 top-1/2 h-28 w-28 -translate-y-1/2 rounded-full bg-[#2464D8]/[0.08] blur-3xl"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 top-1/2 h-28 w-28 -translate-y-1/2 rounded-full bg-[#159A9C]/[0.08] blur-3xl"
      />

      <div className="relative">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-bold text-[var(--ts-text)]">
              Arena seni bekliyor
            </h3>

            <p className="mt-1 text-[11px] leading-[1.4] text-[var(--ts-text-secondary)]">
              Rakibini bul, bilgini göster.
            </p>
          </div>

          <span className="shrink-0 rounded-full bg-[var(--ts-brand-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--ts-brand)]">
            VS
          </span>
        </div>

        <div className="relative flex h-[104px] items-center justify-center overflow-hidden rounded-[14px] border border-[var(--ts-border)] bg-[var(--ts-surface-soft)]">
          {/* horizontal arena line */}
          <div
            aria-hidden="true"
            className="absolute left-5 right-5 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-[var(--ts-border)] to-transparent"
          />

          {/* LEFT PLAYER */}
          <div className="duel-fighter-left absolute left-[16%] z-10">
            <div className="duel-fighter-shell-left flex h-14 w-14 items-center justify-center rounded-full border border-[#2464D8]/20 bg-[#EDF4FC] text-[#2464D8] shadow-[0_8px_24px_-14px_rgba(36,100,216,0.65)] dark:bg-[#112342] dark:text-[#74A2F2]">
              <TeosferDuelIcon
                size={28}
              />
            </div>
          </div>

          {/* RIGHT PLAYER */}
          <div className="duel-fighter-right absolute right-[16%] z-10">
            <div className="duel-fighter-shell-right flex h-14 w-14 items-center justify-center rounded-full border border-[#159A9C]/20 bg-[#E7F7F6] text-[#159A9C] shadow-[0_8px_24px_-14px_rgba(21,154,156,0.65)] dark:bg-[#0F2B39] dark:text-[#52C2C0]">
              <TeosferDuelIcon
                size={28}
              />
            </div>
          </div>

          {/* CENTER IMPACT */}
          <div
            aria-hidden="true"
            className="duel-impact absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
          >
            <div className="relative flex h-11 w-11 items-center justify-center">
              <div className="duel-impact-ring absolute inset-0 rounded-full border border-[#2EA9E4]/50" />

              <div className="duel-impact-glow absolute h-7 w-7 rounded-full bg-[#2EA9E4]/25 blur-md" />

              <span className="relative rounded-full border border-white/70 bg-[linear-gradient(135deg,#2464D8,#159A9C)] px-2 py-1 text-[11px] font-black tracking-[-0.02em] text-white shadow-md">
                VS
              </span>
            </div>
          </div>

          {/* particles */}
          <span className="duel-particle duel-particle-1 absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-[#2EA9E4]" />
          <span className="duel-particle duel-particle-2 absolute left-1/2 top-1/2 h-1 w-1 rounded-full bg-[#159A9C]" />
          <span className="duel-particle duel-particle-3 absolute left-1/2 top-1/2 h-1 w-1 rounded-full bg-[#2464D8]" />
          <span className="duel-particle duel-particle-4 absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-[#74D3D6]" />
        </div>
      </div>
    </section>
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
  const totalGames =
    wins +
    draws +
    losses;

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

      void onStartMatchmaking();
    };

  return (
    <>
      <style>{`
        @keyframes teosfer-duel-icon-enter {
          0% {
            opacity: 0.4;
            transform: rotate(-18deg) scale(0.78);
          }

          65% {
            opacity: 1;
            transform: rotate(5deg) scale(1.08);
          }

          100% {
            opacity: 1;
            transform: rotate(0deg) scale(1);
          }
        }

        @keyframes duel-left-fighter {
          0%, 100% {
            transform: translateX(0);
          }

          38% {
            transform: translateX(22px);
          }

          48% {
            transform: translateX(29px);
          }

          58% {
            transform: translateX(20px);
          }
        }

        @keyframes duel-right-fighter {
          0%, 100% {
            transform: translateX(0);
          }

          38% {
            transform: translateX(-22px);
          }

          48% {
            transform: translateX(-29px);
          }

          58% {
            transform: translateX(-20px);
          }
        }

        @keyframes duel-left-shell {
          0%, 34%, 62%, 100% {
            transform: rotate(0deg) scale(1);
          }

          45% {
            transform: rotate(12deg) scale(1.06);
          }

          50% {
            transform: rotate(-7deg) scale(1.03);
          }
        }

        @keyframes duel-right-shell {
          0%, 34%, 62%, 100% {
            transform: rotate(0deg) scale(1);
          }

          45% {
            transform: rotate(-12deg) scale(1.06);
          }

          50% {
            transform: rotate(7deg) scale(1.03);
          }
        }

        @keyframes duel-impact {
          0%, 34%, 64%, 100% {
            opacity: 0.78;
            transform:
              translate(-50%, -50%)
              scale(0.92);
          }

          46% {
            opacity: 1;
            transform:
              translate(-50%, -50%)
              scale(1.18);
          }

          52% {
            opacity: 1;
            transform:
              translate(-50%, -50%)
              scale(1.04);
          }
        }

        @keyframes duel-impact-ring {
          0%, 40% {
            opacity: 0;
            transform: scale(0.5);
          }

          48% {
            opacity: 0.85;
          }

          62% {
            opacity: 0;
            transform: scale(1.8);
          }

          100% {
            opacity: 0;
          }
        }

        @keyframes duel-impact-glow {
          0%, 38%, 68%, 100% {
            opacity: 0.15;
            transform: scale(0.8);
          }

          48% {
            opacity: 1;
            transform: scale(1.7);
          }

          58% {
            opacity: 0.45;
            transform: scale(1.15);
          }
        }

        @keyframes duel-particle-1 {
          0%, 42% {
            opacity: 0;
            transform: translate(-50%, -50%);
          }

          49% {
            opacity: 1;
          }

          64% {
            opacity: 0;
            transform:
              translate(-32px, -22px);
          }

          100% {
            opacity: 0;
          }
        }

        @keyframes duel-particle-2 {
          0%, 42% {
            opacity: 0;
            transform: translate(-50%, -50%);
          }

          49% {
            opacity: 1;
          }

          64% {
            opacity: 0;
            transform:
              translate(30px, -20px);
          }

          100% {
            opacity: 0;
          }
        }

        @keyframes duel-particle-3 {
          0%, 42% {
            opacity: 0;
            transform: translate(-50%, -50%);
          }

          49% {
            opacity: 1;
          }

          64% {
            opacity: 0;
            transform:
              translate(-27px, 23px);
          }

          100% {
            opacity: 0;
          }
        }

        @keyframes duel-particle-4 {
          0%, 42% {
            opacity: 0;
            transform: translate(-50%, -50%);
          }

          49% {
            opacity: 1;
          }

          64% {
            opacity: 0;
            transform:
              translate(29px, 22px);
          }

          100% {
            opacity: 0;
          }
        }

        @media (prefers-reduced-motion: no-preference) {
          .teosfer-duel-entry-icon {
            animation:
              teosfer-duel-icon-enter
              520ms ease-out both;
          }

          .duel-fighter-left {
            animation:
              duel-left-fighter
              3.6s
              cubic-bezier(0.4, 0, 0.2, 1)
              infinite;
          }

          .duel-fighter-right {
            animation:
              duel-right-fighter
              3.6s
              cubic-bezier(0.4, 0, 0.2, 1)
              infinite;
          }

          .duel-fighter-shell-left {
            animation:
              duel-left-shell
              3.6s
              ease-in-out
              infinite;
          }

          .duel-fighter-shell-right {
            animation:
              duel-right-shell
              3.6s
              ease-in-out
              infinite;
          }

          .duel-impact {
            animation:
              duel-impact
              3.6s
              ease-in-out
              infinite;
          }

          .duel-impact-ring {
            animation:
              duel-impact-ring
              3.6s
              ease-out
              infinite;
          }

          .duel-impact-glow {
            animation:
              duel-impact-glow
              3.6s
              ease-out
              infinite;
          }

          .duel-particle-1 {
            animation:
              duel-particle-1
              3.6s
              ease-out
              infinite;
          }

          .duel-particle-2 {
            animation:
              duel-particle-2
              3.6s
              ease-out
              infinite;
          }

          .duel-particle-3 {
            animation:
              duel-particle-3
              3.6s
              ease-out
              infinite;
          }

          .duel-particle-4 {
            animation:
              duel-particle-4
              3.6s
              ease-out
              infinite;
          }
        }
      `}</style>

      <div className="space-y-4">
        <header>
          <h1 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--ts-text)] sm:text-2xl">
            Canlı Düello
          </h1>
          <p className="mt-0.5 text-xs font-medium text-[var(--ts-text-secondary)]">
            Gerçek zamanlı soru karşılaşmaları, lig puanı ve ödüller
          </p>
        </header>

        {/* =====================================================
            DUEL ANIMATION
            ===================================================== */}

        <DuelBattleAnimation />

        {/* =====================================================
            PRIMARY MATCH CARD
            ===================================================== */}

        <section className="relative overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] px-4 py-3.5 text-white shadow-[0_18px_40px_-32px_rgba(9,58,102,0.78)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-white/[0.08] blur-2xl"
          />

          <div className="relative">
            <div className="flex items-start gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.13] text-white ring-1 ring-inset ring-white/[0.13]"
                aria-hidden="true"
              >
                <span className="teosfer-duel-entry-icon inline-flex">
                  <TeosferDuelIcon
                    size={22}
                  />
                </span>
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
                  soru başına {DUEL_RULES.secondsPerQuestion} sn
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
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(180deg,#2EA9E4,#168BC7)] px-4 text-[14px] font-bold text-white shadow-[0_9px_22px_-17px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-white/[0.12] transition-[filter,transform] hover:brightness-105 active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              Rakip Bul

              <ChevronRight
                size={17}
                strokeWidth={2.1}
              />
            </button>

            {!loadingLives ? (
              <div className="mt-2 rounded-xl bg-white/[0.08] px-3 py-1.5 text-center">
                {usesCredits ? (
                  <p className="text-[11px] font-semibold leading-[1.4] tabular-nums text-white/[0.88]">
                    Giriş: {DUEL_RULES.entryCredits} kredi
                    {" · "}
                    Bakiye: {credits}
                  </p>
                ) : (
                  <p className="text-[11px] font-semibold leading-[1.4] tabular-nums text-white/[0.88]">
                    {duelLives}/{DUEL_RULES.maxLives} can
                    {" · "}
                    Girişte {DUEL_RULES.entryLives} can kullanılır
                  </p>
                )}
              </div>
            ) : null}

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
                className="mt-2.5 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.15] bg-white/[0.07] px-3 text-[11px] font-semibold text-white/[0.82] transition-colors hover:bg-white/[0.11] active:scale-[0.995] disabled:opacity-45"
              >
                <Play
                  size={13}
                  className="fill-current"
                />

                Reklam izle · +
                {DUEL_RULES.adLives} Can
              </button>
            ) : null}
          </div>
        </section>

        {/* =====================================================
            PLAYER STATUS
            ===================================================== */}

        <section
          aria-label="Düello durumu"
          className="grid grid-cols-3 divide-x divide-slate-100 overflow-hidden rounded-[16px] border border-slate-100/90 bg-white shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:divide-white/[0.06] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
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
                ? null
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
            SECONDARY ACTIONS
            ===================================================== */}

        <section className="space-y-2.5">
          <Link
            href="/duello/siralama"
            className="group flex min-h-[64px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-1 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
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
                Arena sıralamasındaki yerini gör.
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

          <Link
            href="/duello/oduller"
            className="group flex min-h-[64px] items-center gap-3 rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-2 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#FAFCFE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2EA9E4]/30 dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
          >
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
                Galibiyet ve beraberliklerde kredi ödülü kazan.
              </p>
            </div>

            <ChevronRight
              size={17}
              strokeWidth={1.9}
              className="shrink-0 text-[#8090A3] transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        </section>

        {/* =====================================================
            PERFORMANCE
            ===================================================== */}

        <section className="rounded-[16px] border border-slate-100/90 bg-white px-3.5 py-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[14px] font-bold text-[var(--ts-text)]">
              Sonuçların
            </h3>

            <span className="text-[11px] font-semibold tabular-nums text-[var(--ts-text-secondary)]">
              {totalGames} maç
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 divide-x divide-[var(--ts-border)] rounded-[14px] border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] py-3">
            <div className="min-w-0 px-1 text-center sm:px-3">
              <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                <Trophy
                  size={15}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </span>

              <p className="mt-2 text-[11px] font-medium text-[var(--ts-text-secondary)]">
                Galibiyet
              </p>

              <p className="mt-0.5 text-[22px] font-extrabold leading-none tabular-nums text-[var(--ts-text)]">
                {wins}
              </p>
            </div>

            <div className="min-w-0 px-1 text-center sm:px-3">
              <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                <Minus
                  size={15}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </span>

              <p className="mt-2 text-[11px] font-medium text-[var(--ts-text-secondary)]">
                Beraberlik
              </p>

              <p className="mt-0.5 text-[22px] font-extrabold leading-none tabular-nums text-[var(--ts-text)]">
                {draws}
              </p>
            </div>

            <div className="min-w-0 px-1 text-center sm:px-3">
              <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                <TrendingDown
                  size={15}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </span>

              <p className="mt-2 text-[11px] font-medium text-[var(--ts-text-secondary)]">
                Mağlubiyet
              </p>

              <p className="mt-0.5 text-[22px] font-extrabold leading-none tabular-nums text-[var(--ts-text)]">
                {losses}
              </p>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}