import { describe, expect, it } from "vitest";
import { PAYMENTS_INTENT_IDS } from "@/domains/payments-ops/intents";
import {
  ComponentSpecSchema,
  ContextSnapshotSchema,
  IntentPlanSchema,
  LayoutPlanSchema,
  intentPlanSchemaFor,
  type LayoutPlan,
} from "@/lib/schema";

const spec = {
  id: "failed-tx-table",
  title: "Failed transactions",
  region: "primary",
  provides: ["failed-tx-list"],
  requires: [],
  relevance: { investigate_failures: 1 },
  requiredFor: ["investigate_failures"],
  cost: 3,
  interactiveCount: 4,
  densities: ["compact", "comfortable", "spacious"],
};

const ctx = {
  viewport: { w: 1280, h: 800 },
  zoom: 1,
  pointer: "fine",
  keyboardOnly: false,
  reducedMotion: false,
  prefersContrast: "no-preference",
  forcedColors: false,
  saveData: null,
  behavior: { rageClicks: 0, misTaps: 0, dwellMsOnStep: 0, backtracks: 0 },
};

const intent = {
  intentId: "investigate_failures",
  confidence: 0.9,
  slots: { timeframe: "today" },
  source: "scenario",
};

const needs = {
  motor: 0,
  vision: 0,
  cognitive: 0,
  situational: { narrow: false, lowBandwidth: false, coarsePointer: false },
  provenance: [],
};

const plan: LayoutPlan = {
  id: "abc123",
  archetype: "split-detail",
  nav: "top-tabs",
  density: "comfortable",
  stages: [
    {
      id: "s1",
      title: "Failed transactions",
      components: [{ id: "failed-tx-table", density: "comfortable", emphasis: "primary" }],
    },
  ],
  globals: [],
  drawer: ["volume-trend"],
  a11y: { minTargetPx: 24, contrast: "normal", motion: "full", landmarks: ["main", "nav"], preferTables: false },
  reasons: [{ code: "ARCH_SPLIT", subject: "plan", message: "Wide screen and a flow intent: split view." }],
  inputs: { intent: intent as LayoutPlan["inputs"]["intent"], needs: needs as LayoutPlan["inputs"]["needs"], ctxHash: "h1" },
};

describe("ComponentSpecSchema", () => {
  it("accepts a valid spec", () => {
    expect(ComponentSpecSchema.safeParse(spec).success).toBe(true);
  });
  it("rejects non-kebab ids, bad cost and malformed intent ids", () => {
    expect(ComponentSpecSchema.safeParse({ ...spec, id: "FailedTx" }).success).toBe(false);
    expect(ComponentSpecSchema.safeParse({ ...spec, cost: 9 }).success).toBe(false);
    expect(ComponentSpecSchema.safeParse({ ...spec, requiredFor: ["Not-An-Id"] }).success).toBe(false);
    // Unknown-but-well-formed intents are caught per domain: tests/unit/registry.test.ts.
  });
});

describe("ContextSnapshotSchema", () => {
  it("accepts a valid snapshot and partial overrides", () => {
    expect(ContextSnapshotSchema.safeParse(ctx).success).toBe(true);
    expect(
      ContextSnapshotSchema.safeParse({ ...ctx, overrides: { zoom: 3, pointer: "coarse" } }).success,
    ).toBe(true);
  });
  it("rejects impossible values", () => {
    expect(ContextSnapshotSchema.safeParse({ ...ctx, zoom: 0 }).success).toBe(false);
    expect(ContextSnapshotSchema.safeParse({ ...ctx, pointer: "mouse" }).success).toBe(false);
  });
});

describe("IntentPlanSchema", () => {
  it("accepts valid and rejects unknown intent ids (LLM output safety)", () => {
    const forPayments = intentPlanSchemaFor(PAYMENTS_INTENT_IDS);
    expect(forPayments.safeParse(intent).success).toBe(true);
    expect(forPayments.safeParse({ ...intent, intentId: "delete_everything" }).success).toBe(false);
    expect(forPayments.safeParse({ ...intent, clarify: ["delete_everything"] }).success).toBe(false);
    expect(forPayments.safeParse({ ...intent, confidence: 1.4 }).success).toBe(false);
    // The shared schema only checks the shape; ids are owned by each domain.
    expect(IntentPlanSchema.safeParse({ ...intent, intentId: "Drop Table" }).success).toBe(false);
  });
});

describe("LayoutPlanSchema", () => {
  it("accepts a valid plan", () => {
    expect(LayoutPlanSchema.safeParse(plan).success).toBe(true);
  });
  it("rejects a plan with no stages or a bad archetype", () => {
    expect(LayoutPlanSchema.safeParse({ ...plan, stages: [] }).success).toBe(false);
    expect(LayoutPlanSchema.safeParse({ ...plan, archetype: "carousel" }).success).toBe(false);
  });
});
