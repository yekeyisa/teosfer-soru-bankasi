"use client";

import React, {
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  Crown,
  Loader2,
  Medal,
  Percent,
  TrendingUp,
  Trophy,
} from "lucide-react";

import {
  TeosferDuelIcon,
} from "@/components/icons/TeosferIcons";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { getDuelLeague } from "@/lib/duelLeague";
import { DUEL_RULES } from "@/lib/exams";

interface LeaderboardRow {
  rank: number;
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  duel_rating: number;
  duel_wins: number;
  duel_draws: number;
  duel_losses: number;
  is_current_user: boolean;
}

function getDisplayName(
  row: LeaderboardRow | null | undefined
): string {
  const name =
    row?.full_name?.trim();

  return name || "Oyuncu";
}

function SummaryMetric({
  icon,
  label,
  value,
  helper,
  tone = "blue",
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  helper?: React.ReactNode;
  tone?:
    | "blue"
    | "teal"
    | "green"
    | "neutral";
}) {
  const toneClass =
    tone === "green"
      ? "text-[#238A68] dark:text-emerald-400"
      : tone === "teal"
        ? "text-[#117C91] dark:text-[#7DD8E1]"
        : tone === "neutral"
          ? "text-[var(--ts-text)]"
          : "text-[#0E467C] dark:text-[#BFEAF2]";

  const iconClass =
    tone === "green"
      ? "bg-[#EAF7F0] text-[#238A68] dark:bg-emerald-400/10 dark:text-emerald-400"
      : tone === "teal"
        ? "bg-[#E8F7F8] text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]"
        : tone === "neutral"
          ? "bg-[#EEF2F6] text-[#66768A] dark:bg-white/[0.06] dark:text-slate-300"
          : "bg-[#EAF4FB] text-[#168BC7] dark:bg-[#2EA9E4]/10 dark:text-[#7DD8E1]";

  return (
    <div className="flex min-h-[76px] min-w-0 flex-col items-center justify-center rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-center dark:border-white/[0.07] dark:bg-white/[0.03]">
      <div className="flex w-full items-center justify-center gap-2">
        <span
          className={[
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg",
            iconClass,
          ].join(" ")}
        >
          {icon}
        </span>

        <span className="truncate text-[8px] font-bold uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
          {label}
        </span>
      </div>

      <span
        className={[
          "mt-1 block w-full truncate text-center text-[17px] font-extrabold leading-none tabular-nums",
          toneClass,
        ].join(" ")}
      >
        {value}
      </span>

      {helper ? (
        <span className="mt-1 block w-full truncate text-center text-[8px] font-semibold leading-3.5 text-[var(--ts-text-secondary)]">
          {helper}
        </span>
      ) : null}
    </div>
  );
}

function RankBadge({
  rank,
}: {
  rank: number;
}) {
  if (rank === 1) {
    return (
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF8E8] text-[#C58B2A] dark:bg-amber-400/[0.08] dark:text-amber-300">
        <Crown
          size={17}
          strokeWidth={1.8}
        />
      </div>
    );
  }

  if (rank === 2) {
    return (
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#8492A6] dark:bg-white/[0.05] dark:text-slate-300">
        <Medal
          size={16}
          strokeWidth={1.8}
        />
      </div>
    );
  }

  if (rank === 3) {
    return (
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F9F2EC] text-[#A96D43] dark:bg-orange-400/[0.08] dark:text-orange-300">
        <Medal
          size={16}
          strokeWidth={1.8}
        />
      </div>
    );
  }

  return (
    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F7FA] text-[11px] font-extrabold tabular-nums text-[#617083] dark:bg-white/[0.04] dark:text-slate-300">
      {rank}
    </div>
  );
}

export default function DuelloSiralamaPage() {
  const {
    user,
    loading: authLoading,
  } = useAuth();

  const userId =
    user?.id;

  const [
    leaderboard,
    setLeaderboard,
  ] = useState<LeaderboardRow[]>([]);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    error,
    setError,
  ] = useState("");

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      return () => {
        cancelled = true;
      };
    }

    async function loadLeaderboard() {
      try {
        setLoading(true);
        setError("");

        if (!userId) {
          if (!cancelled) {
            setLeaderboard([]);
            setError(
              "Sıralamayı görmek için giriş yapman gerekiyor."
            );
          }

          return;
        }

        const {
          data,
          error: leaderboardError,
        } = await supabase.rpc(
          "get_duel_leaderboard",
          {
            p_limit: 50,
          }
        );

        if (leaderboardError) {
          throw leaderboardError;
        }

        if (!cancelled) {
          setLeaderboard(
            Array.isArray(data)
              ? (data as LeaderboardRow[])
              : []
          );
        }
      } catch (err) {
        console.error(
          "Düello sıralaması yüklenemedi:",
          err
        );

        if (!cancelled) {
          setLeaderboard([]);

          setError(
            "Sıralama şu anda yüklenemedi."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadLeaderboard();

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    userId,
  ]);

  const [showAllLeaderboard, setShowAllLeaderboard] =
    useState(false);

  const currentUser =
    useMemo(
      () =>
        leaderboard.find(
          (row) =>
            row.is_current_user
        ) ?? null,
      [leaderboard]
    );

  const currentUserTotal =
    currentUser
      ? currentUser.duel_wins +
        currentUser.duel_draws +
        currentUser.duel_losses
      : 0;

  const winRate =
    currentUserTotal > 0 &&
    currentUser
      ? Math.round(
          (currentUser.duel_wins /
            currentUserTotal) *
            100
        )
      : 0;

  const currentLeague =
    getDuelLeague(
      currentUser?.duel_rating ??
        DUEL_RULES.initialRating
    );

  const hiddenLeaderboardCount =
    Math.max(0, leaderboard.length - 7);

  const visibleLeaderboard =
    showAllLeaderboard
      ? leaderboard
      : leaderboard.slice(0, 7);

  return (
    <div className="min-h-full bg-transparent text-[var(--ts-text)]">
      <div className="mx-auto max-w-4xl px-4 py-5 sm:px-6 sm:py-7">
        {/* Mobil bağlam başlığı.
            Masaüstünde başlık PanelHeader tarafından gösterilir. */}
        <div className="flex items-center justify-between gap-3 md:hidden">
          <Link
            href="/duello"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] shadow-[0_2px_8px_-5px_rgba(15,23,42,0.18)] transition-colors hover:border-[#2EA9E4]/35 hover:text-[#0E467C]"
            aria-label="Düelloya dön"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.8}
            />
          </Link>

          <div className="min-w-0 flex-1">
            <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-[#168BC7]">
              Düello
            </span>

            <h1 className="mt-0.5 truncate text-[20px] font-extrabold tracking-[-0.025em]">
              Sıralama
            </h1>
          </div>

          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF4FB] text-[#168BC7] dark:bg-[#2EA9E4]/10 dark:text-[#7DD8E1]">
            <TeosferDuelIcon
              size={19}
            />
          </div>
        </div>

        {/* KULLANICI ÖZETİ */}
        {!loading &&
          currentUser && (
            <section className="mt-4 overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white shadow-[0_8px_24px_-22px_rgba(15,23,42,0.35)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)] md:mt-0">
              <div className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#168BC7]">
                      Senin Konumun
                    </span>

                    <h2 className="mt-1.5 truncate text-[18px] font-extrabold tracking-[-0.02em]">
                      {getDisplayName(
                        currentUser
                      )}
                    </h2>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium text-[var(--ts-text-secondary)]">
                        Düello performansın
                      </span>

                      <span className="rounded-full border border-[#74D3D6]/35 bg-[#E8F7F8] px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]">
                        {currentLeague.name} Ligi
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 rounded-[14px] border border-[#D7E7F3] bg-[#F4F9FC] px-3.5 py-2.5 text-center dark:border-[#2EA9E4]/15 dark:bg-[#2EA9E4]/[0.05]">
                    <span className="block text-[8px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Sıra
                    </span>

                    <span className="mt-0.5 block text-[24px] font-extrabold leading-none text-[#168BC7]">
                      #{currentUser.rank}
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <SummaryMetric
                    icon={
                      <TrendingUp
                        size={13}
                        strokeWidth={1.9}
                      />
                    }
                    label="Rating"
                    value={
                      currentUser.duel_rating
                    }
                    helper={
                      currentLeague.nextLeague
                        ? `${currentLeague.ratingToNext} puan → ${currentLeague.nextLeague}`
                        : "En üst lig"
                    }
                    tone="blue"
                  />

                  <SummaryMetric
                    icon={
                      <Trophy
                        size={13}
                        strokeWidth={1.9}
                      />
                    }
                    label="Galibiyet"
                    value={
                      currentUser.duel_wins
                    }
                    tone="green"
                  />

                  <SummaryMetric
                    icon={
                      <TeosferDuelIcon
                        size={14}
                      />
                    }
                    label="Toplam Maç"
                    value={
                      currentUserTotal
                    }
                    tone="neutral"
                  />

                  <SummaryMetric
                    icon={
                      <Percent
                        size={13}
                        strokeWidth={2}
                      />
                    }
                    label="Kazanma"
                    value={`%${winRate}`}
                    tone="teal"
                  />
                </div>
              </div>
            </section>
          )}

        {/* SIRALAMA */}
        <section className="mt-4 overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white shadow-[0_8px_24px_-22px_rgba(15,23,42,0.35)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
          <div className="flex items-center justify-between border-b border-[#E8EDF3] px-4 py-4 sm:px-5">
            <div>
              <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[var(--ts-text-secondary)]">
                Canlı Sıralama
              </span>

              <h2 className="mt-1 text-[17px] font-extrabold tracking-[-0.015em]">
                İlk 50 Oyuncu
              </h2>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF7FA] text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]">
              <BarChart3
                size={17}
                strokeWidth={1.8}
              />
            </div>
          </div>

          {loading ? (
            <div className="flex min-h-52 items-center justify-center gap-2 text-xs font-semibold text-[var(--ts-text-secondary)]">
              <Loader2
                size={18}
                className="animate-spin text-[#168BC7]"
              />

              Sıralama yükleniyor...
            </div>
          ) : error ? (
            <div className="flex min-h-48 flex-col items-center justify-center px-6 text-center">
              <Medal
                size={27}
                className="text-[var(--ts-text-secondary)] opacity-45"
              />

              <p className="mt-3 text-sm font-semibold text-[var(--ts-text-secondary)]">
                {error}
              </p>

              <Link
                href="/duello"
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[linear-gradient(180deg,#2EA9E4,#168BC7)] px-4 py-2 text-xs font-bold text-white shadow-[0_10px_22px_-18px_rgba(14,70,124,0.75)] transition-[filter,transform] hover:brightness-105 active:scale-[0.99]"
              >
                <TeosferDuelIcon
                  size={15}
                />
                Düelloya Dön
              </Link>
            </div>
          ) : leaderboard.length ===
            0 ? (
            <div className="flex min-h-48 flex-col items-center justify-center px-6 text-center">
              <Medal
                size={27}
                className="text-[var(--ts-text-secondary)] opacity-45"
              />

              <p className="mt-3 text-sm font-semibold text-[var(--ts-text-secondary)]">
                Henüz sıralama verisi yok.
              </p>
            </div>
          ) : (
            <div>
              {visibleLeaderboard.map(
                (row) => {
                  const isCurrent =
                    row.is_current_user;

                  const totalGames =
                    row.duel_wins +
                    row.duel_draws +
                    row.duel_losses;

                  return (
                    <div
                      key={row.user_id}
                      className={
                        isCurrent
                          ? "relative grid min-h-[66px] grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#D9ECF3] bg-[#F2F9FC] px-4 py-3 last:border-b-0 before:absolute before:inset-y-2.5 before:left-0 before:w-[2px] before:rounded-r-full before:bg-[#2EA9E4] sm:px-5 dark:border-[#74D3D6]/10 dark:bg-[#117C91]/[0.06]"
                          : "grid min-h-[66px] grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#E8EDF3] px-4 py-3 last:border-b-0 sm:px-5"
                      }
                    >
                      <RankBadge
                        rank={row.rank}
                      />

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13px] font-extrabold sm:text-sm">
                            {getDisplayName(
                              row
                            )}
                          </span>

                          {isCurrent && (
                            <span className="shrink-0 rounded-md bg-[#0E467C] px-1.5 py-0.5 text-[8px] font-bold text-white">
                              SEN
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex items-center gap-1.5 text-[9px] font-medium text-[var(--ts-text-secondary)]">
                          <span>
                            {
                              row.duel_wins
                            }{" "}
                            G
                          </span>

                          <span>·</span>

                          <span>
                            {
                              row.duel_draws
                            }{" "}
                            B
                          </span>

                          <span>·</span>

                          <span>
                            {
                              row.duel_losses
                            }{" "}
                            M
                          </span>

                          <span className="hidden sm:inline">
                            · {totalGames} maç
                          </span>
                        </div>
                      </div>

                      <div className="min-w-[48px] text-right">
                        <span className="block text-[14px] font-extrabold leading-none tabular-nums text-[#0E467C] dark:text-[#BFEAF2]">
                          {
                            row.duel_rating
                          }
                        </span>

                        <span className="mt-1 block text-[8px] font-bold uppercase tracking-[0.08em] text-[var(--ts-text-secondary)]">
                          Rating
                        </span>
                      </div>
                    </div>
                  );
                }
              )}

              {hiddenLeaderboardCount > 0 && (
                <div className="border-t border-[#E8EDF3] px-4 py-3 sm:px-5 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() =>
                      setShowAllLeaderboard(
                        (previous) => !previous
                      )
                    }
                    className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-soft)] px-4 text-[12px] font-bold text-[#0E467C] transition-[background-color,transform] hover:bg-[#EEF8FD] active:scale-[0.99] dark:text-[#BFEAF2] dark:hover:bg-white/[0.05]"
                  >
                    {showAllLeaderboard
                      ? "Listeyi daralt"
                      : `Diğer ${hiddenLeaderboardCount} kişiyi göster`}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        <Link
          href="/duello"
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(180deg,#2EA9E4,#168BC7)] px-5 text-[12px] font-bold text-white shadow-[0_10px_22px_-18px_rgba(14,70,124,0.75)] ring-1 ring-inset ring-white/[0.12] transition-[filter,transform] hover:brightness-105 active:scale-[0.99]"
        >
          <TeosferDuelIcon
            size={16}
          />
          Düelloya Dön
        </Link>
      </div>
    </div>
  );
}
