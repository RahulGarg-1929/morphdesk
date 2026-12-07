import { describe, expect, it } from "vitest";
import { COMPONENTS, REGISTRY, getSpec, validateRegistry } from "@/domains/payments-ops/registry";
import { INTENTS, PAYMENTS_INTENT_IDS } from "@/domains/payments-ops/intents";
import { ROWS_PER_DENSITY, TARGET_PX } from "@/ui/density";

describe("registry", () => {
  it("every spec passes the schema", () => {
    expect(() => validateRegistry()).not.toThrow();
  });

  it("ids are unique and every spec has a component, and vice versa", () => {
    const ids = REGISTRY.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => typeof COMPONENTS[id] === "function")).toBe(true);
    expect(Object.keys(COMPONENTS).sort()).toEqual([...ids].sort());
  });

  it("every required capability is provided by some component", () => {
    const provided = new Set(REGISTRY.flatMap((s) => s.provides));
    for (const spec of REGISTRY) {
      for (const need of spec.requires) {
        expect(provided.has(need), `${spec.id} requires "${need}" which nothing provides`).toBe(true);
      }
    }
  });

  it("no component requires a capability it also provides (no self-cycle)", () => {
    for (const spec of REGISTRY) {
      expect(spec.requires.some((r) => spec.provides.includes(r))).toBe(false);
    }
  });

  it("the intent catalogue and the id list agree", () => {
    expect(INTENTS.map((i) => i.id).sort()).toEqual([...PAYMENTS_INTENT_IDS].sort());
  });

  // Intent ids are plain strings in the shared schema now (each domain declares
  // its own), so a typo in relevance or requiredFor is caught here, not by tsc.
  it("relevance and requiredFor name only this domain's intents", () => {
    const known = new Set<string>(PAYMENTS_INTENT_IDS);
    for (const spec of REGISTRY) {
      for (const intent of [...Object.keys(spec.relevance), ...spec.requiredFor]) {
        expect(known.has(intent), `${spec.id} names unknown intent "${intent}"`).toBe(true);
      }
    }
  });

  it("every intent has at least one required component, so no plan can be empty", () => {
    for (const intent of PAYMENTS_INTENT_IDS) {
      expect(REGISTRY.some((s) => s.requiredFor.includes(intent)), `no component is required for ${intent}`).toBe(true);
    }
  });

  it("a required component is always relevant to the intent that requires it", () => {
    for (const spec of REGISTRY) {
      for (const intent of spec.requiredFor) {
        expect((spec.relevance[intent] ?? 0) > 0, `${spec.id} is required for ${intent} but has no relevance`).toBe(true);
      }
    }
  });

  it("the investigate flow can be ordered: each step's needs come from an earlier step", () => {
    const flow = ["failed-tx-table", "failure-reasons", "tx-detail", "related-events", "resolution-actions"];
    const satisfied = new Set<string>();
    for (const id of flow) {
      const spec = getSpec(id)!;
      for (const need of spec.requires) {
        expect(satisfied.has(need), `${id} needs "${need}" before it is provided`).toBe(true);
      }
      for (const p of spec.provides) satisfied.add(p);
    }
  });

  it("every component supports all three densities", () => {
    for (const spec of REGISTRY) expect(spec.densities).toHaveLength(3);
  });

  it("destructive components are declared, and resolution-actions is one", () => {
    expect(getSpec("resolution-actions")?.destructive).toBe(true);
  });
});

describe("density tokens", () => {
  it("target sizes meet WCAG 2.2 SC 2.5.8 (24px) and rise with density", () => {
    expect(TARGET_PX.compact).toBeGreaterThanOrEqual(24);
    expect(TARGET_PX.comfortable).toBeGreaterThan(TARGET_PX.compact);
    expect(TARGET_PX.spacious).toBeGreaterThanOrEqual(44); // SC 2.5.5 enhanced
  });
  it("row counts fall as density rises, keeping load down", () => {
    expect(ROWS_PER_DENSITY.compact).toBeGreaterThan(ROWS_PER_DENSITY.comfortable);
    expect(ROWS_PER_DENSITY.comfortable).toBeGreaterThan(ROWS_PER_DENSITY.spacious);
  });
});
