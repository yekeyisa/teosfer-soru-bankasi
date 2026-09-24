"use client";

import {
  type FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CircleCheck, CircleMinus, CircleX, Pencil } from "lucide-react";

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
  empty_count: number | null;
  completed_at: string | null;
};

type PerformanceRow = {
  is_correct: boolean | null;
  questions: { subject: string | null } | { subject: string | null }[] | null;
};

type SessionQuestionRow = { session_id: string; question_id: string };
type SessionAttemptRow = { test_session_id: string; question_id: string; user_answer: string | null };

async function getBlankQuestionsBySubject(sessionIds: string[]) {
  const blanks = new Map<string, number>();
  for (let index = 0; index < sessionIds.length; index += 30) {
    const batch = sessionIds.slice(index, index + 30);
    const questions: SessionQuestionRow[] = [];
    const attempts: SessionAttemptRow[] = [];

    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.from("test_session_questions")
        .select("session_id, question_id")
        .in("session_id", batch)
        .order("session_id").order("question_id")
        .range(offset, offset + 499);
      if (error) throw error;
      questions.push(...((data ?? []) as SessionQuestionRow[]));
      if (!data || data.length < 500) break;
    }

    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.from("question_attempts")
        .select("test_session_id, question_id, user_answer")
        .in("test_session_id", batch)
        .order("test_session_id").order("question_id")
        .range(offset, offset + 499);
      if (error) throw error;
      attempts.push(...((data ?? []) as SessionAttemptRow[]));
      if (!data || data.length < 500) break;
    }

    const answered = new Set(attempts
      .filter((row) => String(row.user_answer ?? "").trim().length > 0)
      .map((row) => `${row.test_session_id}:${row.question_id}`));
    const blankIds = questions
      .filter((row) => !answered.has(`${row.session_id}:${row.question_id}`))
      .map((row) => row.question_id);

    for (let i = 0; i < blankIds.length; i += 150) {
      const segment = blankIds.slice(i, i + 150);
      const { data, error } = await supabase.from("questions")
        .select("id, subject")
        .in("id", [...new Set(segment)]);
      if (error) throw error;
      const subjects = new Map((data ?? []).map((row) => [String(row.id), String(row.subject ?? "").trim() || "Diğer"]));
      for (const id of segment) {
        const subject = subjects.get(id) ?? "Diğer";
        blanks.set(subject, (blanks.get(subject) ?? 0) + 1);
      }
    }
  }
  return blanks;
}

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

        <section className="mt-4">
          <div className="h-4 w-14 rounded bg-slate-200/55 dark:bg-white/[0.05]" />

          <div className="mt-2.5 min-h-[102px] rounded-2xl border border-slate-100/90 bg-white p-4 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] dark:border-white/[0.07] dark:bg-[var(--ts-surface)]">
            <div className="h-3 w-20 rounded bg-slate-200/55 dark:bg-white/[0.05]" />
            <div className="mt-3 h-7 w-28 rounded bg-slate-200/70 dark:bg-white/[0.07]" />
            <div className="mt-3 h-3 w-40 rounded bg-slate-200/45 dark:bg-white/[0.04]" />
          </div>
        </section>

        <section className="mt-4">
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
    refreshProfile,
  } = useAuth();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [performance, setPerformance] = useState<PerformanceRow[]>([]);
  const [blankSubjects, setBlankSubjects] = useState<Map<string, number>>(() => new Map());
  const [targetInput, setTargetInput] = useState("");
  const [editingTarget, setEditingTarget] = useState(false);
  const [savingTarget, setSavingTarget] = useState(false);
  const [targetError, setTargetError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadTargetData() {
      try {
        if (!user?.id) {
          if (!cancelled) {
            setProfile(null);
            setSessions([]);
            setPerformance([]);
            setBlankSubjects(new Map());
            setLoading(false);
          }

          return;
        }

        const userId = user.id;

        setLoading(true);
        setLoadError("");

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

        const sessionRows: SessionRow[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase
            .from("test_sessions")
            .select("id, net_score, empty_count, completed_at")
            .eq("user_id", userId)
            .eq("status", "completed")
            .ilike("exam_type", examType)
            .in("session_type", ["exam", "branch_exam"])
            .order("completed_at", { ascending: false })
            .order("id")
            .range(offset, offset + 499);
          if (error) throw error;
          sessionRows.push(...((data ?? []) as SessionRow[]));
          if (!data || data.length < 500) break;
        }

        const blanks = await getBlankQuestionsBySubject(sessionRows.map((row) => row.id));
        if (sessionRows.every((row) => row.empty_count !== null)) {
          const expected = sessionRows.reduce((sum, row) => sum + Number(row.empty_count ?? 0), 0);
          const actual = [...blanks.values()].reduce((sum, count) => sum + count, 0);
          if (actual !== expected) {
            throw new Error("Boş soru kayıtları ile oturum toplamı uyuşmuyor.");
          }
        }

        const performanceRows: PerformanceRow[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase
            .from("user_performance")
            .select("is_correct, questions(subject)")
            .eq("user_id", userId)
            .ilike("exam_type", examType)
            .order("created_at", { ascending: false })
            .range(offset, offset + 499);

          if (error) throw error;
          performanceRows.push(...((data ?? []) as PerformanceRow[]));
          if (!data || data.length < 500) break;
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
            sessionRows
          );
          setPerformance(performanceRows);
          setBlankSubjects(blanks);
          setTargetInput(profileData?.target_score == null ? "" : String(profileData.target_score));
        }
      } catch (error) {
        console.error(
          "Hedef takip verileri alınamadı:",
          error
        );

        if (!cancelled) {
          setProfile(null);
          setSessions([]);
          setPerformance([]);
          setBlankSubjects(new Map());
          setLoadError("Hedef ve çalışma verileri yüklenemedi. Lütfen tekrar dene.");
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

  const subjectStats = useMemo(() => {
    const subjects = new Map<string, { correct: number; wrong: number; blank: number; total: number }>();
    for (const row of performance) {
      if (row.is_correct !== true && row.is_correct !== false) continue;
      const question = Array.isArray(row.questions) ? row.questions[0] : row.questions;
      const name = String(question?.subject ?? "").trim() || "Diğer";
      const current = subjects.get(name) ?? { correct: 0, wrong: 0, blank: 0, total: 0 };
      current.total += 1;
      if (row.is_correct === true) current.correct += 1;
      else if (row.is_correct === false) current.wrong += 1;
      subjects.set(name, current);
    }
    for (const [name, count] of blankSubjects) {
      const current = subjects.get(name) ?? { correct: 0, wrong: 0, blank: 0, total: 0 };
      current.blank += count;
      current.total += count;
      subjects.set(name, current);
    }
    return [...subjects.entries()]
      .map(([name, counts]) => ({ name, ...counts }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "tr"));
  }, [performance, blankSubjects]);

  const answeredCount = subjectStats.reduce((sum, row) => sum + row.total, 0);
  const correctCount = subjectStats.reduce((sum, row) => sum + row.correct, 0);
  const wrongCount = subjectStats.reduce((sum, row) => sum + row.wrong, 0);
  const blankCount = subjectStats.reduce((sum, row) => sum + row.blank, 0);
  const successRate = answeredCount > 0 ? (correctCount / answeredCount) * 100 : null;
  const remaining = successRate === null || targetScore === null ? null : Math.max(0, targetScore - successRate);

  async function saveTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const value = Number(targetInput.replace(",", "."));
    if (!targetInput.trim() || !Number.isFinite(value) || value < 1 || value > 100) {
      setTargetError("1 ile 100 arasında bir hedef gir.");
      return;
    }
    setSavingTarget(true);
    setTargetError("");
    const { error } = await supabase.from("profiles")
      .update({ target_score: value }).eq("id", user.id);
    setSavingTarget(false);
    if (error) {
      setTargetError("Hedef kaydedilemedi. Tekrar dene.");
      return;
    }
    setProfile((current) => current ? { ...current, target_score: value } : current);
    setEditingTarget(false);
    await refreshProfile();
  }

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

          </div>
        </header>

        <section className="mt-5" aria-label="Hedef ve ilerleme">
          <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-[#253247] dark:bg-[#0E1828] sm:px-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-600 dark:text-[#AFC2D9]">Hedefin</h2>
              <button type="button" aria-label={targetScore === null ? "Hedef belirle" : "Hedefi düzenle"} title={targetScore === null ? "Hedef belirle" : "Hedefi düzenle"} onClick={() => { setEditingTarget((value) => !value); setTargetError(""); }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#3679E7] transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58C9B7] dark:border-[#253247] dark:bg-[#1B2B40] dark:text-[#79AAFF] dark:hover:bg-[#23354A]">
                <Pencil size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-0.5 flex items-end justify-between gap-4">
              <div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-[#8EA2BD]">Başarı</div>
                <strong className="mt-0.5 block text-[25px] font-extrabold leading-none tracking-tight tabular-nums text-[#3679E7] dark:text-[#79AAFF]">
                  {successRate === null ? "—" : `%${successRate.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`}
                </strong>
              </div>
              <div className="pb-0.5 text-right">
                <div className="text-[10px] text-slate-500 dark:text-[#8EA2BD]">Hedef</div>
                <strong className="mt-0.5 block text-[17px] tabular-nums text-slate-900 dark:text-[#F3F7FD]">
                  {targetScore === null ? "—" : `%${targetScore.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`}
                </strong>
              </div>
            </div>

            {successRate !== null && targetScore !== null ? (
              <>
                <div role="progressbar" aria-label="Başarı oranı" aria-valuenow={successRate} aria-valuemin={0} aria-valuemax={100}
                  className="mt-2 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-[#304157]">
                  <div className="h-full rounded-full bg-[#58C9B7]" style={{ width: `${successRate}%` }} />
                </div>
                <p className="mt-1 text-[10px] text-slate-600 dark:text-[#AFC2D9]">
                  {remaining === 0 ? "Hedefe ulaştın" : `${remaining?.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} yüzde puanı kaldı`}
                </p>
              </>
            ) : <p className="mt-3 text-[12px] text-slate-600 dark:text-[#B6C6D8]">{targetScore === null ? "Hedefini belirle" : "İlerlemek için soru çöz"}</p>}

            {editingTarget ? (
              <form onSubmit={saveTarget} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-4 dark:border-[#304157]">
                <label className="flex flex-col gap-1 text-[12px] text-slate-700 dark:text-[#B6C6D8]">
                  Hedef doğruluk (%)
                  <input type="number" min="1" max="100" step="0.1" value={targetInput}
                    onChange={(event) => setTargetInput(event.target.value)}
                    className="h-10 w-32 rounded-lg border border-slate-300 bg-white px-3 text-slate-900 dark:border-[#355270] dark:bg-[#1B2B40] dark:text-white" />
                </label>
                <button type="submit" disabled={savingTarget}
                  className="h-10 rounded-lg bg-[#2464D8] px-4 text-[12px] font-bold text-white disabled:opacity-60">
                  {savingTarget ? "Kaydediliyor" : "Kaydet"}
                </button>
                {targetError ? <p role="alert" className="w-full text-[12px] text-rose-400">{targetError}</p> : null}
              </form>
            ) : null}
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <div className="flex min-h-[70px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-2.5 text-center dark:border-[#253247] dark:bg-[#0E1828]"><span className="flex items-center justify-center gap-1 text-[10px] font-medium leading-4 text-slate-500 dark:text-[#8EA2BD]"><CircleCheck size={13} className="text-emerald-600 dark:text-[#62D5BF]" aria-hidden="true" />Doğru</span><strong className="mt-1.5 block text-[17px] font-extrabold leading-none tabular-nums text-emerald-600 dark:text-[#62D5BF]">{correctCount}</strong></div>
            <div className="flex min-h-[70px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-2.5 text-center dark:border-[#253247] dark:bg-[#0E1828]"><span className="flex items-center justify-center gap-1 text-[10px] font-medium leading-4 text-slate-500 dark:text-[#8EA2BD]"><CircleX size={13} className="text-amber-600 dark:text-[#E6B976]" aria-hidden="true" />Yanlış</span><strong className="mt-1.5 block text-[17px] font-extrabold leading-none tabular-nums text-amber-600 dark:text-[#E6B976]">{wrongCount}</strong></div>
            <div className="flex min-h-[70px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-2.5 text-center dark:border-[#253247] dark:bg-[#0E1828]"><span className="flex items-center justify-center gap-1 text-[10px] font-medium leading-4 text-slate-500 dark:text-[#8EA2BD]"><CircleMinus size={13} className="text-[#3679E7] dark:text-[#79AAFF]" aria-hidden="true" />Boş</span><strong className="mt-1.5 block text-[17px] font-extrabold leading-none tabular-nums text-[#3679E7] dark:text-[#79AAFF]">{blankCount}</strong></div>
          </div>
        </section>

        {loadError ? <p role="alert" className="mt-4 text-[13px] text-rose-400">{loadError}</p> : null}

        <section className="mt-6" aria-label="Çalışılan dersler">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.11em] text-slate-600 dark:text-slate-400">Çalışılan Dersler</h2>
            {subjectStats.length > 0 ? <span className="text-[11px] font-medium text-slate-500 dark:text-[#9CB0C6]">{subjectStats.length} ders</span> : null}
          </div>
          {subjectStats.length === 0 ? <p className="mt-2 text-[12px] text-slate-600 dark:text-[#B6C6D8]">Henüz ders bazında soru kaydı yok.</p> :
            <div className="mt-2.5 space-y-1.5">
              {subjectStats.map((subject) => (
                <div key={subject.name} className="flex min-h-[54px] items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 dark:border-[#253247] dark:bg-[#0E1828]">
                  <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-slate-900 dark:text-[#F3F7FD]" title={subject.name}>{subject.name}</span>
                  <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap tabular-nums text-[10px] text-slate-600 dark:text-[#AFC2D9] sm:gap-2 sm:text-[11px]">
                    <span><span className="font-semibold text-emerald-600 dark:text-emerald-300">{subject.correct}</span> doğru</span>
                    <span><span className="font-semibold text-amber-600 dark:text-[#E6B976]">{subject.wrong}</span> yanlış</span>
                    <span><span className="font-semibold text-slate-600 dark:text-[#B6C6D8]">{subject.blank}</span> boş</span>
                    <span className="rounded-md bg-slate-100 px-1.5 py-1 font-bold text-[#3679E7] dark:bg-[#203247] dark:text-[#79AAFF]">%{Math.round(subject.correct / subject.total * 100)}</span>
                  </div>
                </div>
              ))}
            </div>}
        </section>

        <section className="mt-6">
          <h2 className="px-0.5 text-[12px] font-bold uppercase tracking-[0.11em] text-slate-600 dark:text-slate-400">
            Deneme Performansı
          </h2>

          <div
            className="mt-2.5 grid grid-cols-3 gap-2"
            aria-label="Deneme performansı özeti"
          >
            <div className="flex min-h-[70px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-2.5 text-center dark:border-[#253247] dark:bg-[#0E1828]">
              <div className="text-[10px] font-medium leading-4 text-slate-500 dark:text-[#8EA2BD]">
                Son Net
              </div>

              <div className="mt-1.5 text-[17px] font-extrabold leading-none tracking-[-0.03em] text-[#3679E7] dark:text-[#79AAFF]">
                {metrics.latestNet === null
                  ? "—"
                  : formatNet(
                      metrics.latestNet
                    )}
              </div>
            </div>

            <div className="flex min-h-[70px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-2.5 text-center dark:border-[#253247] dark:bg-[#0E1828]">
              <div className="text-[10px] font-medium leading-4 text-slate-500 dark:text-[#8EA2BD]">
                Ortalama
              </div>

              <div className="mt-1.5 text-[17px] font-extrabold leading-none tracking-[-0.03em] text-[#3679E7] dark:text-[#79AAFF]">
                {metrics.averageNet === null
                  ? "—"
                  : formatNet(
                      metrics.averageNet
                    )}
              </div>
            </div>

            <div className="flex min-h-[70px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-2.5 text-center dark:border-[#253247] dark:bg-[#0E1828]">
              <div className="text-[10px] font-medium leading-4 text-slate-500 dark:text-[#8EA2BD]">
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

        </section>
      </div>
    </main>
  );
}
