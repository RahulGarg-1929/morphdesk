import { describe, expect, it } from "vitest";
import { buildPlan } from "@/lib/planner/plan";
import { checkContract, safePlan } from "@/lib/planner/validate";
import { matchIntent } from "@/lib/intent/matcher";
import type { ContextSnapshot, IntentPlan, LayoutPlan } from "@/lib/schema";
import { PAYMENTS_INTENT_IDS } from "@/domains/payments-ops/intents";
import { REGISTRY } from "@/domains/payments-ops/registry";
import { ctx, desktop, phone } from "../helpers";

const intentOf = (id: IntentPlan["intentId"]): IntentPlan => ({
  intentId: id, confidence: 1, slots: {}, source: "scenario",
});

describe("Morph Contract — golden scenarios", () => {
  const scenarios: [string, IntentPlan["intentId"], ContextSnapshot][] = [
    ["desktop · investigate", "investigate_failures", desktop],
    ["phone · investigate", "investigate_failures", phone],
    ["300% zoom · investigate", "investigate_failures", ctx({ zoom: 3 })],
    ["keyboard-only · reconcile", "reconcile_settlement", ctx({ keyboardOnly: true })],
    ["struggling · dispute", "handle_dispute", ctx({ behavior: { rageClicks: 2, misTaps: 3, dwellMsOnStep: 90_000, backtracks: 4 } })],
    ["desktop · overview", "monitor_overview", desktop],
    ["forced colours · triage", "triage_alerts", ctx({ forcedColors: true })],
    ["data saver · overview", "monitor_overview", ctx({ saveData: true })],
  ];

  it.each(scenarios)("%s satisfies every rule", (_name, intentId, context) => {
    const result = checkContract(buildPlan({ intent: intentOf(intentId), context }));
    const failed = result.checks.filter((c) => !c.ok).map((c) => `${c.id} ${c.title}: ${c.detail}`);
    expect(failed, failed.join(" | ")).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it.each(scenarios)("%s is stable: replanning gives the identical plan", (_n, intentId, context) => {
    expect(buildPlan({ intent: intentOf(intentId), context })).toEqual(buildPlan({ intent: intentOf(intentId), context }));
  });

  it("reports which rules ran, so the badge can never overstate", () => {
    const r = checkContract(buildPlan({ intent: intentOf("investigate_failures"), context: desktop }));
    expect(r.total).toBe(r.checks.length);
    expect(r.passed).toBe(r.checks.filter((c) => c.ok).length);
    expect(r.checks.map((c) => c.id)).not.toContain("I10"); // contributed by the morph controller
  });
});

describe("Morph Contract — catches real breakage", () => {
  const good = buildPlan({ intent: intentOf("investigate_failures"), context: desktop });

  const broken = (mutate: (p: LayoutPlan) => LayoutPlan) => checkContract(mutate(structuredClone(good)));

  it("fails I1 when a required component is dropped", () => {
    const r = broken((p) => {
      p.stages[0].components = p.stages[0].components.filter((c) => c.id !== "failed-tx-table");
      return p;
    });
    expect(r.checks.find((c) => c.id === "I1")?.ok).toBe(false);
  });

  it("fails I3 when a step is overloaded", () => {
    const r = broken((p) => {
      p.stages[0].components = REGISTRY.filter((s) => s.region !== "global").map((s) => ({ id: s.id, density: "comfortable", emphasis: "normal" }));
      return p;
    });
    expect(r.checks.find((c) => c.id === "I3")?.ok).toBe(false);
  });

  it("fails I4 when targets are too small for the stated motor need", () => {
    const r = broken((p) => {
      p.inputs.needs.motor = 2;
      p.a11y.minTargetPx = 24;
      return p;
    });
    expect(r.checks.find((c) => c.id === "I4")?.ok).toBe(false);
  });

  it("fails I5 when a destructive action is put first", () => {
    const r = broken((p) => {
      p.stages[0].components.unshift({ id: "resolution-actions", density: "comfortable", emphasis: "primary" });
      return p;
    });
    expect(r.checks.find((c) => c.id === "I5")?.ok).toBe(false);
  });

  it("fails I6 when the plan is edited after it was built", () => {
    const r = broken((p) => {
      p.density = "compact";
      return p;
    });
    expect(r.checks.find((c) => c.id === "I6")?.ok).toBe(false);
  });

  it("fails I7 when a component is placed twice", () => {
    const r = broken((p) => {
      p.stages[1].components.push(p.stages[0].components[0]);
      return p;
    });
    expect(r.checks.find((c) => c.id === "I7")?.ok).toBe(false);
  });

  it("fails I7 when a step and the always-available row both show a component", () => {
    const r = broken((p) => {
      p.stages[0].components.push({ ...p.globals[0] });
      return p;
    });
    expect(r.checks.find((c) => c.id === "I7")?.ok).toBe(false);
  });

  // Found Dec 8: reconciling put Export in its last step and in the global row.
  it("reconcile shows Export once, in its step, on every device", () => {
    for (const context of [desktop, phone, ctx({ keyboardOnly: true }), ctx({ behavior: { rageClicks: 0, misTaps: 0, dwellMsOnStep: 0, backtracks: 4 } })]) {
      const plan = buildPlan({ intent: intentOf("reconcile_settlement"), context });
      const inSteps = plan.stages.flatMap((s) => [...s.components, ...(s.context ?? [])].map((c) => c.id));
      expect(inSteps.filter((id) => id === "quick-export")).toHaveLength(1);
      expect(plan.globals.map((g) => g.id)).not.toContain("quick-export");
      expect(checkContract(plan).ok).toBe(true);
    }
  });

  it("fails I11 when a component vanishes instead of going to the drawer", () => {
    const r = broken((p) => {
      p.drawer = [];
      return p;
    });
    expect(r.checks.find((c) => c.id === "I11")?.ok).toBe(false);
  });

  it("falls back to the last good plan rather than rendering a broken one", () => {
    const bad = structuredClone(good);
    bad.stages[0].components = [];
    const { plan, usedFallback } = safePlan(bad, good);
    expect(usedFallback).toBe(true);
    expect(plan.id).toBe(good.id);
  });
});

/**
 * The claim this project makes is that the contract holds for every plan, not
 * for the handful we happened to demo. This exercises the whole input space.
 * It proves our own rules hold — not that real users perform better.
 */
describe("Morph Contract — fuzz", () => {
  it("holds across thousands of random context, need and intent combinations", () => {
    let seed = 20261204;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];

    const failures: string[] = [];
    const seen = new Set<string>();
    const RUNS = 2500;

    for (let i = 0; i < RUNS; i++) {
      const context: ContextSnapshot = {
        viewport: { w: Math.round(320 + rnd() * 1600), h: Math.round(480 + rnd() * 800) },
        zoom: pick([1, 1, 1.25, 1.5, 2, 2.5, 3, 4]),
        pointer: pick(["fine", "coarse"] as const),
        keyboardOnly: rnd() < 0.25,
        reducedMotion: rnd() < 0.3,
        prefersContrast: pick(["no-preference", "more"] as const),
        forcedColors: rnd() < 0.15,
        saveData: pick([null, true, false]),
        behavior: {
          rageClicks: Math.floor(rnd() * 5),
          misTaps: Math.floor(rnd() * 5),
          dwellMsOnStep: Math.floor(rnd() * 120_000),
          backtracks: Math.floor(rnd() * 6),
        },
      };
      const preferences: Record<string, number> = {};
      for (const spec of REGISTRY) if (rnd() < 0.3) preferences[spec.id] = rnd() * 2 - 1;
      if (rnd() < 0.3) preferences.__density = rnd() * 2 - 1;

      const intent = intentOf(pick(PAYMENTS_INTENT_IDS));
      const plan = buildPlan({ intent, context, preferences });
      const result = checkContract(plan);
      seen.add(`${plan.archetype}/${plan.nav}/${plan.density}`);
      if (!result.ok) {
        failures.push(
          `${intent.intentId} ${JSON.stringify(context.viewport)} zoom=${context.zoom}: ` +
            result.checks.filter((c) => !c.ok).map((c) => `${c.id}(${c.detail})`).join(", "),
        );
      }
    }

    // Printed so the number in the demo and the README is a measured one.
    console.log(`fuzz: ${RUNS} plans checked, ${failures.length} contract violations, ${seen.size} distinct layout shapes produced`);
    expect(failures.slice(0, 3)).toEqual([]);
    expect(seen.size).toBeGreaterThan(5);
  });

  it("free-text intents from the matcher also always satisfy the contract", () => {
    const texts = [
      "Investigate today's failed transactions", "why are payments failing", "reconcile settlements",
      "chargeback evidence due tomorrow", "what is on fire", "show me everything", "",
      "asdfghjkl", "🙂", "<script>alert(1)</script>", "SELECT * FROM transactions", "a".repeat(600),
    ];
    for (const text of texts) {
      for (const context of [desktop, phone, ctx({ zoom: 3 }), ctx({ behavior: { rageClicks: 3, misTaps: 3, dwellMsOnStep: 99_000, backtracks: 5 } })]) {
        const result = checkContract(buildPlan({ intent: matchIntent(text), context }));
        expect(result.ok, `${JSON.stringify(text)}: ${result.checks.filter((c) => !c.ok).map((c) => c.id + " " + c.detail).join(", ")}`).toBe(true);
      }
    }
  });
});
