"use client";

import React, {
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Loader2,
  Medal,
  Swords,
  Target,
  Trophy,
} from "lucide-react";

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

export default function DuelloSiralamaPage() {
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

    async function loadLeaderboard() {
      try {
        setLoading(true);
        setError("");

        const {
          data: {
            user,
          },
          error: authError,
        } =
          await supabase.auth.getUser();

        if (authError) {
          throw authError;
        }

        if (!user) {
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
  }, []);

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

  return (
    <div className="min-h-full bg-transparent text-[var(--ts-text)]">
      <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
        {/* Mobil bağlam başlığı.
            Masaüstünde başlık PanelHeader tarafından gösterilir. */}
        <div className="flex items-center justify-between gap-4 md:hidden">
          <Link
            href="/duello"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] shadow-sm transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)]"
            aria-label="Düelloya dön"
          >
            <ArrowLeft
              size={18}
              strokeWidth={1.8}
            />
          </Link>

          <div className="min-w-0 flex-1">
            <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-[var(--ts-brand)]">
              Düello
            </span>

            <h1 className="mt-1 truncate text-xl font-extrabold tracking-[-0.025em]">
              Sıralama
            </h1>
          </div>

          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
            <Trophy
              size={19}
              strokeWidth={1.8}
            />
          </div>
        </div>

        {/* KULLANICI ÖZETİ */}
        {!loading &&
          currentUser && (
            <section className="mt-5 overflow-hidden rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-[var(--ts-shadow)] md:mt-0">
              <div className="p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[var(--ts-brand)]">
                      Senin Konumun
                    </span>

                    <h2 className="mt-2 truncate text-lg font-extrabold">
                      {getDisplayName(
                        currentUser
                      )}
                    </h2>

                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-[var(--ts-text-secondary)]">
                        Düello performansın
                      </span>

                      <span className="rounded-full border border-[#159A9C]/20 bg-[#E7F7F6] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#147E80] dark:bg-[#159A9C]/10 dark:text-[#52C2C0]">
                        {currentLeague.name} Ligi
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-bg)] px-4 py-3 text-center">
                    <span className="block text-[8px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Sıra
                    </span>

                    <span className="mt-1 block text-2xl font-extrabold text-[var(--ts-brand)]">
                      #{currentUser.rank}
                    </span>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-bg)] p-3">
                    <span className="block text-[8px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Rating
                    </span>

                    <span className="mt-1 block text-base font-extrabold text-[var(--ts-brand-strong)]">
                      {currentUser.duel_rating}
                    </span>

                    <span className="mt-0.5 block text-[8px] font-medium leading-4 text-[var(--ts-text-secondary)]">
                      {currentLeague.nextLeague
                        ? `${currentLeague.ratingToNext} puan → ${currentLeague.nextLeague}`
                        : "En üst lig"}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-bg)] p-3">
                    <span className="block text-[8px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Galibiyet
                    </span>

                    <span className="mt-1 block text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                      {
                        currentUser.duel_wins
                      }
                    </span>
                  </div>

                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-bg)] p-3">
                    <span className="block text-[8px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Toplam Maç
                    </span>

                    <span className="mt-1 block text-base font-extrabold">
                      {currentUserTotal}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-bg)] p-3">
                    <span className="block text-[8px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                      Kazanma
                    </span>

                    <span className="mt-1 block text-base font-extrabold text-[#147E80] dark:text-[#52C2C0]">
                      %{winRate}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

        {/* SIRALAMA */}
        <section className="mt-5 overflow-hidden rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-[var(--ts-shadow)]">
          <div className="flex items-center justify-between border-b border-[var(--ts-border)] px-5 py-5 sm:px-6">
            <div>
              <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[var(--ts-text-secondary)]">
                Canlı Sıralama
              </span>

              <h2 className="mt-1 text-base font-extrabold sm:text-lg">
                İlk 50 Oyuncu
              </h2>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
              <Target
                size={18}
                strokeWidth={1.8}
              />
            </div>
          </div>

          {loading ? (
            <div className="flex min-h-64 items-center justify-center gap-2 text-xs font-semibold text-[var(--ts-text-secondary)]">
              <Loader2
                size={18}
                className="animate-spin text-[var(--ts-brand)]"
              />

              Sıralama yükleniyor...
            </div>
          ) : error ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-6 text-center">
              <Medal
                size={28}
                className="text-[var(--ts-text-secondary)] opacity-45"
              />

              <p className="mt-4 text-sm font-semibold text-[var(--ts-text-secondary)]">
                {error}
              </p>

              <Link
                href="/duello"
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[var(--ts-brand-pressed)]"
              >
                <Swords size={15} />
                Düelloya Dön
              </Link>
            </div>
          ) : leaderboard.length ===
            0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-6 text-center">
              <Medal
                size={28}
                className="text-[var(--ts-text-secondary)] opacity-45"
              />

              <p className="mt-4 text-sm font-semibold text-[var(--ts-text-secondary)]">
                Henüz sıralama verisi yok.
              </p>
            </div>
          ) : (
            <div>
              {leaderboard.map(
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
                          ? "grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[var(--ts-brand)]/15 bg-[var(--ts-brand-soft)]/55 px-4 py-4 last:border-b-0 sm:px-6"
                          : "grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[var(--ts-border)] px-4 py-4 last:border-b-0 sm:px-6"
                      }
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ts-bg)] text-xs font-extrabold text-[var(--ts-text-secondary)]">
                        {row.rank === 1 ? (
                          <Trophy
                            size={17}
                            className="text-[#C28A2C]"
                          />
                        ) : row.rank ===
                          2 ? (
                          <Medal
                            size={17}
                            className="text-slate-400"
                          />
                        ) : row.rank ===
                          3 ? (
                          <Medal
                            size={17}
                            className="text-[#159A9C]"
                          />
                        ) : (
                          row.rank
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-extrabold sm:text-sm">
                            {getDisplayName(
                              row
                            )}
                          </span>

                          {isCurrent && (
                            <span className="shrink-0 rounded-md bg-[var(--ts-brand)] px-1.5 py-0.5 text-[8px] font-bold text-white">
                              SEN
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex items-center gap-2 text-[9px] font-medium text-[var(--ts-text-secondary)]">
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

                      <div className="text-right">
                        <span className="block text-sm font-extrabold text-[var(--ts-brand-strong)]">
                          {
                            row.duel_rating
                          }
                        </span>

                        <span className="mt-0.5 block text-[8px] font-bold uppercase tracking-wider text-[var(--ts-text-secondary)]">
                          Rating
                        </span>
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}
        </section>

        <Link
          href="/duello"
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-xs font-bold text-white transition-colors hover:bg-[var(--ts-brand-pressed)] active:scale-[0.99]"
        >
          <Swords size={16} />
          Düelloya Dön
        </Link>
      </div>
    </div>
  );
}
