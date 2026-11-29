"use client";

import { getErrorDetails } from "@/lib/error-details";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  ChevronRight,
  Swords,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { getDuelLeague } from "@/lib/duelLeague";
import { DUEL_RULES } from "@/lib/exams";
import { useCredits } from "@/components/credit-context";
import DuelLobby from "@/components/duello/DuelLobby";
import { useAppFeedback } from "@/components/ui/AppFeedbackProvider";
import { Capacitor } from "@capacitor/core";
import {
  AdMob,
  AdmobConsentStatus,
  RewardAdPluginEvents,
  RewardAdOptions,
} from "@capacitor-community/admob";

const TOTAL_QUESTIONS = DUEL_RULES.questionCount;
const MAX_LIVES = DUEL_RULES.maxLives;
const DUEL_ENTRY_LIVES = DUEL_RULES.entryLives;
const DUEL_CREDIT_COST = DUEL_RULES.entryCredits;

const ANDROID_REWARDED_TEST_AD_ID =
  "ca-app-pub-3940256099942544/5224354917";
const ANDROID_REWARDED_CONFIGURED_AD_ID =
  process.env.NEXT_PUBLIC_ADMOB_ANDROID_REWARDED_AD_ID?.trim() || "";
const ANDROID_REWARDED_AD_ID =
  ANDROID_REWARDED_CONFIGURED_AD_ID ||
  (process.env.NODE_ENV !== "production"
    ? ANDROID_REWARDED_TEST_AD_ID
    : "");
const ANDROID_REWARDED_IS_TESTING =
  process.env.NODE_ENV !== "production" ||
  process.env.NEXT_PUBLIC_ADMOB_TEST_MODE === "true";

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

interface CreatedDuel {
  duel_id?: string | null;
  remaining_lives?: number | null;
  payment_type?: string | null;
}

interface RewardedAdSession {
  session_id?: string | null;
  reward_amount?: number | null;
  ssv_token?: string | null;
}

function firstRow<T>(
  value: T | T[] | null | undefined
): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

function clampLives(value: number): number {
  if (!Number.isFinite(value)) {
    return MAX_LIVES;
  }

  return Math.max(
    0,
    Math.min(
      MAX_LIVES,
      Math.floor(value)
    )
  );
}

export default function DuelloPage() {
  const router = useRouter();
  const { toast } = useAppFeedback();

  /*
   * =========================================================
   * CREDIT CONTEXT
   * =========================================================
   */

  const {
    credits,
    refreshCredits,
  } = useCredits();

  /*
   * =========================================================
   * STATE
   * =========================================================
   */

  const {
    user,
    loading: authLoading,
  } = useAuth();

  const userId =
    user?.id;

  const [duelLives, setDuelLives] =
    useState<number>(MAX_LIVES);

  const [loadingLives, setLoadingLives] =
    useState(true);

  const [leaderboard, setLeaderboard] =
    useState<LeaderboardRow[]>([]);

  const [creating, setCreating] =
    useState(false);

  const [adLoading, setAdLoading] =
    useState(false);


  /*
   * =========================================================
   * REFS
   * =========================================================
   */

  const creatingRef =
    useRef(false);

  const adStartingRef =
    useRef(false);

  const adSessionRef =
    useRef<string | null>(null);

  const rewardedAdListenerHandlesRef =
    useRef<
      Array<{
        remove: () => Promise<void>;
      }>
    >([]);

  const clearRewardedAdListeners =
    useCallback(async () => {
      const handles =
        rewardedAdListenerHandlesRef.current.splice(
          0
        );

      await Promise.allSettled(
        handles.map((handle) =>
          handle.remove()
        )
      );
    }, []);

  useEffect(() => {
    const listenerHandles = rewardedAdListenerHandlesRef.current;
    return () => {
      const handles =
        listenerHandles.splice(
          0
        );

      for (const handle of handles) {
        void handle.remove();
      }
    };
  }, []);

  /*
   * =========================================================
   * DUEL LIVES
   * =========================================================
   */

  const loadDuelLives =
    useCallback(
      async (userId: string) => {
        try {

          const {
            data,
            error,
          } =
            await supabase
              .from("profiles")
              .select("duel_lives")
              .eq("id", userId)
              .single();

          if (error) {
            throw error;
          }

          setDuelLives(
            clampLives(
              Number(
                data?.duel_lives ??
                  MAX_LIVES
              )
            )
          );
        } catch (error) {
          console.error(
            "Düello canları yüklenemedi:",
            error
          );

          setDuelLives(
            MAX_LIVES
          );
        } finally {
          setLoadingLives(false);
        }
      },
      []
    );

  /*
   * =========================================================
   * LEADERBOARD
   * =========================================================
   */

  const loadLeaderboard =
    useCallback(
      async () => {
        try {
          const {
            data,
            error,
          } =
            await supabase.rpc(
              "get_duel_leaderboard",
              {
                p_limit: 50,
              }
            );

          if (error) {
            throw error;
          }

          const rows =
            Array.isArray(data)
              ? (data as LeaderboardRow[])
              : [];

          setLeaderboard(
            rows
          );
        } catch (error) {
          console.error(
            "Düello sıralaması yüklenemedi:",
            error
          );

          setLeaderboard(
            []
          );
        } finally {
        }
      },
      []
    );

  /*
   * =========================================================
   * AUTH-DERIVED DATA
   * =========================================================
   */

  const lobbyScope = `${authLoading}:${userId ?? ""}`;
  const [livesUserId, setLivesUserId] = useState(lobbyScope);
  if (livesUserId !== lobbyScope) {
    setLivesUserId(lobbyScope);
    setDuelLives(MAX_LIVES);
    setLoadingLives(Boolean(userId));
    setLeaderboard([]);
  }

  useEffect(() => {
    if (authLoading || !userId) return;

    void (async () => { await Promise.all([
      loadDuelLives(
        userId
      ),
      loadLeaderboard(),
      refreshCredits(),
    ]).catch((error) => {
      console.error(
        "Düello verileri yüklenemedi:",
        error
      );

      setDuelLives(
        MAX_LIVES
      );

      setLeaderboard(
        []
      );

      setLoadingLives(
        false
      );
    }); })();
  }, [
    authLoading,
    loadDuelLives,
    loadLeaderboard,
    refreshCredits,
    userId,
  ]);
  /*
   * =========================================================
   * PLAYER STATS
   * =========================================================
   */

  const currentPlayer =
    useMemo(
      () =>
        leaderboard.find(
          (row) =>
            row.is_current_user
        ) ?? null,
      [leaderboard]
    );

  const currentRank =
    currentPlayer?.rank ??
    null;

  const currentRating =
    currentPlayer?.duel_rating ??
    DUEL_RULES.initialRating;

  const currentLeague =
    getDuelLeague(
      currentRating
    );

  const wins =
    currentPlayer?.duel_wins ??
    0;

  const draws =
    currentPlayer?.duel_draws ??
    0;

  const losses =
    currentPlayer?.duel_losses ??
    0;


  /*
   * =========================================================
   * PAYMENT
   * =========================================================
   */

  const numericCredits =
    Math.max(
      0,
      Number(credits ?? 0)
    );

  const hasEntryLives =
    duelLives >=
    DUEL_ENTRY_LIVES;

  /*
   * Client yalnızca kullanıcıya uygun giriş yolunu gösterir.
   * Asıl tüketim create_duel RPC içinde server-authoritative olmalıdır:
   * 3+ can varsa tam 3 can, 0/1/2 can varsa canlar korunur ve 9 kredi.
   */
  const canStart =
    hasEntryLives ||
    numericCredits >=
      DUEL_CREDIT_COST;

  /*
   * =========================================================
   * REWARDED AD
   * =========================================================
   */

  const adAvailable =
    duelLives < MAX_LIVES &&
    Boolean(ANDROID_REWARDED_AD_ID);

  /*
   * Server tarafında reklam oturumu oluştur.
   */
  const startRewardedAdSession =
    useCallback(async () => {
      if (
        !user ||
        duelLives >= MAX_LIVES ||
        adStartingRef.current
      ) {
        return null;
      }

      adStartingRef.current =
        true;

      setAdLoading(true);

      try {
        const {
          data,
          error,
        } =
          await supabase.rpc(
            "start_duel_rewarded_ad_v2"
          );

        if (error) {
          throw error;
        }

        const result =
          firstRow<RewardedAdSession>(
            data
          );

        const sessionId =
          result?.session_id ??
          null;
        const ssvToken =
          result?.ssv_token ??
          null;

        if (!sessionId || !ssvToken) {
          throw new Error(
            "Reklam doğrulama oturumu oluşturulamadı."
          );
        }

        adSessionRef.current =
          sessionId;

        return {
          sessionId,
          ssvToken,
        };
      } catch (errorValue: unknown) {
      const error = getErrorDetails(errorValue);
        console.error(
          "Ödüllü reklam oturumu başlatılamadı:",
          error
        );

        toast({
          message:
            error?.message ??
            "Reklam başlatılamadı.",
          variant: "error",
        });

        return null;
      } finally {
        adStartingRef.current =
          false;

        setAdLoading(false);
      }
    }, [
      duelLives,
      toast,
      user,
    ]);

  /*
   * =========================================================
   * WAIT FOR SERVER-SIDE VERIFICATION
   * =========================================================
   *
   * Client callback ödül vermek için yetkili değildir. Google AdMob SSV
   * callback'i doğrulandıktan sonra service-role RPC session'ı completed
   * durumuna geçirir. Client yalnız kendi session durumunu gözlemler.
   */
  const waitForRewardedAdVerification =
    useCallback(
      async (
        sessionId: string
      ): Promise<number | null> => {
        if (!user || !sessionId) {
          return null;
        }

        const maxAttempts = 12;

        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          const { data, error } =
            await supabase
              .from("rewarded_ad_sessions")
              .select("status,granted_amount")
              .eq("id", sessionId)
              .maybeSingle();

          if (error) {
            throw error;
          }

          const status =
            String(data?.status || "").trim();

          if (status === "completed") {
            const grantedReward = Math.max(
              0,
              Math.floor(
                Number(
                  data?.granted_amount ??
                    0
                )
              )
            );

            await loadDuelLives(
              user.id
            );
            adSessionRef.current =
              null;

            return Number.isFinite(
              grantedReward
            )
              ? grantedReward
              : 0;
          }

          if (
            status === "expired" ||
            status === "cancelled"
          ) {
            throw new Error(
              "Reklam doğrulama oturumu artık geçerli değil."
            );
          }

          await new Promise((resolve) =>
            setTimeout(resolve, 1000)
          );
        }

        await loadDuelLives(user.id);
        return null;
      },
      [loadDuelLives, user]
    );

  /*
   * =========================================================
   * WATCH AD
   * =========================================================
   */

  const handleWatchAd =
    useCallback(async () => {
      if (!user) {
        router.push("/sign-in");
        return;
      }

      if (
        !adAvailable ||
        adLoading ||
        adStartingRef.current
      ) {
        return;
      }

      if (
        !Capacitor.isNativePlatform() ||
        Capacitor.getPlatform() !== "android"
      ) {
        toast({
          message:
            "Ödüllü reklam şu anda yalnızca Android uygulamasında kullanılabilir.",
          variant: "info",
        });
        return;
      }

      const adSession =
        await startRewardedAdSession();

      if (!adSession) {
        return;
      }

      setAdLoading(true);

      try {
        await AdMob.initialize();

        let consentInfo =
          await AdMob.requestConsentInfo();

        if (
          consentInfo.isConsentFormAvailable &&
          consentInfo.status ===
            AdmobConsentStatus.REQUIRED
        ) {
          consentInfo =
            await AdMob.showConsentForm();
        }

        if (!consentInfo.canRequestAds) {
          throw new Error(
            "Reklam gösterimi için gizlilik tercihleri tamamlanamadı."
          );
        }

        const options: RewardAdOptions = {
          adId: ANDROID_REWARDED_AD_ID,
          isTesting: ANDROID_REWARDED_IS_TESTING,
          ssv: {
            userId: user.id,
            customData:
              adSession.ssvToken,
          },
        };

        await clearRewardedAdListeners();

        await AdMob.prepareRewardVideoAd(
          options
        );

        try {
          let rewardEventObserved =
            false;

          let resolveAdLifecycle:
            (() => void) | null =
            null;

          let rejectAdLifecycle:
            ((error: Error) => void) | null =
            null;

          const adLifecyclePromise =
            new Promise<void>(
              (resolve, reject) => {
                resolveAdLifecycle =
                  resolve;
                rejectAdLifecycle =
                  reject;
              }
            );

          rewardedAdListenerHandlesRef.current.push(
            await AdMob.addListener(
              RewardAdPluginEvents.Showed,
              () => {
                console.debug(
                  "Rewarded AdMob lifecycle: showed"
                );
              }
            )
          );

          rewardedAdListenerHandlesRef.current.push(
            await AdMob.addListener(
              RewardAdPluginEvents.Rewarded,
              () => {
                rewardEventObserved =
                  true;

                console.debug(
                  "Rewarded AdMob lifecycle: rewarded"
                );
              }
            )
          );

          rewardedAdListenerHandlesRef.current.push(
            await AdMob.addListener(
              RewardAdPluginEvents.Dismissed,
              () => {
                console.debug(
                  "Rewarded AdMob lifecycle: dismissed",
                  {
                    rewardEventObserved,
                  }
                );

                resolveAdLifecycle?.();
              }
            )
          );

          rewardedAdListenerHandlesRef.current.push(
            await AdMob.addListener(
              RewardAdPluginEvents.FailedToShow,
              (error) => {
                console.error(
                  "Rewarded AdMob lifecycle: failed_to_show",
                  error
                );

                rejectAdLifecycle?.(
                  new Error(
                    "Reklam gösterilemedi."
                  )
                );
              }
            )
          );

          const showPromise =
            AdMob.showRewardVideoAd();

          void showPromise.catch(
            (error: unknown) => {
              rejectAdLifecycle?.(
                error instanceof Error
                  ? error
                  : new Error(
                      "Reklam gösterilemedi."
                    )
              );
            }
          );

          await adLifecyclePromise;
        } finally {
          await clearRewardedAdListeners();
        }

        if (ANDROID_REWARDED_IS_TESTING) {
          toast({
            message:
              "Test reklamlarında AdMob SSV callback göndermez; sunucu ödülü verilmez.",
            variant: "warning",
          });
          return;
        }

        const grantedReward =
          await waitForRewardedAdVerification(
            adSession.sessionId
          );

        if (grantedReward === null) {
          toast({
            message:
              "Reklam izlendi. Ödül sunucu tarafından doğrulanıyor; kısa süre içinde hesabına yansıyacak.",
            variant: "info",
          });
        } else {
          toast({
            message:
              grantedReward > 0
                ? `+${grantedReward} can kazandın!`
                : "Reklam ödülü doğrulandı.",
            variant: "success",
          });
        }
      } catch (errorValue: unknown) {
      const error = getErrorDetails(errorValue);
        console.error(
          "Rewarded AdMob hatası:",
          error
        );

        toast({
          message:
            error?.message ??
            "Reklam gösterilemedi.",
          variant: "error",
        });
      } finally {
        setAdLoading(false);
      }
    }, [
      adAvailable,
      adLoading,
      clearRewardedAdListeners,
      router,
      startRewardedAdSession,
      toast,
      user,
      waitForRewardedAdVerification,
    ]);

  /*
   * =========================================================
   * START DUEL
   * =========================================================
   */

  const handleStartMatchmaking =
    useCallback(async () => {
      if (
        creatingRef.current
      ) {
        return;
      }

      if (!user) {
        router.push(
          "/sign-in"
        );

        return;
      }

      if (loadingLives) {
        return;
      }

      /*
       * Client ön kontrol.
       * Asıl ödeme create_duel RPC'de.
       */
      if (!canStart) {
        toast({
          message: `Düello başlatmak için en az ${DUEL_ENTRY_LIVES} can veya ${DUEL_CREDIT_COST} kredi gerekiyor.`,
          variant: "warning",
        });

        return;
      }

      creatingRef.current =
        true;

      setCreating(true);

      let navigationStarted =
        false;

      try {
        const {
          data,
          error,
        } =
          await supabase.rpc(
            "create_duel",
            {
              p_total_questions:
                TOTAL_QUESTIONS,
            }
          );

        if (error) {
          throw error;
        }

        const createdDuel =
          firstRow<CreatedDuel>(
            data
          );

        if (
          !createdDuel?.duel_id
        ) {
          throw new Error(
            "Düello oluşturuldu ancak düello ID'si alınamadı."
          );
        }

        /*
         * KRİTİK GEÇİŞ:
         * Düello oluşturulduktan sonra kullanıcıyı bekletmeden
         * doğrudan aktif düello rotasına geçir.
         *
         * Önceki akışta loadDuelLives() ve refreshCredits()
         * navigation'dan önce await edildiği için lobby ekranda
         * gereksiz süre kalıyor ve geçiş hatalı/yavaş hissediyordu.
         */
        if (
          typeof createdDuel.remaining_lives ===
            "number" &&
          Number.isFinite(
            createdDuel.remaining_lives
          )
        ) {
          setDuelLives(
            clampLives(
              createdDuel.remaining_lives
            )
          );
        }

        navigationStarted =
          true;

        router.push(
          `/duello/${createdDuel.duel_id}`
        );

        /*
         * Kredi bakiyesi navigation'ı BLOKLAMAZ.
         * Context arka planda güncellenir.
         */
        void refreshCredits().catch(
          (creditError) => {
            console.error(
              "Düello sonrası kredi bakiyesi yenilenemedi:",
              creditError
            );
          }
        );

        /*
         * Bu component route değişiminde unmount olacağı için
         * burada yeniden can sorgusu yapmak gereksizdir.
         * Lobby'ye geri dönüldüğünde can bilgisi zaten tekrar yüklenir.
         */
        return;
      } catch (errorValue: unknown) {
      const error = getErrorDetails(errorValue);
        console.error(
          "Düello başlatma hatası:",
          error
        );

        toast({
          message:
            error?.message ??
            "Düello başlatılırken bir hata oluştu.",
          variant: "error",
        });
      } finally {
        /*
         * Navigation başladıysa loading/creating durumunu burada
         * kapatma. Böylece yeni route mount olana kadar lobby CTA'sı
         * yeniden aktifleşip kısa süreli görsel sıçrama oluşturmaz.
         */
        if (!navigationStarted) {
          creatingRef.current =
            false;

          setCreating(false);
        }
      }
    }, [
      canStart,
      loadingLives,
      refreshCredits,
      router,
      toast,
      user,
    ]);

  /*
   * =========================================================
   * AUTH LOADING
   * =========================================================
   */

  if (authLoading) {
    return null;
  }

  /*
   * =========================================================
   * GUEST
   * =========================================================
   */

  if (!user) {
    return (
      <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)]">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-500 transition hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
          >
            <ArrowLeft size={16} />
            Platforma Dön
          </Link>

          <section className="relative mt-8 overflow-hidden rounded-[24px] border border-[var(--ts-border)] bg-[var(--ts-surface)] shadow-[var(--ts-shadow)]">
            <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[var(--ts-brand-soft)] blur-3xl" />
            <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-[#159A9C]/[0.06] blur-3xl" />

            <div className="relative px-6 py-16 text-center sm:px-10 sm:py-24">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--ts-brand)]/20 bg-[var(--ts-brand-soft)] text-[var(--ts-brand)]">
                <Swords size={34} />
              </div>

              <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--ts-brand)]">
                Düello Arenası
              </p>

              <h1 className="mx-auto mt-3 max-w-3xl text-3xl font-extrabold tracking-[-0.04em] text-[var(--ts-text)] sm:text-5xl">
                Bilgini göster.
                <br />
                <span className="text-[var(--ts-brand)]">
                  Zirveye yüksel.
                </span>
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-[var(--ts-text-secondary)] sm:text-base">
                Gerçek oyuncularla yarış,
                skorunu yükselt ve
                sıralamadaki yerini ileri
                taşı.
              </p>

              <Link
                href="/sign-in"
                className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--ts-brand)] px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[var(--ts-brand-pressed)]"
              >
                Arenaya Katıl
                <ChevronRight size={17} />
              </Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  /*
   * =========================================================
   * MAIN PAGE
   * =========================================================
   */

  return (
    <div className="relative mx-auto w-full max-w-5xl pb-4 text-[var(--ts-text)]">
      {/* =========================================================
          RESPONSIVE DUEL LOBBY
          ========================================================= */}
      <DuelLobby
        duelLives={duelLives}
        loadingLives={loadingLives}
        credits={numericCredits}
        currentRating={currentRating}
        currentRank={currentRank}
        currentLeague={currentLeague}
        wins={wins}
        draws={draws}
        losses={losses}
        creating={creating}
        canStart={canStart}
        adAvailable={adAvailable}
        adLoading={adLoading}
        onStartMatchmaking={handleStartMatchmaking}
        onWatchAd={handleWatchAd}
      />
    </div>
  );
}