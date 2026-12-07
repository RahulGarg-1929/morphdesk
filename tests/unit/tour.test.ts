import { describe, expect, it } from "vitest";
import { tourDeviceStep } from "@/lib/morph/tourDevice";
import { buildPlan } from "@/lib/planner/plan";
import { matchIntent } from "@/lib/intent/matcher";
import { isStructuralChange } from "@/lib/morph/proposals";
import { ctx, desktop, phone } from "../helpers";
import type { ContextSnapshot } from "@/lib/schema";

const hero = matchIntent("Investigate today's failed transactions");

/** What the console does when the tour's step 2 button is pressed. */
function pressStep2(device: ContextSnapshot) {
  const step = tourDeviceStep(device);
  const before = buildPlan({ intent: hero, context: device });
  const after = buildPlan({ intent: hero, context: { ...device, overrides: step.overrides } });
  return { step, before, after };
}

describe("tour step 2 (simulate a different device)", () => {
  it("on a desktop, simulates a phone and the change is offered as a suggestion", () => {
    const { step, before, after } = pressStep2(desktop);
    expect(step.kind).toBe("phone");
    expect(step.label).toBe("Simulate a phone");
    expect(isStructuralChange(before, after)).toBe(true);
  });

  it("on a real phone, simulates a wide screen instead, so something can be suggested", () => {
    const { step, before, after } = pressStep2(phone);
    expect(step.kind).toBe("wide");
    expect(step.label).toBe("Simulate a wide screen");
    expect(before.archetype).toBe("focus-flow");
    expect(after.archetype).toBe("split-detail");
    expect(isStructuralChange(before, after)).toBe(true);
  });

  it("keeps the phone's real touch pointer, so targets stay large in the hand", () => {
    const { step, after } = pressStep2(phone);
    expect(step.overrides.pointer).toBeUndefined();
    expect(after.a11y.minTargetPx).toBeGreaterThanOrEqual(44);
  });

  it("decides from the real device, not from what is already being simulated", () => {
    const simulatingPhone = { ...desktop, overrides: { viewport: { w: 390, h: 844 } } };
    expect(tourDeviceStep(simulatingPhone).kind).toBe("phone");
  });

  it("at 300% zoom the window counts as narrow, and the wide simulation still changes the layout", () => {
    const { step, before, after } = pressStep2(ctx({ viewport: { w: 1200, h: 800 }, zoom: 3 }));
    expect(step.kind).toBe("wide");
    expect(isStructuralChange(before, after)).toBe(true);
  });
});
