/**
 * Live behaviour detector: going back.
 *
 * Counts two things that mean "this is not working for me": moving back to an
 * earlier step, and pressing Undo. Two of them within two minutes is reported
 * to the planner as `backtracks`, where `deriveNeeds` already turns it into a
 * lower load budget (fewer controls per step). The planner's result is only
 * ever *offered*; the controller never applies a behaviour change silently.
 *
 * Pure: every function takes `now`, so the rules are tested with fixed clocks.
 * Nothing here leaves the browser.
 */

export type BackKind = "step-back" | "undo";

/** Only going back this recently counts. */
export const BACK_WINDOW_MS = 120_000;
/** How many in the window make a suggestion (matches the planner's COG_STRUGGLE rule). */
export const BACK_TRIGGER = 2;

export interface BackTracker {
  /** Times of recent going-back events, oldest first, all within the window. */
  recent: number[];
  /** The most seen inside one window during this task. */
  peak: number;
}

export const freshTracker = (): BackTracker => ({ recent: [], peak: 0 });

export function recordBack(t: BackTracker, now: number): BackTracker {
  const recent = [...t.recent.filter((at) => now - at < BACK_WINDOW_MS), now];
  return { recent, peak: Math.max(t.peak, recent.length) };
}

/** Events still inside the window at `now` (for display only). */
export const recentBacks = (t: BackTracker, now: number) => t.recent.filter((at) => now - at < BACK_WINDOW_MS).length;

/**
 * The value given to the planner as `behavior.backtracks`.
 *
 * It is the peak, not the live count: once the signal has appeared for this
 * task it stays until the task changes. Otherwise the window running out
 * would make the planner want the old layout back, and the viewer would get a
 * second suggestion undoing the first one they just accepted.
 *
 * `eager` comes from the preference memory: if this viewer accepted the
 * simpler layout for this task before, one step back is enough to offer it
 * again. It is still only offered.
 */
export function backtracksSignal(t: BackTracker, eager: boolean): number {
  if (eager && t.peak >= 1) return Math.max(t.peak, BACK_TRIGGER);
  return t.peak;
}
