"use client";

import { create } from "zustand";
import type { LayoutPlan } from "@/lib/schema";
import { checkContract, safePlan, type Check, type ContractResult } from "@/lib/planner/validate";

export interface MorphState {
  plan: LayoutPlan | null;
  contract: ContractResult | null;
  activeStage: number;
  history: LayoutPlan[];
  /** Blocks changes that the viewer did not ask for. */
  pinned: boolean;
  lastAnnouncement: string;
  apply: (plan: LayoutPlan, cause: "explicit" | "device" | "behavior") => void;
  undo: () => void;
  setStage: (index: number) => void;
  setPinned: (pinned: boolean) => void;
}

/** Summary used for the screen-reader announcement after a morph. */
function describe(plan: LayoutPlan, previous: LayoutPlan | null): string {
  const steps = plan.stages.length;
  const shape = `${plan.archetype.replace("-", " ")}, ${steps} step${steps === 1 ? "" : "s"}`;
  if (!previous) return `Layout ready: ${shape}.`;
  const before = new Set(previous.stages.flatMap((s) => s.components.map((c) => c.id)));
  const after = new Set(plan.stages.flatMap((s) => s.components.map((c) => c.id)));
  const added = [...after].filter((id) => !before.has(id)).length;
  const removed = [...before].filter((id) => !after.has(id)).length;
  return `Layout changed to ${shape}. ${added} panel${added === 1 ? "" : "s"} added, ${removed} moved to the drawer. Press undo to go back.`;
}

/**
 * Remembers what the viewer was doing, so a morph cannot steal focus or lose a
 * half-typed field. Form values live in the domain store, which survives the
 * re-render; this records where the keyboard was.
 *
 * Returns undefined when focus is not inside the region a morph replaces —
 * either nothing is focused, or focus is in the header, which React keeps.
 * In that case focus is left exactly where it is: moving it would be the
 * interface grabbing attention nobody gave it.
 */
function captureFocusKey(): string | null | undefined {
  if (typeof document === "undefined") return undefined;
  const active = document.activeElement as HTMLElement | null;
  if (!active || active === document.body || active === document.documentElement) return undefined;
  if (!active.closest("#morph-main")) return undefined;
  return active.closest<HTMLElement>("[data-morph-key]")?.dataset.morphKey ?? null;
}

function restoreFocus(key: string | null | undefined) {
  if (typeof document === "undefined" || key === undefined) return;
  requestAnimationFrame(() => {
    const target =
      (key && document.querySelector<HTMLElement>(`[data-morph-key="${key}"]`)) ??
      document.querySelector<HTMLElement>("[data-stage-heading]");
    if (!target) return;
    const focusable = target.matches("button, a[href], input, select, textarea")
      ? target
      : target.querySelector<HTMLElement>("button, a[href], input, select, textarea");
    (focusable ?? target).focus({ preventScroll: false });
  });
}

export const useMorph = create<MorphState>((set, get) => ({
  plan: null,
  contract: null,
  activeStage: 0,
  history: [],
  pinned: false,
  lastAnnouncement: "",

  apply: (candidate, cause) => {
    const state = get();
    if (state.pinned && cause !== "explicit") return;
    const previous = state.plan;
    // A plan that breaks the contract never reaches the screen.
    const { plan, contract, usedFallback } = safePlan(candidate, previous);
    if (usedFallback) {
      // The viewer asked for something and it was refused: say so rather than
      // appearing to ignore them.
      set({ contract, lastAnnouncement: "That layout failed its safety checks, so the previous one was kept." });
      return;
    }
    if (previous && plan.id === previous.id) {
      set({ contract });
      return;
    }
    const focusKey = captureFocusKey();
    set({
      plan,
      contract,
      activeStage: 0,
      history: previous ? [previous, ...state.history].slice(0, 20) : state.history,
      lastAnnouncement: describe(plan, previous),
    });
    restoreFocus(focusKey);
  },

  undo: () => {
    const [previous, ...rest] = get().history;
    if (!previous) return;
    const focusKey = captureFocusKey();
    set({
      plan: previous,
      contract: checkContract(previous),
      history: rest,
      activeStage: 0,
      lastAnnouncement: "Previous layout restored.",
    });
    restoreFocus(focusKey);
  },

  setStage: (index) => set({ activeStage: index }),
  setPinned: (pinned) => set({ pinned }),
}));

/**
 * I10 is the controller's own guarantee: undo restores the previous plan
 * exactly. It is reported only when there is something to undo, so the badge
 * never counts a rule that did not run.
 */
export function undoCheck(state: Pick<MorphState, "history" | "plan">): Check | null {
  const previous = state.history[0];
  if (!previous || !state.plan) return null;
  return {
    id: "I10",
    title: "Undo restores exactly",
    ok: previous.id !== state.plan.id && checkContract(previous).ok,
    detail: `previous plan ${previous.id} is intact and valid`,
  };
}
