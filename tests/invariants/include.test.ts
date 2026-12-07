import { describe, expect, it } from "vitest";
import { buildPlan } from "@/lib/planner/plan";
import { checkContract } from "@/lib/planner/validate";
import { placements, DRAWER_PLACE } from "@/lib/diff/tree";
import type { ContextSnapshot } from "@/lib/schema";
import { PAYMENTS_INTENT_IDS } from "@/domains/payments-ops/intents";
import { ctx, desktop, phone } from "../helpers";

/**
 * U2: anything in the drawer can be brought back, and doing so never breaks
 * the Morph Contract. Checked for every drawer item of every intent, in
 * contexts that produce different budgets and archetypes.
 */
const CONTEXTS: [string, ContextSnapshot][] = [
  ["desktop", desktop],
  ["phone", phone],
  ["300% zoom", ctx({ zoom: 3 })],
  ["overloaded", ctx({ behavior: { rageClicks: 1, misTaps: 0, dwellMsOnStep: 60_000, backtracks: 4 } })],
];

describe("bring back from the drawer (U2)", () => {
  let cases = 0;
  for (const intentId of PAYMENTS_INTENT_IDS) {
    for (const [name, context] of CONTEXTS) {
      it(`${intentId} / ${name}: every drawer item can be brought back safely`, () => {
        const intent = { intentId, confidence: 1, slots: {}, source: "scenario" as const };
        const base = buildPlan({ intent, context });
        for (const id of base.drawer) {
          const plan = buildPlan({ intent, context, include: [id] });
          const contract = checkContract(plan);
          expect(contract.ok, `${id}: ${contract.checks.filter((c) => !c.ok).map((c) => c.detail).join("; ")}`).toBe(true);
          expect(placements(plan).get(id), id).not.toBe(DRAWER_PLACE);
          expect(plan.reasons.some((r) => r.code === "ASKED" && r.subject === id)).toBe(true);
          expect(plan.inputs.include).toEqual([id]);
          cases++;
        }
      });
    }
  }
  it("covered a meaningful number of cases", () => {
    expect(cases).toBeGreaterThan(20);
    console.log(`bring-back: ${cases} drawer items brought back, all within the contract`);
  });
});

describe("why-not coverage (U2)", () => {
  it("every drawer item, in every intent and context, has its own planner reason", () => {
    for (const intentId of PAYMENTS_INTENT_IDS) {
      for (const [name, context] of CONTEXTS) {
        const plan = buildPlan({ intent: { intentId, confidence: 1, slots: {}, source: "scenario" }, context });
        for (const id of plan.drawer) {
          const reason = plan.reasons.find((r) => r.subject === id && r.code.startsWith("DRAWER_"));
          expect(reason, `${intentId}/${name}: ${id} has no drawer reason`).toBeDefined();
        }
      }
    }
  });
});

describe("why coverage (T13)", () => {
  it("every on-screen component has at least one planner reason", () => {
    for (const intentId of PAYMENTS_INTENT_IDS) {
      for (const [name, context] of CONTEXTS) {
        const plan = buildPlan({ intent: { intentId, confidence: 1, slots: {}, source: "scenario" }, context });
        const onScreen = [
          ...plan.stages.flatMap((s) => [...s.components, ...(s.context ?? [])].map((c) => c.id)),
          ...plan.globals.map((g) => g.id),
        ];
        for (const id of onScreen) {
          expect(plan.reasons.some((r) => r.subject === id), `${intentId}/${name}: ${id} has no reason`).toBe(true);
        }
      }
    }
  });
});
