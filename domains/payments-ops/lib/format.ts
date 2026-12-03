import type { FailureCode } from "../data/types";

/** Whole rupees; no decimals, because every synthetic amount is an integer. */
export function money(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function percent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

/** Fixed UTC formatting so server and client markup always agree (no hydration drift). */
export function clockUTC(iso: string): string {
  return `${iso.slice(11, 16)} UTC`;
}

export function dayUTC(iso: string): string {
  return iso.slice(0, 10);
}

export function sinceLabel(iso: string, nowIso: string): string {
  const mins = Math.max(0, Math.round((Date.parse(nowIso) - Date.parse(iso)) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

export const FAILURE_LABELS: Record<FailureCode, string> = {
  ISSUER_DECLINE: "Issuer declined",
  TIMEOUT: "Gateway timeout",
  "3DS_FAILED": "3-D Secure failed",
  FRAUD_RULE: "Blocked by fraud rule",
  INSUFFICIENT_FUNDS: "Insufficient funds",
};

export function failureLabel(code: FailureCode | undefined): string {
  return code ? FAILURE_LABELS[code] : "—";
}
