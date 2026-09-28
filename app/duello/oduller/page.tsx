"use client";

import React, {
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Gift,
  Loader2,
  Medal,
  Scale,
  Trophy,
  WalletCards,
} from "lucide-react";

import {
  TeosferDuelIcon,
} from "@/components/icons/TeosferIcons";
import { useAuth } from "@/app/context/AuthContext";
import { useCredits } from "@/components/credit-context";
import { supabase } from "@/lib/supabaseClient";

type RewardTransaction = {
  id: string;
  amount: number;
  balance_after: number;
  description: string;
  created_at: string;
  source_id: string | null;
};

const DUEL_REWARD_RULES = Object.freeze({
  firstWin: 5,
  win: 3,
  draw: 1,
  loss: 0,
});

function formatRewardDate(
  value: string
) {
  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "";
  }

  return new Intl.DateTimeFormat(
    "tr-TR",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }
  ).format(date);
}

function RewardRuleCard({
  icon,
  title,
  description,
  amount,
  tone,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  amount: number;
  tone:
    | "blue"
    | "teal"
    | "green"
    | "neutral";
}) {
  const toneClasses =
    tone === "green"
      ? {
          border:
            "border-[#D8EEE4] dark:border-emerald-400/10",
          surface:
            "bg-[#F6FBF8] dark:bg-emerald-500/[0.06]",
          icon:
            "bg-[#E7F6EE] text-[#238A68] dark:bg-emerald-400/10 dark:text-emerald-400",
          value:
            "text-[#238A68] dark:text-emerald-400",
        }
      : tone === "teal"
        ? {
            border:
              "border-[#D8EFF1] dark:border-[#74D3D6]/10",
            surface:
              "bg-[#F5FBFC] dark:bg-[#74D3D6]/[0.06]",
            icon:
              "bg-[#E8F7F8] text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]",
            value:
              "text-[#117C91] dark:text-[#7DD8E1]",
          }
        : tone ===
            "neutral"
          ? {
              border:
                "border-[#E3E8EF] dark:border-white/[0.07]",
              surface:
                "bg-[#F8FAFC] dark:bg-white/[0.035]",
              icon:
                "bg-[#EEF2F6] text-[#66768A] dark:bg-white/[0.06] dark:text-slate-300",
              value:
                "text-[#66768A] dark:text-slate-300",
            }
          : {
              border:
                "border-[#D7E7F3] dark:border-[#2EA9E4]/10",
              surface:
                "bg-[#F4F9FC] dark:bg-[#2EA9E4]/[0.06]",
              icon:
                "bg-[#EAF4FB] text-[#168BC7] dark:bg-[#2EA9E4]/10 dark:text-[#7DD8E1]",
              value:
                "text-[#0E467C] dark:text-[#BFEAF2]",
            };

  return (
    <div
      className={[
        "flex min-h-[112px] flex-col rounded-[16px] border p-3.5",
        toneClasses.border,
        toneClasses.surface,
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={[
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
            toneClasses.icon,
          ].join(" ")}
        >
          {icon}
        </span>

        <span
          className={[
            "text-[18px] font-extrabold tabular-nums",
            toneClasses.value,
          ].join(" ")}
        >
          {amount > 0
            ? `+${amount}`
            : "—"}
        </span>
      </div>

      <div className="mt-3">
        <h3 className="text-[13px] font-extrabold tracking-[-0.01em] text-[var(--ts-text)]">
          {title}
        </h3>

        <p className="mt-1 text-[10px] leading-[1.45] text-[var(--ts-text-secondary)]">
          {description}
        </p>
      </div>
    </div>
  );
}

export default function DuelloOdullerPage() {
  const {
    user,
    loading: authLoading,
  } = useAuth();

  const userId =
    user?.id;

  const {
    credits,
    loading: creditsLoading,
    refreshCredits,
  } = useCredits();

  const [
    rewards,
    setRewards,
  ] = useState<
    RewardTransaction[]
  >([]);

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

    async function loadRewards() {
      try {
        setLoading(true);
        setError("");

        if (!userId) {
          if (!cancelled) {
            setRewards([]);
            setError(
              "Ödül geçmişini görmek için giriş yapman gerekiyor."
            );
          }

          return;
        }

        const {
          data,
          error: rewardError,
        } =
          await supabase
            .from(
              "credit_transactions"
            )
            .select(
              "id, amount, balance_after, description, created_at, source_id"
            )
            .eq(
              "user_id",
              userId
            )
            .eq(
              "transaction_type",
              "duel_reward"
            )
            .order(
              "created_at",
              {
                ascending: false,
              }
            )
            .limit(10);

        if (rewardError) {
          throw rewardError;
        }

        if (!cancelled) {
          setRewards(
            Array.isArray(data)
              ? (data as RewardTransaction[])
              : []
          );
        }

        void refreshCredits();
      } catch (err) {
        console.error(
          "Düello ödülleri yüklenemedi:",
          err
        );

        if (!cancelled) {
          setRewards([]);
          setError(
            "Ödül geçmişi şu anda yüklenemedi."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadRewards();

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    refreshCredits,
    userId,
  ]);

  const totalRewardCredits =
    useMemo(
      () =>
        rewards.reduce(
          (
            total,
            reward
          ) =>
            total +
            Math.max(
              0,
              Number(
                reward.amount
              ) || 0
            ),
          0
        ),
      [rewards]
    );

  return (
    <div className="min-h-full bg-transparent text-[var(--ts-text)]">
      <div className="mx-auto max-w-4xl px-4 py-5 sm:px-6 sm:py-7">
        {/* Mobil bağlam başlığı.
            Masaüstünde PanelHeader kullanılmaya devam eder. */}
        <div className="flex items-center justify-between gap-3 md:hidden">
          <Link
            href="/duello"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] shadow-[0_2px_8px_-5px_rgba(15,23,42,0.18)] transition-colors hover:border-[#2EA9E4]/35 hover:text-[#0E467C] dark:hover:text-[#7DD8E1]"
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
              Ödüller
            </h1>
          </div>

          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F7F8] text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]">
            <Gift
              size={18}
              strokeWidth={1.8}
            />
          </div>
        </div>

        {/* ÖZET */}
        <section className="mt-4 overflow-hidden rounded-[18px] border border-[#D7E7F3] bg-white shadow-[0_8px_24px_-22px_rgba(15,23,42,0.35)] md:mt-0 dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
          <div className="grid gap-0 sm:grid-cols-[1fr_auto]">
            <div className="p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF4FB] text-[#168BC7] dark:bg-[#2EA9E4]/10 dark:text-[#7DD8E1]">
                  <TeosferDuelIcon
                    size={17}
                  />
                </span>

                <div>
                  <span className="block text-[9px] font-bold uppercase tracking-[0.15em] text-[#168BC7]">
                    Düello Ödülleri
                  </span>

                  <h2 className="mt-0.5 text-[17px] font-extrabold tracking-[-0.015em]">
                    Karşılaş, puanla ve kredi kazan
                  </h2>
                </div>
              </div>

              <p className="mt-3 max-w-xl text-[11px] leading-[1.55] text-[var(--ts-text-secondary)]">
                Kredi ödülü maç tamamlandığında otomatik olarak hesabına eklenir.
                Aynı düello için ödül yalnızca bir kez verilir.
              </p>
            </div>

            <div className="border-t border-[#E8EDF3] px-4 py-3.5 dark:border-white/[0.07] sm:min-w-[170px] sm:border-l sm:border-t-0 sm:px-5 sm:py-4">
              <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-1">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F7F8] text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]">
                  <WalletCards
                    size={16}
                    strokeWidth={1.8}
                  />
                </span>

                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[var(--ts-text-secondary)]">
                    Kredi Bakiyesi
                  </p>

                  <p className="mt-0.5 text-[20px] font-extrabold leading-none tabular-nums text-[#0E467C] dark:text-[#BFEAF2]">
                    {creditsLoading
                      ? "—"
                      : credits}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ÖDÜL KURALLARI */}
        <section className="mt-4 rounded-[18px] border border-[#E2E8F0] bg-white p-4 shadow-[0_8px_24px_-22px_rgba(15,23,42,0.35)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[var(--ts-text-secondary)]">
                Ödül Kuralları
              </span>

              <h2 className="mt-1 text-[16px] font-extrabold">
                Maç sonucuna göre kredi
              </h2>
            </div>

            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF7FA] text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]">
              <Medal
                size={17}
                strokeWidth={1.8}
              />
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <RewardRuleCard
              icon={
                <Trophy
                  size={16}
                  strokeWidth={1.8}
                />
              }
              title="İlk Galibiyet"
              description="Düello kariyerindeki ilk galibiyette."
              amount={
                DUEL_REWARD_RULES.firstWin
              }
              tone="blue"
            />

            <RewardRuleCard
              icon={
                <Check
                  size={16}
                  strokeWidth={2}
                />
              }
              title="Galibiyet"
              description="İlk galibiyetten sonraki her galibiyette."
              amount={
                DUEL_REWARD_RULES.win
              }
              tone="green"
            />

            <RewardRuleCard
              icon={
                <Scale
                  size={16}
                  strokeWidth={1.8}
                />
              }
              title="Beraberlik"
              description="Düello eşit sonuçlandığında."
              amount={
                DUEL_REWARD_RULES.draw
              }
              tone="teal"
            />

            <RewardRuleCard
              icon={
                <TeosferDuelIcon
                  size={16}
                />
              }
              title="Mağlubiyet"
              description="Kredi ödülü verilmez."
              amount={
                DUEL_REWARD_RULES.loss
              }
              tone="neutral"
            />
          </div>
        </section>

        {/* SON ÖDÜLLER */}
        <section className="mt-4 overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white shadow-[0_8px_24px_-22px_rgba(15,23,42,0.35)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
          <div className="flex items-center justify-between border-b border-[#E8EDF3] px-4 py-3.5 dark:border-white/[0.07] sm:px-5">
            <div>
              <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[var(--ts-text-secondary)]">
                Ödül Geçmişi
              </span>

              <h2 className="mt-1 text-[16px] font-extrabold">
                Son Kazanılan Ödüller
              </h2>
            </div>

            {!loading &&
            !error &&
            rewards.length > 0 ? (
              <span className="text-[11px] font-bold tabular-nums text-[#117C91]">
                +{totalRewardCredits} kredi
              </span>
            ) : null}
          </div>

          {loading ? (
            <div className="flex min-h-36 items-center justify-center gap-2 text-[11px] font-semibold text-[var(--ts-text-secondary)]">
              <Loader2
                size={17}
                className="animate-spin text-[#168BC7]"
              />
              Ödüller yükleniyor...
            </div>
          ) : error ? (
            <div className="flex min-h-36 items-center justify-center px-5 text-center">
              <p className="max-w-sm text-[11px] font-semibold leading-5 text-[var(--ts-text-secondary)]">
                {error}
              </p>
            </div>
          ) : rewards.length ===
            0 ? (
            <div className="flex min-h-36 flex-col items-center justify-center px-5 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F1F5F9] text-[#8090A3] dark:bg-white/[0.05] dark:text-slate-400">
                <Gift
                  size={18}
                  strokeWidth={1.8}
                />
              </span>

              <p className="mt-3 text-[12px] font-bold text-[var(--ts-text)]">
                Henüz düello ödülün yok
              </p>

              <p className="mt-1 max-w-xs text-[10px] leading-4 text-[var(--ts-text-secondary)]">
                İlk ödülün, tamamlanan uygun bir düellodan sonra burada görünür.
              </p>
            </div>
          ) : (
            <div>
              {rewards.map(
                (
                  reward,
                  index
                ) => (
                  <div
                    key={
                      reward.id
                    }
                    className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#E8EDF3] px-4 py-3 last:border-b-0 dark:border-white/[0.07] sm:px-5"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F7F8] text-[#117C91] dark:bg-[#74D3D6]/10 dark:text-[#7DD8E1]">
                      <Gift
                        size={16}
                        strokeWidth={1.8}
                      />
                    </span>

                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-extrabold text-[var(--ts-text)]">
                        {
                          reward.description
                        }
                      </p>

                      <p className="mt-1 truncate text-[9px] text-[var(--ts-text-secondary)]">
                        {formatRewardDate(
                          reward.created_at
                        )}
                        {index ===
                          0
                          ? " · En son"
                          : ""}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-[13px] font-extrabold tabular-nums text-[#117C91]">
                        +
                        {
                          reward.amount
                        }
                      </p>

                      <p className="mt-0.5 text-[8px] font-semibold tabular-nums text-[var(--ts-text-secondary)]">
                        Bakiye{" "}
                        {
                          reward.balance_after
                        }
                      </p>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </section>

        <Link
          href="/duello"
          className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-[16px] bg-[linear-gradient(180deg,#2EA9E4_0%,#1998D2_55%,#168BC7_100%)] px-5 text-[13px] font-bold text-white shadow-[0_14px_28px_-20px_rgba(14,70,124,0.72)] ring-1 ring-inset ring-white/[0.16] transition-[filter,transform] hover:brightness-105 active:scale-[0.995]"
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
