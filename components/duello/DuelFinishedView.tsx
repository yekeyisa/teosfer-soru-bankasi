"use client";

import React from "react";
import Link from "next/link";
import { Crown, Scale, TrendingUp, Trophy, XCircle, Zap } from "lucide-react";

import DuelArenaIcon from "@/components/duello/DuelArenaIcon";
import {
  type DuelState,
  type LeaderboardRow,
} from "@/lib/duello/duelTypesAndNormalizers";
import { getDuelLeague } from "@/lib/duelLeague";
import { DUEL_RULES } from "@/lib/exams";

type Props = {
  duelState: DuelState | null;
  userId: string | null | undefined;
  winnerId: string | null;
  isSystemOpponent: boolean;
  userScore: number;
  opponentScore: number;
  opponentPlayerName: string;
  rewardAmount: number;
  ratingChange: number;
  newRating: number | null;
  currentLeaderboardEntry: LeaderboardRow | null;
  onStartNewDuel: () => void;
};

export default function DuelFinishedView({
  duelState,
  userId,
  winnerId,
  isSystemOpponent,
  userScore,
  opponentScore,
  opponentPlayerName,
  rewardAmount,
  ratingChange,
  newRating,
  currentLeaderboardEntry,
  onStartNewDuel,
}: Props) {
  const isCancelled = duelState?.status === "cancelled";

  const didWin =
    !isCancelled &&
    (winnerId === userId ||
      (isSystemOpponent && duelState?.winner_side === "player_one"));

  const isDraw =
    !isCancelled &&
    duelState?.status === "finished" &&
    (duelState?.winner_side === "draw" ||
      (!isSystemOpponent && !winnerId && !duelState?.winner_side));

  const displayedRating =
    newRating ??
    currentLeaderboardEntry?.duel_rating ??
    DUEL_RULES.initialRating;

  const resultLeague = getDuelLeague(displayedRating);

  const userLedOnScore = userScore > opponentScore;
  const opponentLedOnScore = opponentScore > userScore;
  const scoresAreEqual = userScore === opponentScore;

  const resultTitle = isCancelled
    ? "Düello İptal Edildi"
    : isDraw
      ? "Berabere Bitti"
      : didWin
        ? "Düelloyu Kazandın!"
        : "Düello Sona Erdi";

  const resultSubtitle = isCancelled
    ? "Eşleşme tamamlanmadan kapandı."
    : isDraw
      ? "İki taraf da eşit puan aldı."
      : didWin
        ? userLedOnScore
          ? "Rakibinden daha yüksek puanla karşılaşmayı tamamladın."
          : "Karşılaşma senin lehine sonuçlandı."
        : opponentLedOnScore
          ? "Rakip daha yüksek puanla karşılaşmayı tamamladı."
          : scoresAreEqual
            ? "Skor eşit olmasına rağmen karşılaşma rakip lehine sonuçlandı."
            : "Karşılaşma rakip lehine sonuçlandı.";

  const resultStatus = isCancelled
    ? "İptal"
    : isDraw
      ? "Beraberlik"
      : didWin
        ? "Galibiyet"
        : "Mağlubiyet";

  const resultIcon = isCancelled ? (
    <XCircle className="h-6 w-6 text-white" strokeWidth={1.8} />
  ) : isDraw ? (
    <Scale className="h-6 w-6 text-[#BFEAF2]" strokeWidth={1.8} />
  ) : didWin ? (
    <Trophy className="h-6 w-6 text-[#F4C466]" strokeWidth={1.8} />
  ) : (
    <DuelArenaIcon className="h-6 w-6 text-white" />
  );

  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 py-4 text-[var(--ts-text)]">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-xl items-center justify-center">
        <section className="w-full overflow-hidden rounded-[20px] border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-[var(--ts-shadow)]">
          <div className="relative bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] px-4 py-4 text-center text-white sm:px-5 sm:py-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-white/[0.08] blur-2xl"
            />

            <div className="relative">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.14] bg-white/[0.10]">
                {resultIcon}
              </div>

              <h1 className="mt-3 text-[24px] font-extrabold tracking-[-0.03em] text-white sm:text-[26px]">
                {resultTitle}
              </h1>

              <p className="mx-auto mt-1.5 max-w-sm text-[12px] leading-[1.45] text-white/[0.68]">
                {resultSubtitle}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 border-b border-[var(--ts-border)]">
            <div className="px-3 py-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                Sen
              </p>
              <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[#0E467C]">
                {userScore}
              </p>
            </div>

            <div className="border-x border-[var(--ts-border)] px-3 py-3 text-center">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                {isSystemOpponent ? "Rakip" : opponentPlayerName}
              </p>
              <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[#117C91]">
                {opponentScore}
              </p>
            </div>

            <div className="px-3 py-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                Durum
              </p>
              <p className="mt-1 text-[13px] font-extrabold">{resultStatus}</p>
            </div>
          </div>

          <div className="grid gap-2.5 p-4 sm:grid-cols-3 sm:p-4">
            <div className="rounded-[14px] border border-[#C7E4EF] bg-[#F4FAFC] p-3 dark:border-[#74D3D6]/20 dark:bg-[#117C91]/[0.06]">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F7F8] text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]">
                  <Zap className="h-4 w-4" strokeWidth={1.8} />
                </div>

                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--ts-text-secondary)]">
                    Ödül
                  </p>
                  <p className="mt-0.5 truncate text-[16px] font-extrabold text-[#0E467C] dark:text-[#BFEAF2]">
                    {isCancelled
                      ? "—"
                      : rewardAmount > 0
                        ? `+${rewardAmount} Kredi`
                        : "Ödül yok"}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-[14px] border border-[var(--ts-border)] bg-[var(--ts-bg)] p-3">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDF4FC]">
                  <Crown
                    className="h-[18px] w-[18px] text-[#0E5A86]"
                    strokeWidth={1.8}
                  />
                </div>

                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--ts-text-secondary)]">
                    Rating
                  </p>
                  <p className="mt-0.5 text-[16px] font-extrabold tabular-nums">
                    {displayedRating}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-bold text-[#0E5A86]">
                    {resultLeague.name} ligi
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-[14px] border border-[var(--ts-border)] bg-[var(--ts-bg)] p-3">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F7F8]">
                  <TrendingUp
                    className="h-[18px] w-[18px] text-[#117C91]"
                    strokeWidth={1.8}
                  />
                </div>

                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--ts-text-secondary)]">
                    Rating değişimi
                  </p>
                  <p
                    className={[
                      "mt-0.5 text-[16px] font-extrabold tabular-nums",
                      ratingChange > 0
                        ? "text-[#059669]"
                        : ratingChange < 0
                          ? "text-[#C85C5C]"
                          : "text-[var(--ts-text-secondary)]",
                    ].join(" ")}
                  >
                    {isCancelled
                      ? "—"
                      : ratingChange > 0
                        ? `+${ratingChange}`
                        : ratingChange}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--ts-border)] p-4">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={onStartNewDuel}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[linear-gradient(180deg,#2EA9E4,#168BC7)] px-4 text-[14px] font-bold text-white shadow-[0_9px_22px_-17px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-white/[0.12] transition-[filter,transform] hover:brightness-105 active:scale-[0.995] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <DuelArenaIcon className="h-4 w-4" />
                Yeni Düello
              </button>

              <Link
                href="/duello/siralama"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] px-4 text-[13px] font-bold text-[var(--ts-text)] transition-colors hover:bg-[var(--ts-surface-soft)]"
              >
                <Trophy
                  className="h-4 w-4 text-[#0E5A86]"
                  strokeWidth={1.8}
                />
                Sıralama
              </Link>
            </div>

            <Link
              href="/duello"
              className="mt-2 flex min-h-8 items-center justify-center text-[11px] font-semibold text-[#0E5A86] transition-opacity hover:opacity-80"
            >
              Düello Paneline Dön
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
