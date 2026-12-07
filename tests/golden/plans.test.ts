import { describe, expect, it } from "vitest";
import { buildPlan } from "@/lib/planner/plan";
import { checkContract } from "@/lib/planner/validate";
import { matchIntent } from "@/lib/intent/matcher";
import type { ContextSnapshot, IntentPlan, LayoutPlan } from "@/lib/schema";
import { ctx, desktop, phone } from "../helpers";

/**
 * Golden plans (T08). The fuzz proves no plan breaks the rules; these pin what
 * the key tasks actually look like, so an innocent-looking change to scoring
 * or splitting cannot quietly reshape the hero demo. Each scenario's plan is
 * stored, readable, in tests/golden/plans/<name>.json. Covers the five
 * scenarios in ARCHITECTURE §16 plus each task on desktop and phone.
 *
 * If a change is meant to alter a layout: run `npx vitest run tests/golden -u`,
 * read the JSON diff, and commit it with the reason. Never update blindly.
 */

// What a click on a task button sends (app/console.tsx chooseIntent).
const chip = (intentId: IntentPlan["intentId"]): IntentPlan => ({ intentId, confidence: 1, slots: {}, source: "scenario" });
// The brief's own sentence, typed: goes through the real matcher.
const hero = () => matchIntent("Investigate today's failed transactions");

const keyboard = ctx({ keyboardOnly: true });
const zoom300 = ctx({ viewport: { w: 1440, h: 900 }, zoom: 3 });
// Repeated backtracking: the strongest cognitive signal the planner reads.
const struggling = ctx({ behavior: { rageClicks: 0, misTaps: 0, dwellMsOnStep: 0, backtracks: 4 } });

const SCENARIOS: { name: string; intent: () => IntentPlan; context: ContextSnapshot }[] = [
  { name: "hero-typed-desktop", intent: hero, context: desktop },
  { name: "hero-typed-phone", intent: hero, context: phone },
  { name: "hero-typed-keyboard", intent: hero, context: keyboard },
  { name: "hero-typed-zoom-300", intent: hero, context: zoom300 },
  { name: "overview-desktop", intent: () => chip("monitor_overview"), context: desktop },
  { name: "overview-phone", intent: () => chip("monitor_overview"), context: phone },
  { name: "reconcile-desktop", intent: () => chip("reconcile_settlement"), context: desktop },
  { name: "reconcile-phone", intent: () => chip("reconcile_settlement"), context: phone },
  { name: "reconcile-keyboard", intent: () => chip("reconcile_settlement"), context: keyboard },
  { name: "dispute-desktop", intent: () => chip("handle_dispute"), context: desktop },
  { name: "dispute-phone", intent: () => chip("handle_dispute"), context: phone },
  { name: "dispute-struggling", intent: () => chip("handle_dispute"), context: struggling },
  { name: "triage-desktop", intent: () => chip("triage_alerts"), context: desktop },
  { name: "triage-phone", intent: () => chip("triage_alerts"), context: phone },
];

/** The parts of a plan a person would notice, in reading order. */
function summarize(plan: LayoutPlan) {
  const contract = checkContract(plan);
  return {
    id: plan.id,
    intent: plan.inputs.intent.intentId,
    archetype: plan.archetype,
    nav: plan.nav,
    density: plan.density,
    stages: plan.stages.map((s) => ({
      title: s.title,
      components: s.components.map((c) => `${c.id} (${c.emphasis})`),
      ...(s.context?.length ? { context: s.context.map((c) => c.id) } : {}),
    })),
    globals: plan.globals.map((g) => g.id),
    drawer: plan.drawer,
    a11y: plan.a11y,
    needs: { motor: plan.inputs.needs.motor, vision: plan.inputs.needs.vision, cognitive: plan.inputs.needs.cognitive },
    contract: `${contract.passed}/${contract.total}`,
    reasons: plan.reasons.map((r) => `${r.code} ${r.subject}`),
  };
}

describe("golden plans", () => {
  for (const s of SCENARIOS) {
    it(s.name, async () => {
      const plan = buildPlan({ intent: s.intent(), context: s.context });
      // Same inputs, same plan (I6), before comparing with the stored one.
      expect(buildPlan({ intent: s.intent(), context: s.context }).id).toBe(plan.id);
      expect(checkContract(plan).ok).toBe(true);
      await expect(JSON.stringify(summarize(plan), null, 2) + "\n").toMatchFileSnapshot(`./plans/${s.name}.json`);
    });
  }

  // The brief's example, stated in words as well as in the stored file, so a
  // reader does not have to open JSON to see the hero demo is pinned.
  it("hero demo on a desktop is the brief's four steps in a split view", () => {
    const plan = buildPlan({ intent: hero(), context: desktop });
    expect(plan.inputs.intent.intentId).toBe("investigate_failures");
    expect(plan.archetype).toBe("split-detail");
    expect(plan.stages.map((s) => s.title)).toEqual(["Failed transactions", "Root cause", "Related events", "Resolution"]);
  });
});
