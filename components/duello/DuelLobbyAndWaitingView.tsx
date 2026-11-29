"use client";

import React from "react";
import { ArrowLeft, Loader2, X } from "lucide-react";

import DuelArenaIcon from "@/components/duello/DuelArenaIcon";
import {
  type LeaderboardRow,
  MAX_QUESTIONS,
  QUESTION_TIME,
} from "@/lib/duello/duelTypesAndNormalizers";
import { DUEL_RULES } from "@/lib/exams";

export function DuelFatalErrorView({
  error,
  onBack,
}: {
  error: string;
  onBack: () => void;
}) {
  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 py-8 text-[var(--ts-text)]">
      <div className="mx-auto flex min-h-[80vh] max-w-xl items-center justify-center">
        <div className="w-full rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-8 text-center shadow-[var(--ts-shadow)]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-500/10">
            <X className="h-7 w-7 text-red-500" />
          </div>
          <h1 className="mt-5 text-xl font-bold">Düello yüklenemedi</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--ts-text-secondary)]">
            {error}
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--ts-brand-pressed)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Geri dön
          </button>
        </div>
      </div>
    </main>
  );
}

export function DuelMissingQuestionView({
  error,
  onReturnToHub,
}: {
  error: string;
  onReturnToHub: () => void;
}) {
  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 py-8 text-[var(--ts-text)]">
      <div className="mx-auto flex min-h-[80vh] max-w-xl items-center justify-center">
        <div className="w-full rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-8 text-center shadow-[var(--ts-shadow)]">
          <h1 className="text-xl font-bold">Düello açılamadı</h1>
          <p className="mt-2 text-sm text-[var(--ts-text-secondary)]">
            {error || "Düello verileri alınamadı."}
          </p>
          <button
            type="button"
            onClick={onReturnToHub}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--ts-brand-pressed)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Düelloya dön
          </button>
        </div>
      </div>
    </main>
  );
}

type LobbyProps = {
  loading: boolean;
  isWaitingMatch: boolean;
  isMatched: boolean;
  waitingForQuestions: boolean;
  currentLeaderboardEntry: LeaderboardRow | null;
  currentPlayerName: string;
  opponentPlayerName: string;
  answerLoading: boolean;
  onCancelWaiting: () => void;
};

export default function DuelLobbyAndWaitingView({
  loading,
  isWaitingMatch,
  isMatched,
  waitingForQuestions,
  currentLeaderboardEntry,
  currentPlayerName,
  opponentPlayerName,
  answerLoading,
  onCancelWaiting,
}: LobbyProps) {
  const connecting = loading && !isWaitingMatch && !isMatched;
  const waitingRating =
    currentLeaderboardEntry?.duel_rating ?? DUEL_RULES.initialRating;

  const playerInitial =
    currentPlayerName.trim().charAt(0).toLocaleUpperCase("tr-TR") || "S";

  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 py-8 text-[var(--ts-text)]">
      <div className="mx-auto flex min-h-[80vh] w-full max-w-[440px] items-center justify-center">
        <section className="relative w-full overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#0E467C_0%,#0B5A86_58%,#117C91_100%)] p-5 text-white shadow-[0_18px_40px_-32px_rgba(9,58,102,0.78)] sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -top-16 h-40 w-40 rounded-full bg-white/[0.08] blur-2xl"
          />

          <div className="relative">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.10] px-3 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#C7E4EF]">
                <DuelArenaIcon className="h-3.5 w-3.5" />
                Düello Arenası
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-semibold text-[#D8EEF4]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#74D3D6] motion-safe:animate-pulse" />
                {connecting
                  ? "Bağlantı kuruluyor"
                  : waitingForQuestions
                    ? "Düello açılıyor"
                    : isMatched
                      ? "Eşleşme tamamlandı"
                      : "Eşleştirme aktif"}
              </div>
            </div>

            <div className="mt-5 text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#BFEAF2]">
                {connecting
                  ? "Düello açılıyor"
                  : waitingForQuestions || isMatched
                    ? "Rakip bulundu"
                    : "Rakip aranıyor"}
              </p>

              <h1 className="mt-2 text-[21px] font-extrabold tracking-[-0.025em] text-white">
                {connecting
                  ? "Eşleşme kontrol ediliyor"
                  : waitingForQuestions || isMatched
                    ? "İlk soru açılıyor"
                    : "Rakip aranıyor"}
              </h1>
              <p
                className="mt-2 text-[11px] font-medium text-white/[0.75]"
                aria-live="polite"
              >
                {connecting
                  ? "Mevcut düellon kontrol ediliyor."
                  : waitingForQuestions
                    ? "Karşılaşma başlıyor."
                    : isMatched
                      ? "Rakip bulundu; karşılaşma başlıyor."
                      : "Rakip bulunduğunda sorular doğrudan açılacak."}
              </p>
            </div>

            <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-stretch gap-3">
              <div className="min-w-0 rounded-[16px] border border-white/[0.14] bg-white/[0.96] p-3 text-center text-[var(--ts-text)]">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#EDF4FC] text-sm font-extrabold text-[#0E467C]">
                  {playerInitial}
                </div>

                <p className="mt-2 truncate text-[11px] font-bold">
                  {connecting ? "Sen" : currentPlayerName}
                </p>

                <p className="mt-1 text-[11px] font-semibold tabular-nums text-[var(--ts-text-secondary)]">
                  {connecting
                    ? "Rating kontrol ediliyor"
                    : `${waitingRating} Rating`}
                </p>
              </div>

              <div className="flex items-center justify-center">
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.10] text-[11px] font-extrabold text-white">
                  VS
                </div>
              </div>

              <div
                className={[
                  "min-w-0 rounded-[16px] p-3 text-center",
                  isMatched || waitingForQuestions
                    ? "border border-white/[0.14] bg-white/[0.96] text-[var(--ts-text)]"
                    : "border border-dashed border-white/[0.28] bg-white/[0.10] text-white",
                ].join(" ")}
              >
                {isMatched || waitingForQuestions ? (
                  <>
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E8F7F8] text-sm font-extrabold text-[#117C91]">
                      {opponentPlayerName
                        .trim()
                        .charAt(0)
                        .toLocaleUpperCase("tr-TR") || "R"}
                    </div>

                    <p className="mt-2 truncate text-[11px] font-bold">
                      {opponentPlayerName}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.10]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#BFEAF2]" />
                    </div>

                    <p className="mt-2 text-[11px] font-bold text-white">
                      {connecting
                        ? "Eşleşme kontrol ediliyor"
                        : "Rakip aranıyor…"}
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-white/[0.10] bg-white/[0.08] px-3 py-2.5 text-center">
              <p className="text-[11px] font-semibold tabular-nums text-[#D8EEF4]">
                {MAX_QUESTIONS} soru · {QUESTION_TIME} sn
              </p>
            </div>

            <div
              className="mt-3 flex items-center justify-center gap-2 text-[11px] font-semibold"
              aria-label="Düello aşamaları"
            >
              <span
                className={connecting ? "text-white" : "text-white/[0.55]"}
              >
                Bağlan
              </span>
              <span aria-hidden="true" className="text-white/[0.4]">
                →
              </span>
              <span
                className={
                  !connecting && isWaitingMatch
                    ? "text-white"
                    : "text-white/[0.55]"
                }
              >
                Rakip ara
              </span>
              <span aria-hidden="true" className="text-white/[0.4]">
                →
              </span>
              <span
                className={
                  isMatched || waitingForQuestions
                    ? "text-white"
                    : "text-white/[0.55]"
                }
              >
                İlk soru
              </span>
            </div>

            {!connecting ? (
              <button
                type="button"
                onClick={onCancelWaiting}
                disabled={answerLoading}
                className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.16] bg-white/[0.95] text-[12px] font-bold text-[#0E467C] transition-[background-color,transform] hover:bg-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {answerLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <X className="h-4 w-4" strokeWidth={1.8} />
                )}
                Aramayı İptal Et
              </button>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}
