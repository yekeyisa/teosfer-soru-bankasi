"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Award, Target } from "lucide-react";
import { useMemo } from "react";
import { examBranchDisplayName } from "@/lib/exams";

type ResultQuestion = {
  selected_option: string | null;
  is_correct?: boolean | null;
  question: { subject?: string | null } | null;
};

type Props = {
  questions: ResultQuestion[];
  examType?: string | null;
  returnHref?: string;
  returnLabel?: string;
};

export default function CompletedResultInsights({
  questions,
  examType,
  returnHref,
  returnLabel = "Branş Testlerine Dön",
}: Props) {
  const branches = useMemo(() => {
    const map = new Map<
      string,
      { total: number; correct: number; wrong: number; empty: number }
    >();

    for (const item of questions) {
      const name = examBranchDisplayName(examType, item.question?.subject);
      const stat = map.get(name) ?? { total: 0, correct: 0, wrong: 0, empty: 0 };

      stat.total += 1;

      if (!item.selected_option) stat.empty += 1;
      else if (item.is_correct === true) stat.correct += 1;
      else stat.wrong += 1;

      map.set(name, stat);
    }

    return Array.from(map, ([name, stat]) => ({
      name,
      ...stat,
      successRate:
        stat.total > 0
          ? Math.round((stat.correct / stat.total) * 100)
          : 0,
    })).sort(
      (a, b) =>
        b.successRate - a.successRate ||
        a.name.localeCompare(b.name, "tr")
    );
  }, [examType, questions]);

  const isMultiBranch = branches.length > 1;
  const strongestBranch = isMultiBranch ? branches[0] ?? null : null;
  const focusBranch = isMultiBranch ? branches[branches.length - 1] ?? null : null;
  const totalWrong = branches.reduce((total, branch) => total + branch.wrong, 0);

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white">
            Branş özeti
          </h2>

          <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">
            {isMultiBranch
              ? "Güçlü olduğun alanları ve sonraki çalışma önceliğini tek bakışta gör."
              : "Bu testteki branş başarını ve doğru-yanlış dağılımını gör."}
          </p>
        </div>

        {(returnHref || totalWrong > 0) ? (
          <div className="flex flex-wrap items-center gap-2">
            {returnHref ? (
              <Link
                href={returnHref}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-black text-[var(--ts-brand)] shadow-sm transition hover:border-[var(--ts-brand)]/25 hover:bg-[var(--ts-brand-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ts-brand)]/25 dark:border-white/10 dark:bg-white/[0.03]"
              >
                <ArrowLeft size={15} />
                {returnLabel}
              </Link>
            ) : null}

            {totalWrong > 0 ? (
              <Link
                href="/panel/calisma/hata-defteri?sekme=tekrar"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#1657C8]/30 bg-[#1657C8]/[0.08] px-3.5 py-2 text-xs font-black text-[#1657C8] transition hover:bg-[#1048AA]/10 dark:border-[#1657C8]/20 dark:bg-[#1657C8]/10 dark:text-[#1657C8] dark:hover:bg-[#1048AA]/20"
              >
                Yanlışları tekrar çöz
                <ArrowRight size={15} />
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {branches.length === 0 ? (
        <p className="mt-5 text-sm font-semibold text-slate-500 dark:text-slate-400">
          Bu sonuç için branş bilgisi bulunamadı.
        </p>
      ) : (
        <>
          {isMultiBranch && (strongestBranch || focusBranch) ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {strongestBranch ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                  <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.14em] text-emerald-600/80 dark:text-emerald-300/80">
                    <Award size={14} strokeWidth={1.5} />
                    En güçlü alan
                  </div>

                  <div className="mt-2 flex items-end justify-between gap-3">
                    <div className="min-w-0 truncate text-sm font-black text-slate-900 dark:text-white">
                      {strongestBranch.name}
                    </div>

                    <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                      %{strongestBranch.successRate}
                    </div>
                  </div>
                </div>
              ) : null}

              {focusBranch ? (
                <Link
                  href="/panel/brans-testleri"
                  className="group rounded-2xl border border-[#1657C8]/25 bg-[#1657C8]/[0.08] p-4 transition hover:border-[#1657C8]/35 dark:border-[#1657C8]/20 dark:bg-[#1657C8]/10 dark:hover:border-[#1657C8]/40"
                >
                  <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.14em] text-[#1657C8]/80 dark:text-[#1657C8]/80">
                    <Target size={14} />
                    Çalışma önceliği
                  </div>

                  <div className="mt-2 flex items-end justify-between gap-3">
                    <div className="min-w-0 truncate text-sm font-black text-slate-900 dark:text-white">
                      {focusBranch.name}
                    </div>

                    <div className="inline-flex items-center gap-1 text-xs font-black text-[#1657C8] dark:text-[#1657C8]">
                      Branş testlerine git
                      <ArrowRight
                        size={14}
                        className="transition group-hover:translate-x-0.5"
                      />
                    </div>
                  </div>
                </Link>
              ) : null}
            </div>
          ) : null}

          <div
            className={[
              "mt-5 grid gap-3",
              branches.length === 1
                ? "grid-cols-1"
                : "sm:grid-cols-2 lg:grid-cols-3",
            ].join(" ")}
          >
            {branches.map((branch) => {
              const rateClass =
                branch.successRate >= 70
                  ? "text-emerald-600 dark:text-emerald-400"
                  : branch.successRate >= 50
                    ? "text-[#1657C8] dark:text-[#1657C8]"
                    : "text-red-600 dark:text-red-400";

              const barClass =
                branch.successRate >= 70
                  ? "bg-emerald-500"
                  : branch.successRate >= 50
                    ? "bg-[#1657C8]"
                    : "bg-red-500";

              return (
                <div
                  key={branch.name}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-black text-slate-900 dark:text-white">
                      {branch.name}
                    </h3>

                    <span className={`text-sm font-black ${rateClass}`}>
                      %{branch.successRate} Başarı
                    </span>
                  </div>

                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className={`h-full rounded-full ${barClass}`}
                      style={{ width: `${branch.successRate}%` }}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {branch.correct} doğru
                    </span>
                    <span className="text-red-600 dark:text-red-400">
                      {branch.wrong} yanlış
                    </span>
                    <span>{branch.empty} boş</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
