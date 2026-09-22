"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";

type ExamType = "DKAB" | "DHBT" | "MBSTS";

type ProfileRow = {
  target_score: number | string | null;
  exam_type: string | null;
};

type SessionRow = {
  id: string;
  net_score: number | string | null;
  completed_at: string | null;
};

function toNumber(
  value: number | string | null | undefined
) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeExamType(
  value: string | null | undefined
): ExamType {
  const exam = String(value ?? "")
    .trim()
    .toUpperCase();

  if (
    exam === "DKAB" ||
    exam === "DHBT" ||
    exam === "MBSTS"
  ) {
    return exam;
  }

  return "DHBT";
}

function getExamDisplayName(examType: ExamType) {
  if (examType === "DKAB") {
    return "DKAB ÖABT";
  }

  return examType;
}

function formatNet(value: number) {
  return value.toFixed(2);
}

function TargetPageSkeleton() {
  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 pb-24 pt-4 sm:px-6">
      <div className="mx-auto w-full max-w-4xl">
        <header className="flex items-start gap-3">
          <div className="h-9 w-9 shrink-0 rounded-full border border-slate-200/70 bg-white dark:border-white/[0.07] dark:bg-[var(--ts-surface)]" />

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="h-6 w-32 rounded-md bg-slate-200/65 dark:bg-white/[0.06]" />
            <div className="mt-2 h-3 w-64 max-w-full rounded bg-slate-200/45 dark:bg-white/[0.04]" />
          </div>
        </header>

        <section className="mt-5">
          <div className="h-4 w-14 rounded bg-slate-200/55 dark:bg-white/[0.05]" />

          <div className="mt-2.5 min-h-[102px] rounded-2xl border border-slate-100/90 bg-white p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            <div className="h-3 w-20 rounded bg-slate-200/55 dark:bg-white/[0.05]" />
            <div className="mt-3 h-7 w-28 rounded bg-slate-200/70 dark:bg-white/[0.07]" />
            <div className="mt-3 h-3 w-40 rounded bg-slate-200/45 dark:bg-white/[0.04]" />
          </div>
        </section>

        <section className="mt-5">
          <div className="h-4 w-28 rounded bg-slate-200/55 dark:bg-white/[0.05]" />

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="min-h-[66px] rounded-2xl border border-slate-100/90 bg-white p-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]"
              >
                <div className="h-3 w-14 rounded bg-slate-200/50 dark:bg-white/[0.04]" />
                <div className="mt-3 h-5 w-12 rounded bg-slate-200/70 dark:bg-white/[0.07]" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

export default function HedefPage() {
  const router = useRouter();

  const {
    user,
    loading: authLoading,
  } = useAuth();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadTargetData() {
      try {
        if (!user?.id) {
          if (!cancelled) {
            setProfile(null);
            setSessions([]);
            setLoading(false);
          }

          return;
        }

        const userId = user.id;

        setLoading(true);

        const {
          data: profileData,
          error: profileError,
        } = await supabase
          .from("profiles")
          .select("target_score, exam_type")
          .eq("id", userId)
          .maybeSingle();

        if (profileError) {
          throw profileError;
        }

        const examType = normalizeExamType(
          profileData?.exam_type
        );

        const {
          data: sessionData,
          error: sessionError,
        } = await supabase
          .from("test_sessions")
          .select(`
            id,
            net_score,
            completed_at
          `)
          .eq("user_id", userId)
          .eq("status", "completed")
          .eq("exam_type", examType)
          .in("session_type", [
            "exam",
            "branch_exam",
          ])
          .order("completed_at", {
            ascending: false,
          });

        if (sessionError) {
          throw sessionError;
        }

        if (!cancelled) {
          setProfile({
            target_score:
              profileData?.target_score === null ||
              profileData?.target_score === undefined
                ? null
                : profileData.target_score,
            exam_type: examType,
          });

          setSessions(
            (sessionData ?? []) as SessionRow[]
          );
        }
      } catch (error) {
        console.error(
          "Hedef takip verileri alınamadı:",
          error
        );

        if (!cancelled) {
          setProfile(null);
          setSessions([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!authLoading) {
      void loadTargetData();
    }

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  const metrics = useMemo(() => {
    const nets = sessions.map((session) =>
      toNumber(session.net_score)
    );

    const latestNet =
      nets.length > 0 ? nets[0] : null;

    const previousNet =
      nets.length > 1 ? nets[1] : null;

    const averageNet =
      nets.length > 0
        ? nets.reduce(
            (sum, value) => sum + value,
            0
          ) / nets.length
        : null;

    const netChange =
      latestNet !== null &&
      previousNet !== null
        ? latestNet - previousNet
        : null;

    return {
      latestNet,
      averageNet,
      netChange,
      completedExamCount: nets.length,
    };
  }, [sessions]);

  const targetScore =
    profile?.target_score !== null &&
    profile?.target_score !== undefined
      ? toNumber(profile.target_score)
      : null;

  const examType = normalizeExamType(
    profile?.exam_type
  );

  const examDisplayName =
    getExamDisplayName(examType);

  const handleBack = () => {
    if (
      typeof window !== "undefined" &&
      window.history.length > 1
    ) {
      router.back();
      return;
    }

    router.push("/panel/gelisim");
  };

  if (loading || authLoading) {
    return <TargetPageSkeleton />;
  }

  if (!user) {
    return null;
  }

  const netChangeLabel =
    metrics.netChange === null
      ? "—"
      : metrics.netChange > 0
        ? `↑ +${formatNet(
            metrics.netChange
          )}`
        : metrics.netChange < 0
          ? `↓ ${formatNet(
              metrics.netChange
            )}`
          : "— Değişmedi";

  const netChangeClass =
    metrics.netChange === null
      ? "border-slate-200/70 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-400"
      : metrics.netChange > 0
        ? "border-emerald-200/60 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
        : metrics.netChange < 0
          ? "border-amber-200/60 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300"
          : "border-slate-200/70 bg-slate-50 text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300";

  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 pb-24 pt-4 sm:px-6">
      <div className="mx-auto w-full max-w-4xl">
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
              Hedef Takibi
            </h1>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              Hedefini ve deneme performansını birlikte takip et.
            </p>
          </div>
        </header>

        <section className="mt-5">
          <h2 className="px-0.5 text-[12px] font-bold uppercase tracking-[0.11em] text-slate-600 dark:text-slate-400">
            Hedefin
          </h2>

          <div className="mt-2.5 min-h-[102px] rounded-2xl border border-slate-100/90 bg-white p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            {targetScore !== null ? (
              <>
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
                  Hedef Puanın
                </div>

                <div className="mt-2 text-[28px] font-extrabold leading-none tracking-[-0.035em] text-[var(--ts-brand)]">
                  {targetScore.toFixed(2)} Puan
                </div>

                <div className="mt-3 text-[12px] font-medium leading-4 text-slate-500 dark:text-slate-400">
                  {examDisplayName}
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  {metrics.completedExamCount} deneme tamamlandı
                </div>
              </>
            ) : (
              <>
                <div className="text-[15px] font-bold text-[var(--ts-text)]">
                  Hedef Puan Belirlenmedi
                </div>

                <p className="mt-2 max-w-xl text-[12px] leading-5 text-[var(--ts-text-secondary)]">
                  Hedef puanın belirlendiğinde deneme netlerinle birlikte
                  burada takip edebilirsin.
                </p>

                <div className="mt-3 text-[12px] font-medium text-slate-500 dark:text-slate-400">
                  {examDisplayName}
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  {metrics.completedExamCount} deneme tamamlandı
                </div>
              </>
            )}
          </div>
        </section>

        <section className="mt-5">
          <h2 className="px-0.5 text-[12px] font-bold uppercase tracking-[0.11em] text-slate-600 dark:text-slate-400">
            Deneme Performansı
          </h2>

          <div
            className="mt-2.5 grid grid-cols-3 gap-2"
            aria-label="Deneme performansı özeti"
          >
            <div className="min-h-[66px] rounded-2xl border border-slate-100/90 bg-white p-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
              <div className="text-[10px] font-medium leading-4 text-slate-400 dark:text-slate-500">
                Son Net
              </div>

              <div className="mt-1.5 text-[17px] font-extrabold leading-none tracking-[-0.03em] text-[var(--ts-brand)]">
                {metrics.latestNet === null
                  ? "—"
                  : formatNet(
                      metrics.latestNet
                    )}
              </div>
            </div>

            <div className="min-h-[66px] rounded-2xl border border-slate-100/90 bg-white p-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
              <div className="text-[10px] font-medium leading-4 text-slate-400 dark:text-slate-500">
                Ortalama
              </div>

              <div className="mt-1.5 text-[17px] font-extrabold leading-none tracking-[-0.03em] text-[var(--ts-brand)]">
                {metrics.averageNet === null
                  ? "—"
                  : formatNet(
                      metrics.averageNet
                    )}
              </div>
            </div>

            <div className="min-h-[66px] rounded-2xl border border-slate-100/90 bg-white p-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
              <div className="text-[10px] font-medium leading-4 text-slate-400 dark:text-slate-500">
                Son Değişim
              </div>

              <div className="mt-1.5">
                <span
                  className={[
                    "inline-flex min-h-6 items-center rounded-lg border px-1.5 text-[10px] font-bold leading-none",
                    netChangeClass,
                  ].join(" ")}
                >
                  {netChangeLabel}
                </span>
              </div>
            </div>
          </div>

          <p className="mt-2 px-1 text-center text-[11px] leading-4 text-slate-400 dark:text-slate-500">
            Puan hedefi ile deneme net performansı ayrı ölçülür.
          </p>
        </section>
      </div>
    </main>
  );
}
