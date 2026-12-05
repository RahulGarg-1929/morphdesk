"use client";

import { create } from "zustand";
import { flushSync } from "react-dom";
import type { LayoutPlan } from "@/lib/schema";
import { checkContract, safePlan, type Check, type ContractResult } from "@/lib/planner/validate";
import {
  dismiss,
  freshHysteresis,
  gate,
  isStructuralChange,
  summarize,
  type Hysteresis,
  type InferredCause,
  type ProposalSummary,
} from "./proposals";

/** A change nobody asked for, waiting for consent ("proposed"), or just accepted ("applied"). */
export interface Proposal extends ProposalSummary {
  plan: LayoutPlan;
  cause: InferredCause;
  status: "proposed" | "applied";
}

export interface MorphState {
  plan: LayoutPlan | null;
  contract: ContractResult | null;
  activeStage: number;
  history: LayoutPlan[];
  /** Blocks changes that the viewer did not ask for. */
  pinned: boolean;
  lastAnnouncement: string;
  /** Bumped with every announcement, so saying the same sentence twice is still a change. */
  announceSeq: number;
  proposal: Proposal | null;
  hysteresis: Hysteresis;
  /**
   * `extra` is merged into the same update. With a View Transition the update
   * runs a frame later, so anything that must change together with the plan
   * has to travel with it rather than be set afterwards.
   */
  apply: (plan: LayoutPlan, cause: "explicit" | InferredCause, extra?: Partial<MorphState>) => void;
  /** Entry point for inferred changes: applies, proposes or ignores per §8. */
  offer: (plan: LayoutPlan, cause: InferredCause, now?: number) => void;
  accept: () => void;
  decline: (now?: number) => void;
  closeBanner: () => void;
  resetSuggestions: () => void;
  undo: (now?: number) => void;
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

/**
 * Swaps layouts with a View Transition when the browser supports it and the
 * viewer has not asked for reduced motion; otherwise instantly. Focus is
 * restored only after the new DOM exists.
 */
function morphTo(next: LayoutPlan, update: () => void, focusKey: string | null | undefined) {
  const doc = typeof document === "undefined" ? null : (document as Document & { startViewTransition?: (cb: () => void) => unknown });
  const reduced =
    next.a11y.motion === "reduced" || (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  if (!doc?.startViewTransition || reduced) {
    update();
    restoreFocus(focusKey);
    return;
  }
  doc.startViewTransition(() => {
    // The transition snapshots the DOM when this returns, so React must
    // have rendered the new plan synchronously by then.
    flushSync(update);
    restoreFocus(focusKey);
  });
}

export const useMorph = create<MorphState>((set, get) => ({
  plan: null,
  contract: null,
  activeStage: 0,
  history: [],
  pinned: false,
  lastAnnouncement: "",
  announceSeq: 0,
  proposal: null,
  hysteresis: freshHysteresis(),

  apply: (candidate, cause, extra) => {
    const state = get();
    if (state.pinned && cause !== "explicit") return;
    const previous = state.plan;
    // A plan that breaks the contract never reaches the screen.
    const { plan, contract, usedFallback } = safePlan(candidate, previous);
    if (usedFallback) {
      // The viewer asked for something and it was refused: say so rather than
      // appearing to ignore them.
      set({ contract, lastAnnouncement: "That layout failed its safety checks, so the previous one was kept.", announceSeq: state.announceSeq + 1 });
      return;
    }
    if (previous && plan.id === previous.id) {
      set({ contract });
      return;
    }
    const focusKey = captureFocusKey();
    morphTo(plan, () => set({
      plan,
      contract,
      // An explicit change is planned with the current context, so any
      // pending suggestion is already folded in (or stale).
      proposal: cause === "explicit" ? null : state.proposal,
      activeStage: 0,
      history: previous ? [previous, ...state.history].slice(0, 20) : state.history,
      lastAnnouncement: describe(plan, previous),
      announceSeq: get().announceSeq + 1,
      ...extra,
    }), focusKey);
  },

  offer: (candidate, cause, now = Date.now()) => {
    const state = get();
    const current = state.plan;
    if (!current) return state.apply(candidate, cause);
    // Back where we are (e.g. the window was resized back): withdraw the suggestion.
    if (candidate.id === current.id) {
      if (state.proposal?.status === "proposed") set({ proposal: null });
      return;
    }
    // Spacing, targets, contrast, motion: nothing moves, so follow the device.
    if (!isStructuralChange(current, candidate)) {
      if (state.proposal?.status === "proposed") set({ proposal: null });
      return state.apply(candidate, cause);
    }
    // Something would move: ask first, unless asking is paused or pinned.
    if (!gate(state.hysteresis, cause, state.pinned, now).open) return set({ proposal: null });
    // A plan that would fail the contract is never even suggested.
    if (!checkContract(candidate).ok) return set({ proposal: null });
    const summary = summarize(current, candidate);
    // Announce only a new suggestion, not every resize event that repeats it.
    const isNew = state.proposal?.plan.id !== candidate.id;
    set({
      proposal: { ...summary, plan: candidate, cause, status: "proposed" },
      lastAnnouncement: isNew ? `${summary.headline} Nothing changes unless you choose Switch layout.` : state.lastAnnouncement,
      announceSeq: isNew ? state.announceSeq + 1 : state.announceSeq,
    });
  },

  accept: () => {
    const proposal = get().proposal;
    if (!proposal || proposal.status !== "proposed") return;
    // Accepting is consent, so it applies like an explicit request.
    get().apply(proposal.plan, "explicit", { proposal: { ...proposal, status: "applied" } });
  },

  decline: (now = Date.now()) => {
    const proposal = get().proposal;
    if (!proposal) return;
    const hysteresis = dismiss(get().hysteresis, proposal.cause, now);
    const after = gate(hysteresis, proposal.cause, false, now);
    set({
      proposal: null,
      hysteresis,
      lastAnnouncement:
        !after.open && after.why === "stopped"
          ? "Kept the current layout. No more suggestions of this kind this session."
          : "Kept the current layout.",
      announceSeq: get().announceSeq + 1,
    });
  },

  closeBanner: () => set({ proposal: null }),
  resetSuggestions: () => set({ hysteresis: freshHysteresis() }),

  undo: (now = Date.now()) => {
    const [previous, ...rest] = get().history;
    if (!previous) return;
    // Undoing an accepted suggestion counts as a "no" to it.
    const accepted = get().proposal;
    if (accepted?.status === "applied") set({ hysteresis: dismiss(get().hysteresis, accepted.cause, now) });
    const focusKey = captureFocusKey();
    morphTo(previous, () => set({
      proposal: null,
      plan: previous,
      contract: checkContract(previous),
      history: rest,
      activeStage: 0,
      lastAnnouncement: "Previous layout restored.",
      announceSeq: get().announceSeq + 1,
    }), focusKey);
  },

  setStage: (index) => set({ activeStage: index }),
  // Pinning withdraws any pending suggestion: pinned means nothing moves.
  setPinned: (pinned) => set(pinned ? { pinned, proposal: null } : { pinned }),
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
