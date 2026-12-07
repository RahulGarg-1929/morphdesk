"use client";

import { create } from "zustand";
import { flushSync } from "react-dom";
import type { ComponentSpec, LayoutPlan } from "@/lib/schema";
import { checkContract, safePlan, type Check, type ContractResult } from "@/lib/planner/validate";
import {
  dismiss,
  freshHysteresis,
  gate,
  isStructuralChange,
  looksSame,
  summarize,
  type Hysteresis,
  type InferredCause,
  type ProposalSummary,
} from "./proposals";
import { emptyMemory, loadMemory, remember, saveMemory, stanceOf, type PrefMemory } from "@/lib/prefs/memory";

/** A change nobody asked for, waiting for consent ("proposed"), or just accepted ("applied"). */
export interface Proposal extends ProposalSummary {
  plan: LayoutPlan;
  cause: InferredCause;
  status: "proposed" | "applied";
  /** The viewer accepted this kind of suggestion for this task before (preference memory). */
  chosenBefore: boolean;
}

export interface MorphState {
  /**
   * The domain whose plans this store holds, and its registry, which the
   * Morph Contract checks every plan against. Undefined = payments-ops.
   */
  domainId: string | undefined;
  registry: ComponentSpec[] | undefined;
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
  /** Accepted / declined suggestions per task, kept in this browser only. */
  memory: PrefMemory;
  /** Reads the memory from localStorage. Called once on mount (not during SSR). */
  loadMemory: () => void;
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
  /** Turns suggestions back on: clears the session cooldowns and the remembered choices. */
  resetSuggestions: () => void;
  undo: (now?: number) => void;
  setStage: (index: number) => void;
  setPinned: (pinned: boolean) => void;
  /**
   * Switch to another domain's console. Plans, history and suggestions belong
   * to one domain (an undo must never bring back another domain's layout), so
   * they are cleared when the domain changes. Same domain: a no-op.
   */
  enterDomain: (domainId: string, registry: ComponentSpec[]) => void;
}

const shapeOf = (plan: LayoutPlan) => {
  const steps = plan.stages.length;
  return `${plan.archetype.replace("-", " ")}, ${steps} step${steps === 1 ? "" : "s"}`;
};

/**
 * Summary used for the screen-reader announcement after a morph. Says only
 * what actually changed: an NVDA pass heard "Layout changed to split detail,
 * 4 steps. 0 panels added, 0 moved to the drawer" for a change nobody could see.
 */
export function describe(plan: LayoutPlan, previous: LayoutPlan | null): string {
  if (!previous) return `Layout ready: ${shapeOf(plan)}.`;
  if (!isStructuralChange(previous, plan)) {
    const changes: string[] = [];
    if (plan.density !== previous.density) changes.push(`${plan.density} spacing`);
    if (plan.a11y.minTargetPx !== previous.a11y.minTargetPx) changes.push(`${plan.a11y.minTargetPx} pixel targets`);
    if (plan.a11y.contrast !== previous.a11y.contrast) changes.push(plan.a11y.contrast === "high" ? "higher contrast" : "standard contrast");
    if (plan.a11y.motion !== previous.a11y.motion) changes.push(plan.a11y.motion === "reduced" ? "animations off" : "animations on");
    const list = changes.length > 1 ? `${changes.slice(0, -1).join(", ")} and ${changes.at(-1)}` : changes[0];
    return `Same layout, now with ${list}. Press undo to go back.`;
  }
  const before = new Set(previous.stages.flatMap((s) => s.components.map((c) => c.id)));
  const after = new Set(plan.stages.flatMap((s) => s.components.map((c) => c.id)));
  const added = [...after].filter((id) => !before.has(id)).length;
  const removed = [...before].filter((id) => !after.has(id)).length;
  const moves = [
    added ? `${added} panel${added === 1 ? "" : "s"} added` : "",
    removed ? `${removed} moved to the drawer` : "",
    plan.a11y.preferTables !== previous.a11y.preferTables ? (plan.a11y.preferTables ? "charts shown as tables" : "charts shown as charts") : "",
  ].filter(Boolean);
  return `Layout changed to ${shapeOf(plan)}.${moves.length ? ` ${moves.join(", ")}.` : ""} Press undo to go back.`;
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
let settled: Promise<void> = Promise.resolve();

/**
 * Resolves when the latest morph has finished on screen, view transition
 * included. Announcements wait for it: during a transition the browser is
 * showing snapshots, and text that changes then may be re-exposed to a screen
 * reader when the transition ends.
 */
export const morphSettled = () => settled;

function morphTo(next: LayoutPlan, update: () => void, focusKey: string | null | undefined) {
  const doc =
    typeof document === "undefined"
      ? null
      : (document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<unknown> } });
  const reduced =
    next.a11y.motion === "reduced" || (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  if (!doc?.startViewTransition || reduced) {
    update();
    restoreFocus(focusKey);
    return;
  }
  const transition = doc.startViewTransition(() => {
    // The transition snapshots the DOM when this returns, so React must
    // have rendered the new plan synchronously by then.
    flushSync(update);
    restoreFocus(focusKey);
  });
  settled = transition.finished.then(
    () => undefined,
    () => undefined,
  );
}

export const useMorph = create<MorphState>((set, get) => ({
  domainId: undefined,
  registry: undefined,
  plan: null,
  contract: null,
  activeStage: 0,
  history: [],
  pinned: false,
  lastAnnouncement: "",
  announceSeq: 0,
  proposal: null,
  hysteresis: freshHysteresis(),
  memory: emptyMemory(),

  loadMemory: () => set({ memory: loadMemory() }),

  apply: (candidate, cause, extra) => {
    const state = get();
    if (state.pinned && cause !== "explicit") return;
    const previous = state.plan;
    // A plan that breaks the contract never reaches the screen.
    const { plan, contract, usedFallback } = safePlan(candidate, previous, state.registry);
    if (usedFallback) {
      // The viewer asked for something and it was refused: say so rather than
      // appearing to ignore them.
      set({ contract, lastAnnouncement: "That layout failed its safety checks, so the previous one was kept.", announceSeq: state.announceSeq + 1 });
      return;
    }
    // Nothing visible would change (often the same task asked for again, by
    // typing it after choosing it). Keep the plan current, but do not animate,
    // add an undo step that would restore an identical screen, or announce a
    // change. Someone who asked gets told it is already showing.
    if (previous && (plan.id === previous.id || looksSame(previous, plan))) {
      set({
        plan,
        contract,
        ...(cause === "explicit"
          ? { lastAnnouncement: `Already showing that: ${shapeOf(plan)}.`, announceSeq: state.announceSeq + 1 }
          : {}),
        ...extra,
      });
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
    // Turned down for this task before (in an earlier visit too): stay quiet.
    const stance = stanceOf(state.memory, candidate.inputs.intent.intentId, cause);
    if (stance === "muted") return set({ proposal: null });
    // A plan that would fail the contract is never even suggested.
    if (!checkContract(candidate, state.registry).ok) return set({ proposal: null });
    const summary = summarize(current, candidate);
    // Announce only a new suggestion, not every resize event that repeats it.
    const isNew = state.proposal?.plan.id !== candidate.id;
    set({
      proposal: { ...summary, plan: candidate, cause, status: "proposed", chosenBefore: stance === "welcomed" },
      lastAnnouncement: isNew ? `${summary.headline} Nothing changes unless you choose Switch layout.` : state.lastAnnouncement,
      announceSeq: isNew ? state.announceSeq + 1 : state.announceSeq,
    });
  },

  accept: () => {
    const proposal = get().proposal;
    if (!proposal || proposal.status !== "proposed") return;
    const memory = remember(get().memory, proposal.plan.inputs.intent.intentId, proposal.cause, "accepted");
    saveMemory(memory);
    // Accepting is consent, so it applies like an explicit request.
    get().apply(proposal.plan, "explicit", { proposal: { ...proposal, status: "applied" }, memory });
  },

  decline: (now = Date.now()) => {
    const proposal = get().proposal;
    if (!proposal) return;
    const hysteresis = dismiss(get().hysteresis, proposal.cause, now);
    const after = gate(hysteresis, proposal.cause, false, now);
    const memory = remember(get().memory, proposal.plan.inputs.intent.intentId, proposal.cause, "declined");
    saveMemory(memory);
    set({
      proposal: null,
      hysteresis,
      memory,
      lastAnnouncement:
        !after.open && after.why === "stopped"
          ? "Kept the current layout. No more suggestions of this kind this session."
          : "Kept the current layout.",
      announceSeq: get().announceSeq + 1,
    });
  },

  closeBanner: () => set({ proposal: null }),
  resetSuggestions: () => {
    saveMemory(emptyMemory());
    set({ hysteresis: freshHysteresis(), memory: emptyMemory() });
  },

  undo: (now = Date.now()) => {
    const [previous, ...rest] = get().history;
    if (!previous) return;
    // Undoing an accepted suggestion counts as a "no" to it.
    const accepted = get().proposal;
    if (accepted?.status === "applied") {
      const memory = remember(get().memory, accepted.plan.inputs.intent.intentId, accepted.cause, "undone");
      saveMemory(memory);
      set({ hysteresis: dismiss(get().hysteresis, accepted.cause, now), memory });
    }
    const focusKey = captureFocusKey();
    morphTo(previous, () => set({
      proposal: null,
      plan: previous,
      contract: checkContract(previous, get().registry),
      history: rest,
      activeStage: 0,
      lastAnnouncement: "Previous layout restored.",
      announceSeq: get().announceSeq + 1,
    }), focusKey);
  },

  setStage: (index) => set({ activeStage: index }),
  // Pinning withdraws any pending suggestion: pinned means nothing moves.
  setPinned: (pinned) => set(pinned ? { pinned, proposal: null } : { pinned }),

  enterDomain: (domainId, registry) => {
    const state = get();
    if (state.domainId === domainId) return;
    // The very first console to mount just records its domain: nothing to clear.
    if (state.domainId === undefined && state.plan === null) return set({ domainId, registry });
    set({
      domainId,
      registry,
      plan: null,
      contract: null,
      activeStage: 0,
      history: [],
      proposal: null,
      hysteresis: freshHysteresis(),
    });
  },
}));

/**
 * I10 is the controller's own guarantee: undo restores the previous plan
 * exactly. It is reported only when there is something to undo, so the badge
 * never counts a rule that did not run.
 */
export function undoCheck(state: Pick<MorphState, "history" | "plan"> & { registry?: ComponentSpec[] }): Check | null {
  const previous = state.history[0];
  if (!previous || !state.plan) return null;
  return {
    id: "I10",
    title: "Undo restores exactly",
    ok: previous.id !== state.plan.id && checkContract(previous, state.registry).ok,
    detail: `previous plan ${previous.id} is intact and valid`,
  };
}
