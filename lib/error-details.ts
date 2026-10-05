export type ErrorDetails = {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
};

/** Narrow errors from JavaScript, fetch and Supabase without assuming their shape. */
export function getErrorDetails(value: unknown): ErrorDetails {
  if (value === null || typeof value !== "object") return {};
  const error = value as Record<string, unknown>;
  return {
    message: typeof error.message === "string" ? error.message : undefined,
    code: typeof error.code === "string" ? error.code : undefined,
    details: typeof error.details === "string" ? error.details : undefined,
    hint: typeof error.hint === "string" ? error.hint : undefined,
  };
}
