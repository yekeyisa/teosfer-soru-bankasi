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
          0% { opacity: 0.4; transform: rotate(-18deg) scale(0.78); }
          65% { opacity: 1; transform: rotate(5deg) scale(1.08); }
          100% { opacity: 1; transform: rotate(0deg) scale(1); }
        }

        @media (prefers-reduced-motion: no-preference) {
          .teosfer-duel-entry-icon {
            animation: teosfer-duel-icon-enter 520ms ease-out both;
          }
        }
      `}</style>
      <div className="space-y-4">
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
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.13] text-white ring-1 ring-inset ring-white/[0.13]" aria-hidden="true">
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

            {/* Giriş maliyeti */}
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
                Galibiyet ve beraberliklerde
                kredi ödülü kazan.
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
                <Trophy size={15} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <p className="mt-2 text-[10px] font-medium text-[var(--ts-text-secondary)]">
                Galibiyet
              </p>
              <p className="mt-0.5 text-[22px] font-extrabold leading-none tabular-nums text-[var(--ts-text)]">
                {wins}
              </p>
            </div>

            <div className="min-w-0 px-1 text-center sm:px-3">
              <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                <Minus size={15} strokeWidth={2} aria-hidden="true" />
              </span>
              <p className="mt-2 text-[10px] font-medium text-[var(--ts-text-secondary)]">
                Beraberlik
              </p>
              <p className="mt-0.5 text-[22px] font-extrabold leading-none tabular-nums text-[var(--ts-text)]">
                {draws}
              </p>
            </div>

            <div className="min-w-0 px-1 text-center sm:px-3">
              <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                <TrendingDown size={15} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <p className="mt-2 text-[10px] font-medium text-[var(--ts-text-secondary)]">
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
