/**
 * Exact helpers for currency amounts stored in PostgreSQL NUMERIC(14, 2).
 * Work in integer cents at every validation and calculation boundary.
 */
export const MAX_MONEY_CENTS = 99_999_999_999_999;

export function parseMoneyToCents(value: string | number): number | null {
  const raw = typeof value === "number"
    ? (Number.isFinite(value) ? String(value) : "")
    : value.trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return null;

  const whole = Number(match[1]);
  if (!Number.isSafeInteger(whole)) return null;

  const fraction = Number((match[2] || "").padEnd(2, "0"));
  const cents = whole * 100 + fraction;
  if (!Number.isSafeInteger(cents) || cents > MAX_MONEY_CENTS) return null;
  return cents;
}

export function requireMoneyToCents(value: string | number, fieldName = "Amount"): number {
  const cents = parseMoneyToCents(value);
  if (cents === null) {
    throw new Error(fieldName + " must be a valid amount with up to two decimal places.");
  }
  return cents;
}

export function centsToMoneyString(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error("Money amounts must be non-negative whole cents.");
  }
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return whole + "." + fraction;
}
