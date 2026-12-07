import { describe, expect, it } from "vitest";
import { BACK_TRIGGER, BACK_WINDOW_MS, backtracksSignal, freshTracker, recentBacks, recordBack } from "@/lib/signals/behavior";

const T0 = 1_000_000;

describe("going-back detector", () => {
  it("counts going back inside the window only", () => {
    let t = freshTracker();
    t = recordBack(t, T0);
    t = recordBack(t, T0 + BACK_WINDOW_MS + 1); // the first one has expired
    expect(t.recent).toHaveLength(1);
    expect(t.peak).toBe(1);
    t = recordBack(t, T0 + BACK_WINDOW_MS + 2);
    expect(t.peak).toBe(BACK_TRIGGER);
    expect(recentBacks(t, T0 + 10 * BACK_WINDOW_MS)).toBe(0);
  });

  it("keeps the peak after the window runs out, so an accepted change is not offered back", () => {
    let t = recordBack(recordBack(freshTracker(), T0), T0 + 1000);
    t = recordBack(t, T0 + 5 * BACK_WINDOW_MS);
    expect(t.peak).toBe(2);
    expect(backtracksSignal(t, false)).toBe(2);
  });

  it("one step back is enough only when this suggestion was welcomed before", () => {
    const once = recordBack(freshTracker(), T0);
    expect(backtracksSignal(once, false)).toBe(1);
    expect(backtracksSignal(once, true)).toBe(BACK_TRIGGER);
    expect(backtracksSignal(freshTracker(), true)).toBe(0);
  });
});
