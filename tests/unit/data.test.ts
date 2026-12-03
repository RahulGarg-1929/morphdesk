import { describe, expect, it } from "vitest";
import { generateData } from "@/domains/payments-ops/data/seed";
import { isResource, queryResource } from "@/domains/payments-ops/data/query";

const NOW = new Date("2026-12-03T12:00:00Z");
const data = generateData(42, NOW);
const q = (s: string) => new URLSearchParams(s);

describe("generateData", () => {
  it("is deterministic for the same seed and time", () => {
    expect(generateData(42, NOW)).toEqual(data);
  });
  it("differs for a different seed", () => {
    expect(generateData(7, NOW).transactions[0]).not.toEqual(data.transactions[0]);
  });
  it("produces a few thousand transactions with unique ids", () => {
    expect(data.transactions.length).toBe(2160);
    expect(new Set(data.transactions.map((t) => t.id)).size).toBe(data.transactions.length);
  });
  it("never puts a failure code on a non-failed transaction", () => {
    for (const t of data.transactions) expect(Boolean(t.failureCode)).toBe(t.status === "failed");
  });
  it("has the demo incident: recent NovaPay timeouts on BIN 524891", () => {
    const since = new Date(NOW.getTime() - 4 * 3600_000).toISOString();
    const hits = data.transactions.filter(
      (t) => t.ts >= since && t.gateway === "NovaPay" && t.issuerBin === "524891" && t.failureCode === "TIMEOUT",
    );
    expect(hits.length).toBeGreaterThan(5);
    expect(data.alerts[0].severity).toBe("critical");
  });
  it("has some settlement mismatches and every failed tx has an auth_failed event", () => {
    expect(data.settlements.some((s) => s.status === "mismatch")).toBe(true);
    const failedIds = new Set(data.events.filter((e) => e.type === "auth_failed").map((e) => e.txId));
    for (const t of data.transactions.filter((t) => t.status === "failed")) expect(failedIds.has(t.id)).toBe(true);
  });
});

describe("queryResource", () => {
  it("filters today's failed transactions, newest first", () => {
    const rows = queryResource(data, "transactions", q("status=failed&from=2026-12-03&limit=500")) as typeof data.transactions;
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.every((t) => t.status === "failed" && t.ts.startsWith("2026-12-03"))).toBe(true);
    expect(rows[0].ts >= rows[rows.length - 1].ts).toBe(true);
  });
  it("filters events by txId", () => {
    const id = data.transactions[10].id;
    const rows = queryResource(data, "events", q(`txId=${id}`)) as typeof data.events;
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.every((e) => e.txId === id)).toBe(true);
  });
  it("clamps limit and ignores junk params", () => {
    expect(queryResource(data, "transactions", q("limit=99999")).length).toBe(500);
    expect(queryResource(data, "transactions", q("limit=abc&from=notadate")).length).toBe(100);
  });
  it("recognises only known resources", () => {
    expect(isResource("transactions")).toBe(true);
    expect(isResource("users")).toBe(false);
  });
});
