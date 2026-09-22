// app/loading.tsx

export default function GlobalLoading() {
  return (
    <div
      className="flex min-h-[70vh] items-center justify-center bg-slate-50 dark:bg-[#080c14]"
      role="status"
      aria-live="polite"
      aria-label="Sayfa hazırlanıyor"
    >
      <div className="flex flex-col items-center gap-3 px-6 text-center">
        <div
          className="h-1 w-10 rounded-full bg-[var(--ts-brand)]"
          aria-hidden="true"
        />

        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Sayfa hazırlanıyor...
        </p>
      </div>
    </div>
  );
}