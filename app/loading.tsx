export default function Loading() {
  return (
    <main
      aria-busy="true"
      aria-label="Sayfa yükleniyor"
      className="flex min-h-dvh items-center justify-center bg-[var(--ts-bg)]"
    >
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--ts-border-strong)] border-t-[var(--ts-brand)] motion-reduce:animate-none" />
    </main>
  );
}
