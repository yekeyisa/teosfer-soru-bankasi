"use client";

export type QuestionOptionItem = {
  key: string;
  text: string;
};

type QuestionOptionsProps = {
  options: readonly QuestionOptionItem[];
  selectedKey?: string | null;
  correctKey?: string | null;
  locked?: boolean;
  onSelect: (key: string) => void;
};

export default function QuestionOptions({
  options,
  selectedKey = null,
  correctKey = null,
  locked = false,
  onSelect,
}: QuestionOptionsProps) {
  const normalizedSelected = selectedKey?.toUpperCase() ?? null;
  const normalizedCorrect = correctKey?.toUpperCase() ?? null;

  return (
    <div className="space-y-3">
      {options.map((option) => {
        const key = option.key.toUpperCase();
        const selected = normalizedSelected === key;
        const correct = Boolean(normalizedCorrect && normalizedCorrect === key);
        const wrongSelected = Boolean(normalizedCorrect && selected && !correct);

        const stateClass = correct
          ? "border-emerald-500/55 bg-emerald-500/[0.09]"
          : wrongSelected
            ? "border-red-500/55 bg-red-500/[0.08]"
            : selected
              ? "border-[var(--ts-brand)] bg-[var(--ts-brand-soft)] shadow-[0_10px_24px_-22px_rgba(22,87,200,0.7)]"
              : "border-[var(--ts-border)] bg-[var(--ts-surface)] hover:border-[var(--ts-brand)]/45 hover:bg-[var(--ts-surface-soft)]";

        const keyClass = correct
          ? "border-emerald-500 bg-emerald-500 text-white"
          : wrongSelected
            ? "border-red-500 bg-red-500 text-white"
            : selected
              ? "border-[var(--ts-brand-strong)] bg-[var(--ts-brand-strong)] text-white"
              : "border-[var(--ts-border-strong)] bg-[var(--ts-surface)] text-[var(--ts-text)]";

        return (
          <button
            key={option.key}
            type="button"
            disabled={locked}
            onClick={() => onSelect(option.key)}
            aria-pressed={selected}
            className={`flex min-h-14 w-full items-start gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-[background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-70 ${stateClass}`}
          >
            <span
              aria-hidden="true"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-base font-extrabold ${keyClass}`}
            >
              {option.key}
            </span>
            <span className="pt-1.5 text-[16px] font-medium leading-6 text-[var(--ts-text)] sm:text-[17px]">
              {option.text}
            </span>
          </button>
        );
      })}
    </div>
  );
}
