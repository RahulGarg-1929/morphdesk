import { describe, expect, it } from "vitest";
import { buildPlan } from "@/lib/planner/plan";
import { checkContract } from "@/lib/planner/validate";
import { useMorph } from "@/lib/morph/store";
import { freshHysteresis } from "@/lib/morph/proposals";
import { emptyMemory } from "@/lib/prefs/memory";
import { backtracksSignal, freshTracker, recordBack } from "@/lib/signals/behavior";
import { type ContextSnapshot } from "@/lib/schema";
import { PAYMENTS_INTENT_IDS } from "@/domains/payments-ops/intents";
import { ctx, desktop, phone } from "../helpers";

/**
 * The live detector feeds the same planner and the same controller as every
 * other change. For every task, device and number of steps back, this checks
 * that what it produces passes the Morph Contract and is never applied
 * without consent.
 */
describe("Morph Contract — going-back detector", () => {
  it("every detector-driven plan passes the contract and is only ever proposed", () => {
    let checked = 0;
    for (const intentId of PAYMENTS_INTENT_IDS) {
      const intent = { intentId, confidence: 1, slots: {}, source: "scenario" as const };
      for (const device of [desktop, phone, ctx({ zoom: 2 }), ctx({ keyboardOnly: true })]) {
        useMorph.setState({ plan: null, contract: null, history: [], proposal: null, pinned: false, hysteresis: freshHysteresis(), memory: emptyMemory() });
        const base = buildPlan({ intent, context: device });
        useMorph.getState().apply(base, "explicit");
        let tracker = freshTracker();
        for (let back = 1; back <= 6; back++) {
          tracker = recordBack(tracker, 1_000_000 + back * 5_000);
          for (const eager of [false, true]) {
            const context: ContextSnapshot = { ...device, behavior: { ...device.behavior, backtracks: backtracksSignal(tracker, eager) } };
            const candidate = buildPlan({ intent, context });
            const result = checkContract(candidate);
            expect(result.ok, `${intentId} back=${back}: ${result.checks.filter((c) => !c.ok).map((c) => c.id).join(",")}`).toBe(true);
            useMorph.getState().offer(candidate, "behavior", 1_000_000);
            // Whatever the detector says, the screen does not change by itself
            // unless the change moves nothing (spacing only).
            const shown = useMorph.getState().plan!;
            expect(shown.archetype).toBe(base.archetype);
            expect(shown.stages.map((s) => s.components.map((c) => c.id))).toEqual(base.stages.map((s) => s.components.map((c) => c.id)));
            checked++;
          }
        }
      }
    }
    console.log(`detector: ${checked} going-back plans checked against the contract, none applied without consent`);
    expect(checked).toBeGreaterThan(100);
  });
});
