/** A message can be sent only when it has non-whitespace content. */
export function canSend(text: string): boolean {
  return text.trim().length > 0;
}

/** Draft text for the Composer when reordering a past order. */
export function reorderPrompt(restaurant: string): string {
  return `Reorder my ${restaurant} order`;
}

type AuthField = "name" | "email" | "password";

/** Field-level messages for empty required fields (whitespace-only counts as empty). */
export function validateAuth(
  f: { name?: string; email: string; password: string },
  mode: "login" | "signup",
): Partial<Record<AuthField, string>> {
  const errors: Partial<Record<AuthField, string>> = {};
  if (mode === "signup" && !(f.name ?? "").trim()) errors.name = "Please enter your name.";
  if (!f.email.trim()) errors.email = "Please enter your email.";
  if (!f.password.trim()) errors.password = "Please enter your password.";
  return errors;
}

/** null when the trimmed input is a whole number greater than 0. */
export function validateBudget(input: string): string | null {
  const s = input.trim();
  if (/^\d+$/.test(s) && Number(s) > 0) return null;
  return "Enter a budget as a whole number greater than 0, like 500.";
}
