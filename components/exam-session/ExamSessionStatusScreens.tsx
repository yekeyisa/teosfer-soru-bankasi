"use client";

import React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

export function ExamSessionLoadingView() {
  return (
    <div
      className="min-h-screen bg-[var(--ts-bg)] px-4 py-5"
      aria-busy="true"
      aria-label="Test yükleniyor"
    >
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="h-10 w-40 rounded-xl bg-slate-200/80 dark:bg-white/[0.08]" />

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <div className="h-4 w-24 rounded bg-slate-100 dark:bg-white/[0.06]" />
          <div className="mt-4 h-5 w-full rounded bg-slate-200/80 dark:bg-white/[0.08]" />
          <div className="mt-2 h-5 w-4/5 rounded bg-slate-200/80 dark:bg-white/[0.08]" />

          <div className="mt-6 space-y-2.5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="h-14 rounded-xl border border-slate-100 bg-slate-50 dark:border-white/[0.06] dark:bg-white/[0.03]"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ExamSessionUnauthenticatedView({
  onSignIn,
}: {
  onSignIn: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--ts-bg)] px-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-white/10 dark:bg-slate-900">
        <h1 className="text-xl font-black text-slate-900 dark:text-white">
          Oturum gerekli
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Testi görüntülemek için giriş yapmalısınız.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-[var(--ts-brand)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--ts-brand-pressed)]"
        >
          Giriş Yap
        </button>
      </div>
    </div>
  );
}

export function ExamSessionErrorView({
  error,
  backLabel,
  onBack,
}: {
  error: string;
  backLabel: string;
  onBack: () => void;
}) {
  return (
    <div className="min-h-screen bg-[var(--ts-bg)] px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-3xl border border-red-200 bg-red-50 p-8 dark:border-red-500/20 dark:bg-red-500/10">
        <h1 className="text-xl font-black text-red-800 dark:text-red-200">
          Test açılamadı
        </h1>
        <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:text-[var(--ts-brand)] dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10"
        >
          <ArrowLeft size={16} />
          {backLabel}
        </button>
      </div>
    </div>
  );
}

export function ExamSessionNotFoundView({
  backLabel,
  onBack,
}: {
  backLabel: string;
  onBack: () => void;
}) {
  return (
    <div className="min-h-screen bg-[var(--ts-bg)] px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-white/10 dark:bg-slate-900">
        <h1 className="text-xl font-black text-slate-900 dark:text-white">
          Oturum bulunamadı
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Test oturumu bulunamadı veya erişim yetkiniz yok.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
        >
          {backLabel}
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}

export function ExamSessionEmptyQuestionsView({
  backLabel,
  onBack,
}: {
  backLabel: string;
  onBack: () => void;
}) {
  return (
    <div className="min-h-screen bg-[var(--ts-bg)] px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-white/10 dark:bg-slate-900">
        <h1 className="text-xl font-black text-slate-900 dark:text-white">
          Bu testte soru bulunamadı
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Test oturumu oluşturulmuş ancak gösterilecek soru bulunmuyor.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--ts-brand)] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--ts-brand-pressed)] active:scale-[0.98]"
        >
          {backLabel}
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
