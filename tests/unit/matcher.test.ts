import { describe, expect, it } from "vitest";
import { CONFIDENCE_FLOOR, matchIntent, stem, tokenize } from "@/lib/intent/matcher";

describe("tokenize and stem", () => {
  it("strips punctuation and drops one-character tokens", () => {
    expect(tokenize("Investigate today's failed transactions!")).toEqual([
      "investigate", "today", "failed", "transactions",
    ]);
  });
  it("folds the inflections that matter", () => {
    expect(stem("failures")).toBe("failur");
    expect(stem("failed")).toBe("fail");
    expect(stem("disputes")).toBe("disput");
  });
});

describe("matchIntent", () => {
  it("resolves the brief's own example with confidence", () => {
    const plan = matchIntent("Investigate today's failed transactions.");
    expect(plan.intentId).toBe("investigate_failures");
    expect(plan.confidence).toBeGreaterThan(CONFIDENCE_FLOOR);
    expect(plan.slots.timeframe).toBe("today");
    expect(plan.clarify).toBeUndefined();
    expect(plan.source).toBe("matcher");
  });

  it.each([
    ["why are payments failing on NovaPay", "investigate_failures"],
    ["reconcile yesterday's settlement batches", "reconcile_settlement"],
    ["I need to respond to a chargeback", "handle_dispute"],
    ["what is on fire right now", "triage_alerts"],
    ["show me everything", "monitor_overview"],
  ])("maps %j to %s", (text, expected) => {
    expect(matchIntent(text).intentId).toBe(expected);
  });

  it("reads slots rather than guessing them", () => {
    const plan = matchIntent("critical failures on novapay this week");
    expect(plan.slots.severity).toBe("high");
    expect(plan.slots.timeframe).toBe("7d");
    expect(plan.slots.entity).toBe("novapay");
  });

  it("asks instead of guessing when the text says nothing useful", () => {
    const plan = matchIntent("asdf qwerty");
    expect(plan.confidence).toBeLessThan(CONFIDENCE_FLOOR);
    expect(plan.clarify).toHaveLength(3);
  });

  it("is deterministic", () => {
    expect(matchIntent("root cause of declines")).toEqual(matchIntent("root cause of declines"));
  });

  it("never returns an intent id outside the catalogue, on any input", () => {
    const known = ["monitor_overview", "investigate_failures", "reconcile_settlement", "handle_dispute", "triage_alerts"];
    for (const text of ["", "<script>alert(1)</script>", "DROP TABLE", "🙂🙂", "a".repeat(1000)]) {
      expect(known).toContain(matchIntent(text).intentId);
    }
  });
});
