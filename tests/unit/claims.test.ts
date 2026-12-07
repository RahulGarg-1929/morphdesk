import { describe, expect, it } from "vitest";
import { CLAIMS_COMPONENTS, CLAIMS_REGISTRY, validateClaimsRegistry } from "@/domains/claims-intake/registry";
import { CLAIMS_INTENTS, CLAIMS_INTENT_IDS } from "@/domains/claims-intake/intents";
import { canFastTrack, generateClaims, missingDocs, riskSignals, type Claim } from "@/domains/claims-intake/data";

const NOW = new Date("2026-12-07T06:00:00Z");

describe("claims registry", () => {
  it("passes the shared schema", () => {
    expect(() => validateClaimsRegistry()).not.toThrow();
  });

  it("every spec has a component, and vice versa", () => {
    expect(Object.keys(CLAIMS_COMPONENTS).sort()).toEqual(CLAIMS_REGISTRY.map((s) => s.id).sort());
  });

  it("names only its own intents, and every intent has a required component", () => {
    const known = new Set<string>(CLAIMS_INTENT_IDS);
    expect(CLAIMS_INTENTS.map((i) => i.id).sort()).toEqual([...CLAIMS_INTENT_IDS].sort());
    for (const spec of CLAIMS_REGISTRY) {
      for (const intent of [...Object.keys(spec.relevance), ...spec.requiredFor]) expect(known.has(intent), `${spec.id}: ${intent}`).toBe(true);
    }
    for (const intent of CLAIMS_INTENT_IDS) expect(CLAIMS_REGISTRY.some((s) => s.requiredFor.includes(intent)), intent).toBe(true);
  });

  it("every required capability is provided, and every flow names real components", () => {
    const provided = new Set(CLAIMS_REGISTRY.flatMap((s) => s.provides));
    for (const spec of CLAIMS_REGISTRY) for (const need of spec.requires) expect(provided.has(need), `${spec.id} needs ${need}`).toBe(true);
    const ids = new Set(CLAIMS_REGISTRY.map((s) => s.id));
    for (const intent of CLAIMS_INTENTS) for (const stage of intent.flow) for (const id of stage.components) expect(ids.has(id), id).toBe(true);
  });
});

describe("claims data", () => {
  it("is deterministic for a seed and a clock", () => {
    expect(generateClaims(1, NOW)).toEqual(generateClaims(1, NOW));
    expect(generateClaims(1, NOW)).not.toEqual(generateClaims(2, NOW));
  });

  it("the three oldest claims are the fixed demo cases", () => {
    const [ready, missing, flagged] = generateClaims(undefined, NOW).claims;
    expect([ready.id, missing.id, flagged.id]).toEqual(["CLM-1001", "CLM-1002", "CLM-1003"]);
    expect(canFastTrack(ready)).toBe(true);
    expect(missingDocs(missing).length).toBeGreaterThan(0);
    expect(riskSignals(flagged).map((s) => s.code).sort()).toEqual(["LATE", "NEAR_LIMIT", "REPEAT"]);
  });

  it("queue is ordered waiting longest first", () => {
    const claims = generateClaims(undefined, NOW).claims;
    const times = claims.map((c) => c.receivedAt);
    expect([...times].sort()).toEqual(times);
  });
});

describe("risk rules", () => {
  const base: Claim = {
    id: "CLM-1", policy: "POL-1", type: "travel", amount: 10_000, policyLimit: 300_000,
    receivedAt: "2026-12-06T00:00:00Z", incidentAt: "2026-12-01T00:00:00Z", policyStart: "2025-01-01T00:00:00Z",
    channel: "App", city: "Pune", docsReceived: ["Claim form", "Tickets", "Incident report"], priorClaims90d: 0,
  };
  it("a clean claim fires nothing and can be fast-tracked", () => {
    expect(riskSignals(base)).toEqual([]);
    expect(canFastTrack(base)).toBe(true);
  });
  it("each rule fires at its stated threshold", () => {
    expect(riskSignals({ ...base, policyStart: "2026-11-05T00:00:00Z" }).map((s) => s.code)).toEqual(["NEW_POLICY"]);
    expect(riskSignals({ ...base, amount: 240_000 }).map((s) => s.code)).toEqual(["NEAR_LIMIT"]);
    expect(riskSignals({ ...base, priorClaims90d: 2 }).map((s) => s.code)).toEqual(["REPEAT"]);
    expect(riskSignals({ ...base, incidentAt: "2026-10-01T00:00:00Z" }).map((s) => s.code)).toEqual(["LATE"]);
  });
  it("a missing document blocks fast-track", () => {
    expect(canFastTrack({ ...base, docsReceived: ["Claim form"] })).toBe(false);
  });
});
