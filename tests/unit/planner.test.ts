import { describe, expect, it } from "vitest";
import { buildPlan } from "@/lib/planner/plan";
import { deriveNeeds } from "@/lib/planner/needs";
import { matchIntent } from "@/lib/intent/matcher";
import { REGISTRY } from "@/domains/payments-ops/registry";
import { ctx, desktop, phone } from "../helpers";
import type { LayoutPlan } from "@/lib/schema";

const plan = (text: string, context = desktop, preferences?: Record<string, number>) =>
  buildPlan({ intent: matchIntent(text), context, preferences });

const ids = (p: LayoutPlan) => p.stages.flatMap((s) => [...s.components, ...(s.context ?? [])].map((c) => c.id));

describe("deriveNeeds", () => {
  it("infers nothing from a plain desktop", () => {
    const n = deriveNeeds(desktop);
    expect([n.motor, n.vision, n.cognitive]).toEqual([0, 0, 0]);
  });
  it("treats touch as a motor need and explains why", () => {
    const n = deriveNeeds(phone);
    expect(n.motor).toBe(1);
    expect(n.situational.coarsePointer).toBe(true);
    expect(n.provenance.some((r) => r.code === "MOTOR_COARSE")).toBe(true);
  });
  it("escalates vision with zoom, and 300% switches charts to tables", () => {
    expect(deriveNeeds(ctx({ zoom: 2 })).vision).toBe(1);
    expect(deriveNeeds(ctx({ zoom: 3 })).vision).toBe(2);
  });
  it("reads struggle from behaviour, not from a label", () => {
    expect(deriveNeeds(ctx({ behavior: { rageClicks: 0, misTaps: 0, dwellMsOnStep: 60_000, backtracks: 0 } })).cognitive).toBe(1);
    expect(deriveNeeds(ctx({ behavior: { rageClicks: 0, misTaps: 0, dwellMsOnStep: 0, backtracks: 4 } })).cognitive).toBe(2);
  });
  it("applies Simulate-context overrides", () => {
    expect(deriveNeeds(ctx({ overrides: { pointer: "coarse", zoom: 3 } })).vision).toBe(2);
  });
});

describe("buildPlan — the brief's worked example", () => {
  const p = plan("Investigate today's failed transactions");

  it("restructures into the flow the brief describes", () => {
    expect(p.stages.map((s) => s.title)).toEqual(["Failed transactions", "Root cause", "Related events", "Resolution"]);
  });
  it("is a split view on a wide screen, with tabs rather than a sidebar", () => {
    expect(p.archetype).toBe("split-detail");
    expect(p.nav).toBe("top-tabs");
  });
  it("leads each step with the task's own panel, not an alphabetical accident", () => {
    expect(p.stages[0].components[0].id).toBe("failed-tx-table");
    expect(p.stages[1].components[0].id).toBe("failure-reasons");
  });

  it("keeps a focused task focused: overview panels move to the drawer with a reason", () => {
    for (const id of ["kpi-strip", "volume-trend", "alerts-feed"]) {
      expect(p.drawer).toContain(id);
      expect(p.reasons.some((r) => r.subject === id && r.code.startsWith("DRAWER"))).toBe(true);
    }
  });

  it("keeps the whole investigation path on screen", () => {
    for (const id of ["failed-tx-table", "failure-reasons", "tx-detail", "related-events", "resolution-actions"]) {
      expect(ids(p)).toContain(id);
    }
  });
  it("demotes what this task does not need, without deleting it", () => {
    expect(p.drawer).toContain("settlements-list");
    expect(p.drawer.length + ids(p).length + p.globals.length).toBe(REGISTRY.length);
  });
  it("explains every decision in plain language", () => {
    expect(p.reasons.length).toBeGreaterThan(3);
    for (const r of p.reasons) expect(r.message.length).toBeGreaterThan(10);
  });
});

describe("buildPlan — structure changes with context, not just size", () => {
  it("a monitoring task on a wide screen is a dashboard with a sidebar", () => {
    const p = plan("show me everything");
    expect(p.archetype).toBe("dashboard");
    expect(p.nav).toBe("sidebar");
  });
  it("the same task on a phone becomes a single column, not a shrunken grid", () => {
    const p = plan("show me everything", phone);
    expect(p.archetype).not.toBe("dashboard");
    expect(p.density).toBe("spacious");
  });
  it("the same intent on a phone becomes a guided sequence", () => {
    const wide = plan("investigate failed transactions");
    const small = plan("investigate failed transactions", phone);
    expect(wide.archetype).toBe("split-detail");
    expect(small.archetype).toBe("focus-flow");
    expect(small.nav).toBe("stepper");
  });
  it("difficulty lowers the budget and so produces more, smaller steps", () => {
    const calm = plan("show me everything");
    const struggling = plan("show me everything", ctx({ behavior: { rageClicks: 1, misTaps: 0, dwellMsOnStep: 60_000, backtracks: 4 } }));
    expect(struggling.stages.length).toBeGreaterThan(calm.stages.length);
    expect(struggling.archetype).toBe("focus-flow");
  });
  it("high zoom turns charts into tables", () => {
    expect(plan("show me everything", ctx({ zoom: 3 })).a11y.preferTables).toBe(true);
    expect(plan("show me everything").a11y.preferTables).toBe(false);
  });
  it("raises contrast when the viewer asks the OS for it", () => {
    expect(plan("show me everything", ctx({ prefersContrast: "more" })).a11y.contrast).toBe("high");
  });
  it("honours reduced motion", () => {
    expect(plan("show me everything", ctx({ reducedMotion: true })).a11y.motion).toBe("reduced");
  });
});

describe("buildPlan — determinism", () => {
  it("same inputs, same plan and same id", () => {
    expect(plan("investigate failures")).toEqual(plan("investigate failures"));
  });
  it("different context, different id", () => {
    expect(plan("investigate failures").id).not.toBe(plan("investigate failures", phone).id);
  });
  it("negative feedback demotes a panel to the drawer", () => {
    const base = plan("what is on fire");
    expect(ids(base)).toContain("kpi-strip");
    const less = plan("what is on fire", desktop, { "kpi-strip": -1 });
    expect(less.drawer).toContain("kpi-strip");
    expect(less.reasons.some((r) => r.subject === "kpi-strip" && /asked for less/.test(r.message))).toBe(true);
  });

  it("feedback can never demote a component the task requires", () => {
    const starved = plan("investigate failed transactions", desktop, {
      "failed-tx-table": -1, "resolution-actions": -1, "failure-reasons": -1, "tx-detail": -1, "related-events": -1,
    });
    for (const id of ["failed-tx-table", "failure-reasons", "tx-detail", "related-events", "resolution-actions"]) {
      expect(ids(starved)).toContain(id);
    }
  });

  it("a density preference is only honoured when nothing else objects", () => {
    expect(plan("show me everything", desktop, { __density: 1 }).density).toBe("compact");
    expect(plan("show me everything", phone, { __density: 1 }).density).toBe("spacious");
  });
});
