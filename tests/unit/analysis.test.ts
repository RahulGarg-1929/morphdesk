import { describe, expect, it } from "vitest";
import { generateData } from "@/domains/payments-ops/data/seed";
import {
  computeKpis,
  dominantFailurePattern,
  failureBreakdown,
  hourlyVolume,
  relatedFailures,
  settlementMismatches,
  toCsv,
} from "@/domains/payments-ops/lib/analysis";
import type { Transaction } from "@/domains/payments-ops/data/types";

const NOW = new Date("2026-12-03T12:00:00Z");
const data = generateData(42, NOW);

const tx = (over: Partial<Transaction>): Transaction => ({
  id: "tx_1",
  ts: "2026-12-03T11:00:00.000Z",
  amount: 100,
  gateway: "NovaPay",
  issuerBin: "411111",
  merchant: "UrbanCart",
  status: "success",
  attempts: 1,
  ...over,
});

describe("computeKpis", () => {
  it("excludes pending transactions from the success rate", () => {
    const k = computeKpis([
      tx({ id: "a", status: "success" }),
      tx({ id: "b", status: "failed", failureCode: "TIMEOUT", attempts: 2 }),
      tx({ id: "c", status: "pending" }),
    ]);
    expect(k.total).toBe(3);
    expect(k.failed).toBe(1);
    expect(k.pending).toBe(1);
    expect(k.successRate).toBe(50); // 2 settled, 1 failed
    expect(k.avgFailedAttempts).toBe(2);
  });
  it("is safe on an empty list", () => {
    expect(computeKpis([])).toMatchObject({ total: 0, failed: 0, successRate: 0, avgFailedAttempts: 0 });
  });
});

describe("failureBreakdown", () => {
  it("ranks by count, shares sum to 100, and ignores non-failures", () => {
    const rows = failureBreakdown(data.transactions);
    expect(rows.length).toBeGreaterThan(1);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].count).toBeGreaterThanOrEqual(rows[i].count);
    expect(rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(100, 6);
    expect(rows[0].code).toBe("TIMEOUT"); // the seeded incident dominates
  });
  it("breaks ties deterministically", () => {
    const rows = failureBreakdown([
      tx({ id: "a", status: "failed", failureCode: "TIMEOUT" }),
      tx({ id: "b", status: "failed", failureCode: "FRAUD_RULE" }),
    ]);
    expect(rows.map((r) => r.code)).toEqual(["FRAUD_RULE", "TIMEOUT"]);
  });
});

describe("hourlyVolume", () => {
  it("returns one bucket per hour, oldest first, and counts only success and failure", () => {
    const buckets = hourlyVolume(data.transactions, data.now, 24);
    expect(buckets).toHaveLength(24);
    for (let i = 1; i < buckets.length; i++) expect(buckets[i - 1].hour < buckets[i].hour).toBe(true);
    const counted = buckets.reduce((s, b) => s + b.successful + b.failed, 0);
    const inWindow = data.transactions.filter(
      (t) => t.status !== "pending" && Date.parse(t.ts) >= Date.parse(buckets[0].hour),
    ).length;
    expect(counted).toBe(inWindow);
  });
});

describe("relatedFailures", () => {
  it("matches gateway, BIN and reason within the window and never itself", () => {
    const seed = data.transactions.find(
      (t) => t.status === "failed" && t.gateway === "NovaPay" && t.issuerBin === "524891" && t.failureCode === "TIMEOUT",
    )!;
    const related = relatedFailures(data.transactions, seed);
    expect(related.length).toBeGreaterThan(0);
    expect(related.some((r) => r.id === seed.id)).toBe(false);
    for (const r of related) {
      expect(r.gateway).toBe(seed.gateway);
      expect(r.issuerBin).toBe(seed.issuerBin);
      expect(r.failureCode).toBe(seed.failureCode);
      expect(Date.parse(r.ts)).toBeGreaterThanOrEqual(Date.parse(seed.ts) - 6 * 3600_000);
    }
  });
});

describe("settlementMismatches", () => {
  it("returns only mismatches, worst shortfall first", () => {
    const rows = settlementMismatches(data.settlements);
    expect(rows.every((s) => s.status === "mismatch")).toBe(true);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1].expected - rows[i - 1].received).toBeGreaterThanOrEqual(
        rows[i].expected - rows[i].received,
      );
    }
  });
});

describe("toCsv", () => {
  it("quotes fields and escapes embedded quotes", () => {
    expect(toCsv([{ a: 'say "hi"', b: "x,y" }])).toBe('"a","b"\r\n"say ""hi""","x,y"');
  });
  it("returns an empty string for no rows", () => {
    expect(toCsv([])).toBe("");
  });
});

describe("dominantFailurePattern", () => {
  const fail = (id: string, ts: string, over: Partial<Transaction> = {}) =>
    tx({ id, ts, status: "failed", failureCode: "TIMEOUT", ...over });

  it("finds the biggest reason x gateway x BIN group, its start and its newest failure", () => {
    const list = [
      fail("a", "2026-12-03T09:00:00.000Z"),
      fail("b", "2026-12-03T11:00:00.000Z"),
      fail("c", "2026-12-03T10:00:00.000Z"),
      fail("d", "2026-12-03T10:30:00.000Z"),
      fail("e", "2026-12-03T10:40:00.000Z"),
      fail("f", "2026-12-03T10:50:00.000Z", { failureCode: "ISSUER_DECLINE" }),
      tx({ id: "g", status: "success" }),
    ];
    const p = dominantFailurePattern(list);
    expect(p).not.toBeNull();
    expect(p).toMatchObject({ code: "TIMEOUT", gateway: "NovaPay", issuerBin: "411111", count: 5, total: 6, latestId: "b" });
    expect(p!.since).toBe("2026-12-03T09:00:00.000Z");
    expect(Math.round(p!.share)).toBe(83);
  });

  it("reports nothing when failures are spread thin (no false incident)", () => {
    const codes = ["TIMEOUT", "ISSUER_DECLINE", "FRAUD_RULE", "3DS_FAILED", "INSUFFICIENT_FUNDS"] as const;
    const list = codes.flatMap((c, i) => [0, 1].map((j) => fail(`${i}${j}`, "2026-12-03T10:00:00.000Z", { failureCode: c })));
    expect(dominantFailurePattern(list)).toBeNull();
    expect(dominantFailurePattern([])).toBeNull();
  });

  it("finds the seeded NovaPay incident in generated data", () => {
    const recent = [...data.transactions].sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, 500);
    const p = dominantFailurePattern(recent);
    expect(p).toMatchObject({ code: "TIMEOUT", gateway: "NovaPay", issuerBin: "524891" });
  });
});
