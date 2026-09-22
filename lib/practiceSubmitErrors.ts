export type PracticeSubmitError = {
  code?: string | number | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

function errorText(err: unknown): string {
  if (!err) return "";

  if (typeof err === "string") return err;

  const typed = err as PracticeSubmitError;
  return [typed.code, typed.message, typed.details, typed.hint]
    .filter((part) => part != null && String(part).trim() !== "")
    .join(" ");
}

export function isPracticeConstraintConflict(err: unknown): boolean {
  const blob = errorText(err).toLowerCase();
  const code = String((err as PracticeSubmitError | undefined)?.code ?? "");

  return (
    code === "23505" ||
    blob.includes("23505") ||
    blob.includes("duplicate key") ||
    blob.includes("error_notebook") ||
    blob.includes("unique or exclusion constraint") ||
    blob.includes("on conflict")
  );
}
