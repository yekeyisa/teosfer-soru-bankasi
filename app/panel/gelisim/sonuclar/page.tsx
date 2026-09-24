"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import {
  useRouter,
  useSearchParams,
} from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  FileText,
} from "lucide-react";

import { useAuth } from "@/app/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { canonicalSubjectDisplayName } from "@/lib/exams";

type ExamType = "dkab" | "dhbt" | "mbsts";
type SessionType = "exam" | "branch_exam" | "branch_test";

type SessionRow = {
  id: string;
  exam_test_id: string | null;
  exam_type: string | null;
  session_type: string;
  correct_count: number | null;
  wrong_count: number | null;
  empty_count: number | null;
  net_score: number | string | null;
  time_spent_seconds: number | null;
  started_at: string | null;
  completed_at: string | null;
};

type AttemptRow = {
  user_answer: unknown;
  is_correct: boolean | null;
  questions:
    | {
        subject: string | null;
      }
    | {
        subject: string | null;
      }[]
    | null;
};

type ResultStats = {
  sessionId: string;
  title: string;
  examType: ExamType | null;
  sessionType: SessionType;
  correct: number;
  wrong: number;
  empty: number;
  total: number;
  net: number;
  durationSeconds: number | null;
};

type BranchStat = {
  name: string;
  correct: number;
  wrong: number;
  empty: number;
  total: number;
  successRate: number;
};


function normalizeExamType(
  value: string | null | undefined
): ExamType | null {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();

  if (normalized === "dkab") return "dkab";
  if (normalized === "dhbt") return "dhbt";
  if (normalized === "mbsts") return "mbsts";

  return null;
}

function normalizeSessionType(
  value: string | null | undefined
): SessionType | null {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();

  if (normalized === "exam") return "exam";
  if (normalized === "branch_exam") return "branch_exam";
  if (normalized === "branch_test") return "branch_test";

  return null;
}

function formatExamLabel(examType: ExamType | null) {
  if (examType === "dkab") return "DKAB ÖABT";
  if (examType === "dhbt") return "DHBT";
  if (examType === "mbsts") return "MBSTS";
  return "Sınav";
}

function formatSessionTypeLabel(sessionType: SessionType) {
  if (sessionType === "exam") return "Genel Deneme";
  if (sessionType === "branch_exam") return "Branş Denemesi";
  return "Branş Testi";
}


function toFiniteNumber(
  value: number | string | null | undefined
) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function resolveDurationSeconds(session: SessionRow) {
  const explicit = Number(session.time_spent_seconds ?? 0);

  if (Number.isFinite(explicit) && explicit > 0) {
    return Math.floor(explicit);
  }

  if (!session.started_at || !session.completed_at) {
    return null;
  }

  const startedAt = new Date(session.started_at).getTime();
  const completedAt = new Date(session.completed_at).getTime();

  if (
    !Number.isFinite(startedAt) ||
    !Number.isFinite(completedAt) ||
    completedAt <= startedAt
  ) {
    return null;
  }

  return Math.floor((completedAt - startedAt) / 1000);
}

function formatDuration(totalSeconds: number | null) {
  if (
    totalSeconds === null ||
    !Number.isFinite(totalSeconds) ||
    totalSeconds <= 0
  ) {
    return "—";
  }

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);

  if (hours > 0) {
    return [
      String(hours).padStart(2, "0"),
      String(minutes).padStart(2, "0"),
      String(seconds).padStart(2, "0"),
    ].join(":");
  }

  return [
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0"),
  ].join(":");
}

function getPerformanceTone(successRate: number) {
  if (successRate >= 70) {
    return {
      text: "text-emerald-700 dark:text-emerald-300",
      bar: "bg-emerald-500",
      badge:
        "border-emerald-200/60 bg-emerald-50 text-emerald-700 dark:border-[#25685F] dark:bg-[#173D40] dark:text-emerald-300",
    };
  }

  if (successRate >= 40) {
    return {
      text: "text-[var(--ts-brand)]",
      bar: "bg-sky-500",
      badge:
        "border-sky-200/60 bg-sky-50 text-[var(--ts-brand)] dark:border-[#355270] dark:bg-[#203B61] dark:text-[#8FB9FF]",
    };
  }

  return {
    text: "text-amber-800 dark:text-amber-300",
    bar: "bg-amber-500/80",
    badge:
      "border-amber-200/60 bg-amber-50 text-amber-800 dark:border-[#796044] dark:bg-[#3C3027] dark:text-amber-300",
  };
}

function ResultSkeleton() {
  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 pb-24 pt-4 sm:px-6">
      <div className="mx-auto w-full max-w-4xl">
        <header className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-full border border-slate-200/70 bg-white dark:border-[#304157] dark:bg-[#152131]" />

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="h-6 w-28 rounded-md bg-slate-200/70 dark:bg-[#304157]" />
            <div className="mt-2 h-3 w-52 max-w-full rounded bg-slate-200/50 dark:bg-[#304157]" />
          </div>
        </header>

        <div className="mt-5 rounded-2xl border border-slate-100/90 bg-white dark:border-[#304157] dark:bg-[#152131] p-4">
          <div className="grid grid-cols-3 gap-2.5">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-[74px] rounded-xl bg-slate-100 dark:bg-[#1B2B40]"
              />
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="h-[64px] rounded-xl bg-slate-100 dark:bg-[#1B2B40]"
              />
            ))}
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-slate-100/90 bg-white dark:border-[#304157] dark:bg-[#152131] p-4">
          <div className="h-5 w-28 rounded bg-slate-200/60 dark:bg-[#304157]" />
          <div className="mt-4 h-[82px] rounded-xl bg-slate-100 dark:bg-[#1B2B40]" />
        </div>
      </div>
    </main>
  );
}

function SonuclarContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const {
    user,
    profile,
    loading: authLoading,
  } = useAuth();

  const requestedSessionId =
    searchParams.get("session_id")?.trim() || null;

  const activeExamType = useMemo(
    () => normalizeExamType(profile?.exam_type),
    [profile?.exam_type]
  );

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<ResultStats | null>(null);
  const [branches, setBranches] = useState<BranchStat[]>([]);
  const [loadMessage, setLoadMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      return () => {
        cancelled = true;
      };
    }

    if (!user) {
      router.replace("/sign-in");

      return () => {
        cancelled = true;
      };
    }

    const userId = user.id;
    const examTypeForFallback = activeExamType;

    async function loadResult() {
      try {
        setLoading(true);
        setLoadMessage("");
        setStats(null);
        setBranches([]);

        let session: SessionRow | null = null;

        if (requestedSessionId) {
          /*
           * Explicit detail request:
           * ownership + completed status + supported session type
           * are part of the query itself.
           *
           * Active exam filter is intentionally NOT applied here.
           * A historical result must remain viewable even if the user
           * later changes the currently selected exam.
           */
          const { data, error } = await supabase
            .from("test_sessions")
            .select(`
              id,
              exam_test_id,
              exam_type,
              session_type,
              correct_count,
              wrong_count,
              empty_count,
              net_score,
              time_spent_seconds,
              started_at,
              completed_at
            `)
            .eq("id", requestedSessionId)
            .eq("user_id", userId)
            .eq("status", "completed")
            .in("session_type", [
              "exam",
              "branch_exam",
              "branch_test",
            ])
            .maybeSingle();

          if (error) {
            throw error;
          }

          session = (data as SessionRow | null) ?? null;
        } else {
          /*
           * Backward-compatible fallback:
           * no session_id => latest completed result for the active exam.
           */
          if (!examTypeForFallback) {
            if (!cancelled) {
              setLoadMessage(
                "Aktif sınav bilgisi bulunamadığı için sonuç yüklenemedi."
              );
            }
            return;
          }

          const { data, error } = await supabase
            .from("test_sessions")
            .select(`
              id,
              exam_test_id,
              exam_type,
              session_type,
              correct_count,
              wrong_count,
              empty_count,
              net_score,
              time_spent_seconds,
              started_at,
              completed_at
            `)
            .eq("user_id", userId)
            .ilike("exam_type", examTypeForFallback)
            .eq("status", "completed")
            .in("session_type", [
              "exam",
              "branch_exam",
              "branch_test",
            ])
            .order("completed_at", {
              ascending: false,
            })
            .limit(1)
            .maybeSingle();

          if (error) {
            throw error;
          }

          session = (data as SessionRow | null) ?? null;
        }

        if (!session) {
          if (!cancelled) {
            setLoadMessage(
              requestedSessionId
                ? "Bu sonuca erişilemiyor."
                : "Henüz tamamlanmış sonuç bulunmuyor."
            );
          }
          return;
        }

        const sessionType = normalizeSessionType(
          session.session_type
        );

        if (!sessionType) {
          if (!cancelled) {
            setLoadMessage("Bu sonuç türü desteklenmiyor.");
          }
          return;
        }

        const sessionExamType = normalizeExamType(
          session.exam_type
        );

        let title = formatSessionTypeLabel(sessionType);

        if (session.exam_test_id) {
          const { data: examTest, error: examTestError } =
            await supabase
              .from("exam_tests")
              .select("title")
              .eq("id", session.exam_test_id)
              .maybeSingle();

          if (examTestError) {
            throw examTestError;
          }

          if (examTest?.title) {
            title = String(examTest.title);
          }
        }

        const correct = Math.max(
          0,
          Number(session.correct_count ?? 0)
        );
        const wrong = Math.max(
          0,
          Number(session.wrong_count ?? 0)
        );
        const empty = Math.max(
          0,
          Number(session.empty_count ?? 0)
        );
        const total = correct + wrong + empty;
        const net = toFiniteNumber(session.net_score);
        const durationSeconds = resolveDurationSeconds(session);

        const { data: attemptsData, error: attemptsError } =
          await supabase
            .from("question_attempts")
            .select(`
              user_answer,
              is_correct,
              questions (
                subject
              )
            `)
            .eq("test_session_id", session.id)
            .eq("user_id", userId);

        if (attemptsError) {
          throw attemptsError;
        }

        const grouped: Record<
          string,
          {
            correct: number;
            wrong: number;
            empty: number;
            total: number;
          }
        > = {};

        for (const attempt of (attemptsData ?? []) as AttemptRow[]) {
          const question = Array.isArray(attempt.questions)
            ? attempt.questions[0]
            : attempt.questions;

          const subject =
            String(question?.subject ?? "").trim() || "Genel";

          if (!grouped[subject]) {
            grouped[subject] = {
              correct: 0,
              wrong: 0,
              empty: 0,
              total: 0,
            };
          }

          grouped[subject].total += 1;

          if (attempt.is_correct === true) {
            grouped[subject].correct += 1;
          } else if (
            attempt.user_answer !== null &&
            attempt.user_answer !== undefined &&
            String(attempt.user_answer).trim() !== ""
          ) {
            grouped[subject].wrong += 1;
          } else {
            grouped[subject].empty += 1;
          }
        }

        const parsedBranches = Object.entries(grouped)
          .map(([name, branch]) => ({
            name,
            correct: branch.correct,
            wrong: branch.wrong,
            empty: branch.empty,
            total: branch.total,
            successRate:
              branch.total > 0
                ? Math.round(
                    (branch.correct / branch.total) * 100
                  )
                : 0,
          }))
          .sort(
            (a, b) =>
              b.total - a.total ||
              a.name.localeCompare(b.name, "tr")
          );

        if (!cancelled) {
          setStats({
            sessionId: session.id,
            title,
            examType: sessionExamType,
            sessionType,
            correct,
            wrong,
            empty,
            total,
            net,
            durationSeconds,
          });
          setBranches(parsedBranches);
        }
      } catch (error) {
        console.error("Sonuç detayı yüklenemedi:", error);

        if (!cancelled) {
          setStats(null);
          setBranches([]);
          setLoadMessage("Sonuç detayı yüklenemedi.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadResult();

    return () => {
      cancelled = true;
    };
  }, [
    user,
    authLoading,
    activeExamType,
    requestedSessionId,
    router,
  ]);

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
    return <ResultSkeleton />;
  }

  if (!user) {
    return null;
  }

  if (!stats) {
    return (
      <main className="min-h-screen bg-[var(--ts-bg)] px-4 pb-24 pt-4 sm:px-6">
        <div className="mx-auto w-full max-w-4xl">
          <header className="flex items-start gap-3">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Geri"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm dark:border-[#304157] dark:bg-[#152131] dark:text-[#DCE9F7] transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25"
            >
              <ArrowLeft size={18} strokeWidth={1.9} />
            </button>

            <div className="min-w-0 pt-0.5">
              <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
                Sonuç Detayı
              </h1>
            </div>
          </header>

          <section className="mt-5 rounded-2xl border border-slate-100/90 bg-white dark:border-[#304157] dark:bg-[#152131] px-5 py-9 text-center shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#EBF3FA] text-[var(--ts-brand)] dark:bg-[#203B61] dark:text-[#8FB9FF]">
              <FileText size={19} strokeWidth={1.8} />
            </div>

            <h2 className="mt-4 text-[16px] font-bold text-[var(--ts-text)]">
              {loadMessage === "Bu sonuca erişilemiyor."
                ? "Bu sonuca erişilemiyor"
                : loadMessage === "Henüz tamamlanmış sonuç bulunmuyor."
                  ? "Henüz tamamlanmış sonuç bulunmuyor"
                  : "Sonuç yüklenemedi"}
            </h2>

            <p className="mx-auto mt-2 max-w-md text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {loadMessage === "Bu sonuca erişilemiyor."
                ? "Bu sonuç hesabına ait olmayabilir veya artık görüntülenemiyor olabilir."
                : loadMessage === "Henüz tamamlanmış sonuç bulunmuyor."
                  ? "Çözdüğün deneme veya branş testlerini tamamladığında detaylı analiz raporun burada görünür."
                  : loadMessage || "Sonucu görüntülemek için tekrar dene."}
            </p>

            {!requestedSessionId ? (
              <Link
                href="/panel/denemeler"
                className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 text-[13px] font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
              >
                Denemelere Git
                <ArrowRight size={15} />
              </Link>
            ) : null}
          </section>
        </div>
      </main>
    );
  }

  const overallSuccess =
    stats.total > 0
      ? Math.round((stats.correct / stats.total) * 100)
      : 0;

  const overallTone = getPerformanceTone(overallSuccess);

  const primaryBackHref =
    stats.sessionType === "branch_test"
      ? "/panel/brans-testleri"
      : "/panel/denemeler";

  const primaryBackLabel =
    stats.sessionType === "branch_test"
      ? "Branş Testlerine Dön"
      : "Denemelere Dön";

  const secondaryHref =
    stats.sessionType === "branch_test"
      ? "/panel/calisma/hata-defteri"
      : "/panel/gelisim/zayif-branslar";

  const secondaryLabel =
    stats.sessionType === "branch_test"
      ? "Yanlışları Tekrar Çöz"
      : "Zayıf Branşları İncele";

  return (
    <main className="min-h-screen bg-[var(--ts-bg)] px-4 pb-24 pt-4 sm:px-6">
      <div className="mx-auto w-full max-w-4xl">
        <header className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Geri"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm dark:border-[#304157] dark:bg-[#152131] dark:text-[#DCE9F7] transition-colors hover:border-[var(--ts-brand)]/25 hover:text-[var(--ts-brand)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25"
          >
            <ArrowLeft size={18} strokeWidth={1.9} />
          </button>

          <div className="min-w-0 pt-0.5">
            <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.035em] text-[var(--ts-text)]">
              Sonuç Detayı
            </h1>

            <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              {stats.title}
              <span className="mx-1.5 text-slate-300">·</span>
              {formatExamLabel(stats.examType)}
            </p>
          </div>
        </header>

        <section className="mt-5 rounded-2xl border border-slate-100/90 bg-white dark:border-[#304157] dark:bg-[#152131] p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-[#B6C6D8]">
              {formatSessionTypeLabel(stats.sessionType)}
            </span>

            <span
              className={[
                "inline-flex items-center rounded-lg border px-2 py-1 text-[11px] font-semibold",
                overallTone.badge,
              ].join(" ")}
            >
              %{overallSuccess} Başarı
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="flex min-h-[74px] flex-col items-center justify-center rounded-xl bg-slate-50 px-2 dark:bg-[#1B2B40] text-center">
              <div className="text-[22px] font-extrabold leading-none text-emerald-600">
                {stats.correct}
              </div>
              <div className="mt-2 text-[11px] font-semibold text-slate-400 dark:text-[#B6C6D8]">
                Doğru
              </div>
            </div>

            <div className="flex min-h-[74px] flex-col items-center justify-center rounded-xl bg-slate-50 px-2 dark:bg-[#1B2B40] text-center">
              <div className="text-[22px] font-extrabold leading-none text-rose-500">
                {stats.wrong}
              </div>
              <div className="mt-2 text-[11px] font-semibold text-slate-400 dark:text-[#B6C6D8]">
                Yanlış
              </div>
            </div>

            <div className="flex min-h-[74px] flex-col items-center justify-center rounded-xl bg-slate-50 px-2 dark:bg-[#1B2B40] text-center">
              <div className="text-[22px] font-extrabold leading-none text-slate-600 dark:text-[#DCE9F7]">
                {stats.empty}
              </div>
              <div className="mt-2 text-[11px] font-semibold text-slate-400 dark:text-[#B6C6D8]">
                Boş
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="flex min-h-[64px] flex-col items-center justify-center rounded-xl border border-slate-100 bg-white dark:border-[#304157] dark:bg-[#1B2B40] px-3 text-center">
              <div className="text-[18px] font-extrabold leading-none text-[var(--ts-brand)] dark:text-[#8FB9FF]">
                {stats.net.toFixed(2)}
              </div>
              <div className="mt-2 text-[11px] font-semibold text-slate-400 dark:text-[#B6C6D8]">
                Net
              </div>
            </div>

            <div className="flex min-h-[64px] flex-col items-center justify-center rounded-xl border border-slate-100 bg-white dark:border-[#304157] dark:bg-[#1B2B40] px-3 text-center">
              <div className="text-[18px] font-extrabold leading-none text-[var(--ts-text)]">
                {formatDuration(stats.durationSeconds)}
              </div>
              <div className="mt-2 text-[11px] font-semibold text-slate-400 dark:text-[#B6C6D8]">
                Süre
              </div>
            </div>
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-slate-100/90 bg-white dark:border-[#304157] dark:bg-[#152131] p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div>
            <h2 className="text-[16px] font-bold text-[var(--ts-text)]">
              Branş Özeti
            </h2>

            <p className="mt-1 text-[13px] leading-5 text-[var(--ts-text-secondary)]">
              Bu oturumdaki branş başarını ve doğru-yanlış dağılımını gör.
            </p>
          </div>

          {branches.length > 0 ? (
            <div className="mt-3 space-y-2.5">
              {branches.map((branch) => {
                const tone = getPerformanceTone(
                  branch.successRate
                );

                return (
                  <article
                    key={branch.name}
                    className="rounded-xl border border-slate-100/90 bg-slate-50/70 dark:border-[#304157] dark:bg-[#1B2B40] p-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="min-w-0 truncate text-[14px] font-bold text-[var(--ts-brand)] dark:text-[#8FB9FF]">
                        {canonicalSubjectDisplayName(branch.name)}
                      </h3>

                      <span
                        className={[
                          "shrink-0 text-[13px] font-bold",
                          tone.text,
                        ].join(" ")}
                      >
                        %{branch.successRate} Başarı
                      </span>
                    </div>

                    <div className="mt-2.5 h-[3.5px] overflow-hidden rounded-full bg-slate-200/70 dark:bg-[#304157]">
                      <div
                        className={[
                          "h-full rounded-full",
                          tone.bar,
                        ].join(" ")}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(0, branch.successRate)
                          )}%`,
                        }}
                      />
                    </div>

                    <p className="mt-2 text-[11px] font-medium text-slate-500 dark:text-[#B6C6D8]">
                      {branch.correct} doğru
                      <span className="mx-1.5 text-slate-300">
                        ·
                      </span>
                      {branch.wrong} yanlış
                      <span className="mx-1.5 text-slate-300">
                        ·
                      </span>
                      {branch.empty} boş
                    </p>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 dark:border-[#304157] dark:bg-[#1B2B40] px-4 py-4 text-[13px] font-medium text-slate-500 dark:text-[#B6C6D8]">
              Bu oturum için branş analizi bulunmuyor.
            </div>
          )}
        </section>

        <section className="mt-5 space-y-2.5">
          <Link
            href={`/panel/denemeler/${stats.sessionId}`}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-4 text-[13px] font-bold text-white transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.99]"
          >
            Soruları ve Çözümleri İncele
            <ArrowRight size={15} />
          </Link>

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href={primaryBackHref}
              className="flex min-h-11 items-center justify-center rounded-xl border border-slate-200/80 bg-white px-3 dark:border-[#304157] dark:bg-[#152131] text-center text-[12px] font-semibold text-slate-600 dark:text-[#B6C6D8] transition hover:border-[var(--ts-brand)]/20 hover:text-[var(--ts-brand)]"
            >
              {primaryBackLabel}
            </Link>

            <Link
              href={secondaryHref}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-sky-100 bg-sky-50 dark:border-[#355270] dark:bg-[#203B61] px-3 text-center text-[12px] font-semibold text-[var(--ts-brand)] dark:text-[#8FB9FF] transition hover:bg-sky-100/70 dark:hover:bg-[#294A70]"
            >
              {secondaryLabel}
              <ArrowRight size={14} />
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function SonuclarPage() {
  return (
    <Suspense fallback={<ResultSkeleton />}>
      <SonuclarContent />
    </Suspense>
  );
}
