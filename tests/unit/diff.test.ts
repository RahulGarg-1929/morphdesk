import { describe, expect, it } from "vitest";
import { DRAWER_PLACE, diffPlans, isEmptyDiff, placements } from "@/lib/diff/tree";
import { buildPlan } from "@/lib/planner/plan";
import { REGISTRY } from "@/domains/payments-ops/registry";
import { desktop, phone } from "../helpers";
import type { ContextSnapshot, IntentPlan } from "@/lib/schema";

const planFor = (id: IntentPlan["intentId"], context: ContextSnapshot = desktop) =>
  buildPlan({ intent: { intentId: id, confidence: 1, slots: {}, source: "scenario" }, context });

describe("tree diff", () => {
  it("every registry component has exactly one place in every plan", () => {
    for (const id of ["monitor_overview", "investigate_failures", "handle_dispute"] as const) {
      const where = placements(planFor(id));
      for (const spec of REGISTRY) expect(where.has(spec.id), `${spec.id} in ${id}`).toBe(true);
    }
  });

  it("a plan diffed with itself is empty", () => {
    const p = planFor("investigate_failures");
    const d = diffPlans(p, p);
    expect(isEmptyDiff(d)).toBe(true);
    expect(d.kept).toBe([...placements(p).values()].filter((w) => w !== DRAWER_PLACE).length);
  });

  it("the hero morph: overview -> investigate adds, demotes and changes the archetype", () => {
    const d = diffPlans(planFor("monitor_overview"), planFor("investigate_failures"));
    expect(d.archetype).toEqual(["dashboard", "split-detail"]);
    expect(d.demoted.length).toBeGreaterThan(0);
    // Every change is accounted for: the four lists cover every component once.
    const total = d.added.length + d.moved.length + d.demoted.length + d.kept;
    const unchangedDrawer = [...placements(planFor("investigate_failures")).values()].filter((w) => w === DRAWER_PLACE).length - d.demoted.length;
    expect(total + unchangedDrawer).toBe(REGISTRY.length);
  });

  it("matches the plans' own drawers exactly", () => {
    const from = planFor("monitor_overview");
    const to = planFor("investigate_failures");
    const d = diffPlans(from, to);
    const expected = to.drawer.filter((id) => !from.drawer.includes(id)).sort();
    expect(d.demoted.map((x) => x.id).sort()).toEqual(expected);
  });

  it("same task on a phone reports the archetype change, no lost components", () => {
    const d = diffPlans(planFor("investigate_failures"), planFor("investigate_failures", phone));
    expect(d.archetype?.[1]).toBe("focus-flow");
    for (const x of [...d.added, ...d.moved]) expect(x.to).not.toBe(DRAWER_PLACE);
  });
});
