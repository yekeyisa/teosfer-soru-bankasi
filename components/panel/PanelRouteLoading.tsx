export default function PanelRouteLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Sayfa yükleniyor"
      className="min-h-dvh bg-[var(--ts-bg)] text-[var(--ts-text)]"
    >
      <div className="mx-auto w-full max-w-3xl px-4 pt-[calc(1.25rem+env(safe-area-inset-top))] sm:px-5">
        <div className="h-1 overflow-hidden rounded-full bg-[var(--ts-border)]">
          <div className="h-full w-2/5 animate-pulse rounded-full bg-[var(--ts-brand)]" />
        </div>

        <div
          className="mt-6 space-y-3"
          aria-hidden="true"
        >
          <div className="h-7 w-2/5 animate-pulse rounded-lg bg-[var(--ts-surface)]" />
          <div className="h-4 w-3/5 animate-pulse rounded-lg bg-[var(--ts-surface)]" />

          <div className="mt-6 h-28 animate-pulse rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]" />
          <div className="h-20 animate-pulse rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]" />
          <div className="h-20 animate-pulse rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]" />
        </div>
      </div>
    </div>
  );
}
