import type { ContextSnapshot } from "@/lib/schema";
import { deriveNeeds } from "@/lib/planner/needs";

type Overrides = NonNullable<ContextSnapshot["overrides"]>;

/**
 * Tour step 2 shows that a device change is offered, never forced. It does so
 * by simulating a device different from the one in hand. On a desktop that
 * means a phone. On a real phone the page already opened in the phone layout,
 * so simulating a phone changes nothing and no suggestion can appear; there
 * the step simulates a wide screen at 100% zoom instead (zoom too, or a zoomed
 * window would still be narrow). The real pointer is kept, so touch targets
 * stay large on the phone in your hand. Pure, so it is unit tested.
 */
export interface TourDeviceStep {
  kind: "phone" | "wide";
  label: string;
  overrides: Overrides;
}

export function tourDeviceStep(device: ContextSnapshot): TourDeviceStep {
  // The real device only: overrides are what this step sets, not what it reads.
  if (deriveNeeds({ ...device, overrides: undefined }).situational.narrow) {
    return { kind: "wide", label: "Simulate a wide screen", overrides: { viewport: { w: 1280, h: 800 }, zoom: 1 } };
  }
  return { kind: "phone", label: "Simulate a phone", overrides: { viewport: { w: 390, h: 844 }, pointer: "coarse" } };
}
