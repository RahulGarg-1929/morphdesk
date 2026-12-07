import { describe, expect, it } from "vitest";
import { buildPlan } from "@/lib/planner/plan";
import { checkContract } from "@/lib/planner/validate";
import { matchIntent } from "@/lib/intent/matcher";
import { placements, DRAWER_PLACE } from "@/lib/diff/tree";
import type { ContextSnapshot, IntentPlan, LayoutPlan } from "@/lib/schema";
import { CLAIMS_REGISTRY } from "@/domains/claims-intake/registry";
import { CLAIMS_DEFAULT_INTENT, CLAIMS_INTENTS, CLAIMS_INTENT_IDS } from "@/domains/claims-intake/intents";
import { REGISTRY as PAYMENTS_REGISTRY } from "@/domains/payments-ops/registry";
import { ctx, desktop, phone } from "../helpers";

/**
 * Claims intake, the second domain, through the unchanged planner and the
 * unchanged Morph Contract. Same rules, a different registry: this is what
 * "a new domain is a folder" has to mean in practice.
 */
const intentOf = (id: IntentPlan["intentId"]): IntentPlan => ({ intentId: id, confidence: 1, slots: {}, source: "scenario" });
const plan = (id: string, context: ContextSnapshot, extra: { include?: string[]; preferences?: Record<string, number> } = {}) =>
  buildPlan({ intent: intentOf(id), context, registry: CLAIMS_REGISTRY, intents: CLAIMS_INTENTS, ...extra });
const contract = (p: LayoutPlan) => checkContract(p, CLAIMS_REGISTRY);
const failed = (p: LayoutPlan) => contract(p).checks.filter((c) => !c.ok).map((c) => `${c.id} ${c.detail}`);
const ids = (p: LayoutPlan) => p.stages.flatMap((s) => [...s.components, ...(s.context ?? [])].map((c) => c.id));

const CONTEXTS: [string, ContextSnapshot][] = [
  ["desktop", desktop],
  ["phone", phone],
  ["300% zoom", ctx({ zoom: 3 })],
  ["keyboard-only", ctx({ keyboardOnly: true })],
  ["overloaded", ctx({ behavior: { rageClicks: 1, misTaps: 0, dwellMsOnStep: 60_000, backtracks: 4 } })],
];

describe("claims intake — golden scenarios", () => {
  for (const intentId of CLAIMS_INTENT_IDS) {
    for (const [name, context] of CONTEXTS) {
      it(`${intentId} / ${name} satisfies every rule and is stable`, () => {
        const p = plan(intentId, context);
        expect(failed(p)).toEqual([]);
        expect(plan(intentId, context)).toEqual(p);
      });
    }
  }

  it("triage on a desktop becomes the four-step split view, in task order", () => {
    const p = plan("triage_claim", desktop);
    expect(p.archetype).toBe("split-detail");
    expect(p.nav).toBe("top-tabs");
    expect(p.stages.map((s) => s.title)).toEqual(["Pick a claim", "Check details and documents", "Risk signals", "Decide"]);
    expect(p.stages[0].components[0].id).toBe("claims-queue");
  });

  it("the same task on a phone becomes a guided sequence with large targets", () => {
    const p = plan("triage_claim", phone);
    expect(p.archetype).toBe("focus-flow");
    expect(p.a11y.minTargetPx).toBeGreaterThanOrEqual(44);
  });

  it("the overview on a desktop is a dashboard, and triage-only panels wait in the drawer with a reason", () => {
    const p = plan("claims_overview", desktop);
    expect(p.archetype).toBe("dashboard");
    expect(ids(p)).toEqual(expect.arrayContaining(["intake-summary", "claims-queue", "recent-decisions"]));
    expect(p.drawer).toContain("triage-decision");
    for (const id of p.drawer) expect(p.reasons.some((r) => r.subject === id && r.code.startsWith("DRAWER_")), id).toBe(true);
  });

  it("the decision step is never first, even when someone asks for it from the drawer (I5)", () => {
    const p = plan("claims_overview", desktop, { include: ["triage-decision"] });
    expect(failed(p)).toEqual([]);
    expect(p.stages[0].components[0].id).not.toBe("triage-decision");
  });

  it("a claims plan only ever names claims components", () => {
    const known = new Set(CLAIMS_REGISTRY.map((s) => s.id));
    for (const intentId of CLAIMS_INTENT_IDS) {
      const p = plan(intentId, desktop);
      for (const id of [...ids(p), ...p.globals.map((g) => g.id), ...p.drawer]) expect(known.has(id), id).toBe(true);
    }
  });

  it("the contract checks the domain it is given: the wrong registry fails I1 and I11", () => {
    const wrong = checkContract(plan("triage_claim", desktop), PAYMENTS_REGISTRY);
    const bad = wrong.checks.filter((c) => !c.ok).map((c) => c.id);
    expect(bad).toEqual(expect.arrayContaining(["I11"]));
    expect(wrong.ok).toBe(false);
  });
});

describe("claims intake — catches real breakage", () => {
  const good = plan("triage_claim", desktop);
  const broken = (mutate: (p: LayoutPlan) => void) => {
    const p = structuredClone(good);
    mutate(p);
    return contract(p).checks.filter((c) => !c.ok).map((c) => c.id);
  };
  it("fails I1 when the decision step is dropped", () => {
    expect(broken((p) => { p.stages = p.stages.filter((s) => s.id !== "decide"); p.drawer.push("triage-decision"); })).toContain("I1");
  });
  it("fails I2 when the decision comes before the documents it needs", () => {
    expect(broken((p) => { p.stages.reverse(); })).toContain("I2");
  });
  it("fails I11 when a component vanishes instead of going to the drawer", () => {
    expect(broken((p) => { p.drawer = []; })).toContain("I11");
  });
});

describe("claims intake — fuzz", () => {
  it("holds across thousands of random context, need and intent combinations", () => {
    let seed = 20261207;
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
      for (const spec of CLAIMS_REGISTRY) if (rnd() < 0.3) preferences[spec.id] = rnd() * 2 - 1;
      const include = CLAIMS_REGISTRY.filter(() => rnd() < 0.1).map((s) => s.id);
      const intentId = pick(CLAIMS_INTENT_IDS);
      const p = plan(intentId, context, { preferences, include });
      seen.add(`${p.archetype}/${p.nav}/${p.density}`);
      const bad = failed(p);
      if (bad.length > 0) failures.push(`${intentId} ${JSON.stringify(context.viewport)} zoom=${context.zoom}: ${bad.join(", ")}`);
    }
    console.log(`fuzz: claims-intake, ${RUNS} plans checked, ${failures.length} contract violations, ${seen.size} distinct layout shapes produced`);
    expect(failures.slice(0, 3)).toEqual([]);
    expect(seen.size).toBeGreaterThan(4);
  });
});

describe("claims intake — drawer and why", () => {
  it("every drawer item can be brought back without breaking the contract", () => {
    let cases = 0;
    for (const intentId of CLAIMS_INTENT_IDS) {
      for (const [name, context] of CONTEXTS) {
        for (const id of plan(intentId, context).drawer) {
          const p = plan(intentId, context, { include: [id] });
          expect(failed(p), `${intentId}/${name}/${id}`).toEqual([]);
          expect(placements(p).get(id)).not.toBe(DRAWER_PLACE);
          cases++;
        }
      }
    }
    expect(cases).toBeGreaterThan(5);
  });

  it("every on-screen component has a planner reason", () => {
    for (const intentId of CLAIMS_INTENT_IDS) {
      for (const [, context] of CONTEXTS) {
        const p = plan(intentId, context);
        for (const id of [...ids(p), ...p.globals.map((g) => g.id)]) expect(p.reasons.some((r) => r.subject === id), id).toBe(true);
      }
    }
  });
});

describe("claims intake — intent matching", () => {
  const match = (text: string) => matchIntent(text, CLAIMS_INTENTS, CLAIMS_DEFAULT_INTENT);
  it.each([
    ["Triage a new claim", "triage_claim"],
    ["which claims are missing documents", "triage_claim"],
    ["assess this claim for fraud risk", "triage_claim"],
    ["Show me the claims queue", "claims_overview"],
    ["how many claims are waiting", "claims_overview"],
  ])("%s -> %s", (text, expected) => {
    const r = match(text);
    expect(r.clarify).toBeUndefined();
    expect(r.intentId).toBe(expected);
  });

  it("never returns another domain's intent, whatever is typed", () => {
    for (const text of ["Investigate today's failed transactions", "reconcile settlements", "", "asdf", "🙂"]) {
      const r = match(text);
      expect(CLAIMS_INTENT_IDS).toContain(r.intentId);
      for (const id of r.clarify ?? []) expect(CLAIMS_INTENT_IDS).toContain(id);
      expect(failed(buildPlan({ intent: r, context: desktop, registry: CLAIMS_REGISTRY, intents: CLAIMS_INTENTS }))).toEqual([]);
    }
  });
});
