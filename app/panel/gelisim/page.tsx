"use client";

import React, {
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Target,
  TrendingUp,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

type ExamType =
  | "DKAB"
  | "DHBT"
  | "MBSTS";

type CompletedSession = {
  id: string;
  session_type: string;
  net_score:
    | number
    | string
    | null;
  correct_count: number | null;
  wrong_count: number | null;
  empty_count: number | null;
  completed_at: string | null;
};

type StatCard = {
  label: string;
  value: string;
  change: string | null;
  direction:
    | "up"
    | "down"
    | "neutral";
};

function normalizeExamType(
  value:
    | string
    | null
    | undefined
): ExamType {
  const normalized = String(
    value ?? ""
  )
    .trim()
    .toUpperCase();

  if (
    normalized === "DKAB" ||
    normalized === "DHBT" ||
    normalized === "MBSTS"
  ) {
    return normalized;
  }

  return "DHBT";
}

function toNumber(
  value:
    | number
    | string
    | null
    | undefined
): number {
  const parsed = Number(
    value ?? 0
  );

  return Number.isFinite(parsed)
    ? parsed
    : 0;
}

function formatNet(
  value: number
): string {
  return value.toFixed(2);
}

function MetricSkeleton() {
  return (
    <div className="min-h-[72px] rounded-2xl border border-slate-100/90 bg-white p-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
      <div className="h-3 w-20 rounded bg-slate-200/70 dark:bg-white/[0.06]" />
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="h-5 w-14 rounded bg-slate-200/75 dark:bg-white/[0.07]" />
        <div className="h-3 w-16 rounded bg-slate-200/55 dark:bg-white/[0.05]" />
      </div>
    </div>
  );
}

export default function GelisimPage() {
  const router = useRouter();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const [
    sessions,
    setSessions,
  ] =
    useState<
      CompletedSession[]
    >([]);

  const [
    loading,
    setLoading,
  ] = useState(true);
  const [failed, setFailed] = useState(false);

  const activeExamType =
    normalizeExamType(
      profile?.exam_type
    );

  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      try {
        if (authLoading) {
          return;
        }

        if (!user?.id) {
          if (!cancelled) {
            setSessions([]);
            setFailed(false);
            setLoading(false);
          }

          return;
        }

        setLoading(true);
        setFailed(false);

        const {
          data,
          error,
        } = await supabase
          .from("test_sessions")
          .select(`
            id,
            session_type,
            net_score,
            correct_count,
            wrong_count,
            empty_count,
            completed_at
          `)
          .eq(
            "user_id",
            user.id
          )
          .eq(
            "exam_type",
            activeExamType
          )
          .eq(
            "status",
            "completed"
          )
          .in(
            "session_type",
            [
              "exam",
              "branch_exam",
            ]
          )
          .order(
            "completed_at",
            {
              ascending: false,
            }
          );

        if (error) {
          console.error(
            "Gelişim istatistikleri alınamadı:",
            error
          );

          if (!cancelled) {
            setSessions([]);
            setFailed(true);
          }

          return;
        }

        if (!cancelled) {
          setSessions(
            (data ??
              []) as CompletedSession[]
          );
        }
      } catch (error) {
        console.error(
          "Gelişim sayfası yükleme hatası:",
          error
        );

        if (!cancelled) {
          setSessions([]);
          setFailed(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadStats();

    return () => {
      cancelled = true;
    };
  }, [
    user,
    profile?.exam_type,
    authLoading,
    activeExamType,
  ]);

  const stats =
    useMemo<
      StatCard[]
    >(() => {
      const completedCount =
        sessions.length;

      if (
        completedCount === 0
      ) {
        return [
          {
            label:
              "Son Deneme Neti",
            value: "—",
            change: null,
            direction:
              "neutral",
          },
          {
            label:
              "Ortalama Net",
            value: "—",
            change: null,
            direction:
              "neutral",
          },
          {
            label:
              "Çözülen Deneme",
            value: "0",
            change: null,
            direction:
              "neutral",
          },
          {
            label:
              "Başarı Yüzdesi",
            value: "—",
            change: null,
            direction:
              "neutral",
          },
        ];
      }

      const nets =
        sessions.map(
          (session) =>
            toNumber(
              session.net_score
            )
        );

      const latestNet =
        nets[0] ?? 0;

      const previousNet =
        nets[1];

      const averageNet =
        nets.reduce(
          (sum, value) =>
            sum + value,
          0
        ) / completedCount;

      const totalCorrect =
        sessions.reduce(
          (
            sum,
            session
          ) =>
            sum +
            toNumber(
              session.correct_count
            ),
          0
        );

      const totalWrong =
        sessions.reduce(
          (
            sum,
            session
          ) =>
            sum +
            toNumber(
              session.wrong_count
            ),
          0
        );

      const totalEmpty =
        sessions.reduce(
          (
            sum,
            session
          ) =>
            sum +
            toNumber(
              session.empty_count
            ),
          0
        );

      const totalQuestions =
        totalCorrect +
        totalWrong +
        totalEmpty;

      const successRate =
        totalQuestions > 0
          ? (totalCorrect /
              totalQuestions) *
            100
          : 0;

      let latestChange:
        | string
        | null = null;

      let latestDirection:
        | "up"
        | "down"
        | "neutral" =
        "neutral";

      if (
        typeof previousNet ===
        "number"
      ) {
        const delta =
          latestNet -
          previousNet;

        if (delta > 0) {
          latestChange =
            `+${formatNet(
              delta
            )}`;

          latestDirection =
            "up";
        } else if (
          delta < 0
        ) {
          latestChange =
            formatNet(delta);

          latestDirection =
            "down";
        } else {
          latestChange =
            "Değişmedi";
        }
      }

      return [
        {
          label:
            "Son Deneme Neti",
          value:
            formatNet(
              latestNet
            ),
          change:
            latestChange,
          direction:
            latestDirection,
        },
        {
          label:
            "Ortalama Net",
          value:
            formatNet(
              averageNet
            ),
          change:
            `${completedCount} deneme ortalaması`,
          direction:
            "neutral",
        },
        {
          label:
            "Çözülen Deneme",
          value:
            String(
              completedCount
            ),
          change:
            "Tamamlanan toplam",
          direction:
            "neutral",
        },
        {
          label:
            "Başarı Yüzdesi",
          value:
            `%${Math.round(
              successRate
            )}`,
          change:
            `${totalCorrect} doğru`,
          direction:
            "neutral",
        },
      ];
    }, [sessions]);

  const analysisSections = [
    {
      title:
        "Branş Analizi",
      desc:
        "Ders bazında doğru, yanlış ve net dökümü",
      href:
        "/panel/gelisim/analiz/branslar",
      icon: BarChart3,
      iconColors: "bg-[#E3F3FA] text-[#207AA5] dark:bg-[#1C4059] dark:text-[#75D4F3]",
    },
    {
      title:
        "Net Gelişimi",
      desc:
        "Zaman içindeki net değişimini ve başarı eğrini gör",
      href:
        "/panel/gelisim/performans",
      icon: TrendingUp,
      iconColors: "bg-[#E2F6F1] text-[#16877E] dark:bg-[#173D40] dark:text-[#69DED2]",
    },
    {
      title:
        "Sınav Sonuçları",
      desc:
        "Tamamlanan deneme ve test sonuçlarını incele",
      href:
        "/panel/gelisim/sonuclar",
      icon: ClipboardCheck,
      iconColors: "bg-[#E9F0FF] text-[#3673C5] dark:bg-[#203B61] dark:text-[#8FB9FF]",
    },
  ];

  const focusSections = [
    {
      title:
        "Zayıf Branşlar",
      desc:
        "En çok zorlandığın branş ve gelişim alanlarını gör",
      href:
        "/panel/gelisim/zayif-branslar",
      icon: Target,
      iconColors: "bg-[#E2F6F1] text-[#16877E] dark:bg-[#164047] dark:text-[#66DDD3]",
    },
    {
      title:
        "Hedef Takibi",
      desc:
        "Hedeflediğin puana giden çalışma rotanı takip et",
      href:
        "/panel/gelisim/hedef",
      icon: Compass,
      iconColors: "bg-[#E4EFFA] text-[#2775A8] dark:bg-[#224368] dark:text-[#91C5FF]",
    },
  ];

  const isStatsLoading =
    loading || authLoading;

  const handleBack = () => {
    if (
      typeof window !== "undefined" &&
      window.history.length > 1
    ) {
      router.back();
      return;
    }

    router.push("/panel");
  };

  return (
    <div className="mx-auto w-full max-w-5xl">
      {/* Header */}
      <header className="flex items-start gap-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Geri"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/[0.08] dark:bg-[var(--ts-surface)] dark:text-slate-300"
        >
          <ArrowLeft
            size={18}
            strokeWidth={1.9}
          />
        </button>

        <div className="min-w-0 pt-0.5">
          <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
            Gelişim
          </h1>

          <p className="mt-1 text-sm leading-6 text-[var(--ts-text-secondary)]">
            İlerlemeni gör, güçlü ve gelişime açık alanlarını takip et.
          </p>
        </div>
      </header>

      {/* Metrics */}
      <section
        className="mt-5"
        aria-label="Gelişim özeti"
      >
        {failed ? (
          <div role="alert" className="mb-4 border-y border-[var(--ts-border)] py-4">
            <p className="text-sm font-bold text-[var(--ts-text)]">
              Gelişim özeti yüklenemedi
            </p>
            <p className="mt-1 text-sm leading-6 text-[var(--ts-text-secondary)]">
              Sonuçlarınız şu anda alınamadı. Mevcut kayıtlarınız değişmedi;
              bağlantınızı kontrol edip sayfayı yenileyin.
            </p>
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-2.5">
          {isStatsLoading
            ? [0, 1, 2, 3].map(
                (item) => (
                  <MetricSkeleton
                    key={
                      item
                    }
                  />
                )
              )
            : stats.map(
                (stat) => {
                  const DirectionIcon =
                    stat.direction ===
                    "up"
                      ? ArrowUpRight
                      : stat.direction ===
                          "down"
                        ? ArrowDownRight
                        : null;

                  const changeClass =
                    stat.direction ===
                    "up"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : stat.direction ===
                          "down"
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-slate-600 dark:text-[#ADBED1]";

                  return (
                    <div
                      key={
                        stat.label
                      }
                      className="min-h-[72px] rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-[#304157] dark:bg-[#152131]"
                    >
                      <div className="text-sm font-medium leading-5 text-slate-600 dark:text-[#ADBED1]">
                        {
                          stat.label
                        }
                      </div>

                      <div className="mt-2 flex items-end justify-between gap-2">
                        <span className="min-w-0 text-[20px] font-extrabold leading-none tracking-[-0.03em] text-[#2464D8] dark:text-[#91BDFF]">
                          {
                            stat.value
                          }
                        </span>

                        {stat.change ? (
                          <span
                            className={[
                              "flex min-w-0 items-center justify-end gap-0.5 text-right text-xs font-semibold leading-4",
                              changeClass,
                            ].join(
                              " "
                            )}
                          >
                            {DirectionIcon ? (
                              <DirectionIcon
                                className="h-3.5 w-3.5 shrink-0"
                                strokeWidth={
                                  2
                                }
                              />
                            ) : null}

                            <span className="line-clamp-2">
                              {
                                stat.change
                              }
                            </span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                }
              )}
        </div>
      </section>

      {/* Analysis */}
      <section className="mt-6">
        <h2 className="px-0.5 text-[12px] font-bold uppercase tracking-[0.11em] text-slate-600 dark:text-slate-400">
          Analiz &amp; Raporlar
        </h2>

        <div className="mt-2.5 space-y-2.5">
          {analysisSections.map(
            (section) => {
              const Icon =
                section.icon;

              return (
                <Link
                  key={
                    section.href
                  }
                  href={
                    section.href
                  }
                  className="group flex min-h-[68px] items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:border-[var(--ts-brand)]/15 dark:border-[#304157] dark:bg-[#152131] dark:hover:bg-[#1B2B40]"
                >
                  <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full ${section.iconColors}`}>
                    <Icon
                      size={
                        20
                      }
                      strokeWidth={
                        1.8
                      }
                      aria-hidden="true"
                    />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold leading-tight text-slate-900 dark:text-[#F3F7FD]">
                      {
                        section.title
                      }
                    </span>

                    <span className="mt-1 block truncate text-[12px] leading-4 text-slate-600 dark:text-[#B6C6D8]">
                      {
                        section.desc
                      }
                    </span>
                  </span>

                  <ChevronRight
                    size={
                      17
                    }
                    strokeWidth={
                      1.8
                    }
                    className="shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ts-brand)] dark:text-[#86A9C9]"
                    aria-hidden="true"
                  />
                </Link>
              );
            }
          )}
        </div>
      </section>

      {/* Focus */}
      <section className="mt-6">
        <h2 className="px-0.5 text-[12px] font-bold uppercase tracking-[0.11em] text-slate-600 dark:text-slate-400">
          Çalışma Odakları
        </h2>

        <div className="mt-2.5 space-y-2.5">
          {focusSections.map(
            (section) => {
              const Icon =
                section.icon;

              return (
                <Link
                  key={
                    section.href
                  }
                  href={
                    section.href
                  }
                  className="group flex min-h-[68px] items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-colors hover:border-[var(--ts-brand)]/15 dark:border-[#304157] dark:bg-[#152131] dark:hover:bg-[#1B2B40]"
                >
                  <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full ${section.iconColors}`}>
                    <Icon
                      size={
                        20
                      }
                      strokeWidth={
                        1.8
                      }
                      aria-hidden="true"
                    />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold leading-tight text-slate-900 dark:text-[#F3F7FD]">
                      {
                        section.title
                      }
                    </span>

                    <span className="mt-1 block truncate text-[12px] leading-4 text-slate-600 dark:text-[#B6C6D8]">
                      {
                        section.desc
                      }
                    </span>
                  </span>

                  <ChevronRight
                    size={
                      17
                    }
                    strokeWidth={
                      1.8
                    }
                    className="shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ts-brand)] dark:text-[#86A9C9]"
                    aria-hidden="true"
                  />
                </Link>
              );
            }
          )}
        </div>
      </section>
    </div>
  );
}
