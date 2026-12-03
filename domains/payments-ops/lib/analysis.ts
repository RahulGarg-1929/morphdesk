import type { Alert, FailureCode, Settlement, Transaction } from "../data/types";

export interface Kpis {
  total: number;
  failed: number;
  successRate: number;
  pending: number;
  avgFailedAttempts: number;
}

/** Headline numbers for a set of transactions. Pure; safe on an empty list. */
export function computeKpis(transactions: Transaction[]): Kpis {
  const total = transactions.length;
  const failedTx = transactions.filter((t) => t.status === "failed");
  const settled = transactions.filter((t) => t.status !== "pending").length;
  const attempts = failedTx.reduce((sum, t) => sum + t.attempts, 0);
  return {
    total,
    failed: failedTx.length,
    successRate: settled === 0 ? 0 : ((settled - failedTx.length) / settled) * 100,
    pending: transactions.filter((t) => t.status === "pending").length,
    avgFailedAttempts: failedTx.length === 0 ? 0 : attempts / failedTx.length,
  };
}

export interface ReasonCount {
  code: FailureCode;
  count: number;
  share: number;
}

/** Failure codes ranked by frequency; ties broken by code so the order is stable. */
export function failureBreakdown(transactions: Transaction[]): ReasonCount[] {
  const counts = new Map<FailureCode, number>();
  for (const t of transactions) {
    if (t.status === "failed" && t.failureCode) {
      counts.set(t.failureCode, (counts.get(t.failureCode) ?? 0) + 1);
    }
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  return [...counts.entries()]
    .map(([code, count]) => ({ code, count, share: total === 0 ? 0 : (count / total) * 100 }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}

export interface HourBucket {
  /** Hour start, ISO. */
  hour: string;
  label: string;
  successful: number;
  failed: number;
}

/** Volume per hour over the trailing `hours` window, oldest first. */
export function hourlyVolume(transactions: Transaction[], nowIso: string, hours = 24): HourBucket[] {
  const HOUR = 3600_000;
  const end = Math.floor(Date.parse(nowIso) / HOUR) * HOUR;
  const buckets: HourBucket[] = [];
  const index = new Map<number, HourBucket>();
  for (let i = hours - 1; i >= 0; i--) {
    const start = end - i * HOUR;
    const iso = new Date(start).toISOString();
    const bucket: HourBucket = { hour: iso, label: iso.slice(11, 13), successful: 0, failed: 0 };
    buckets.push(bucket);
    index.set(start, bucket);
  }
  for (const t of transactions) {
    const bucket = index.get(Math.floor(Date.parse(t.ts) / HOUR) * HOUR);
    if (!bucket) continue;
    if (t.status === "failed") bucket.failed += 1;
    else if (t.status === "success") bucket.successful += 1;
  }
  return buckets;
}

/**
 * Other recent failures sharing this one's gateway, issuer BIN and failure code:
 * the "related events" step of the investigation flow.
 */
export function relatedFailures(
  transactions: Transaction[],
  selected: Transaction,
  windowHours = 6,
): Transaction[] {
  const since = Date.parse(selected.ts) - windowHours * 3600_000;
  return transactions
    .filter(
      (t) =>
        t.id !== selected.id &&
        t.status === "failed" &&
        t.gateway === selected.gateway &&
        t.issuerBin === selected.issuerBin &&
        t.failureCode === selected.failureCode &&
        Date.parse(t.ts) >= since,
    )
    .sort((a, b) => (a.ts < b.ts ? 1 : -1));
}

export function settlementMismatches(settlements: Settlement[]): Settlement[] {
  return settlements
    .filter((s) => s.status === "mismatch")
    .sort((a, b) => a.received - a.expected - (b.received - b.expected));
}

export function criticalAlerts(alerts: Alert[]): Alert[] {
  return alerts.filter((a) => a.severity === "critical");
}

/** Minimal RFC 4180 CSV. Quotes every field, so commas and quotes are safe. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [headers.map(esc).join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\r\n");
}
