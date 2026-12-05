import type { LayoutPlan, Reason } from "@/lib/schema";

/**
 * Rules for changes nobody explicitly asked for (ARCHITECTURE §8).
 *
 * Everything here is pure and takes `now` as an argument, so the hysteresis
 * rules are tested with fixed clocks instead of real waiting.
 */

export type InferredCause = "device" | "behavior";

/** After "Not now", the same cause stays quiet this long. */
export const COOLDOWN_MS = 60_000;
/** After this many "Not now"s, that cause stops proposing for the session. */
export const MAX_DISMISSALS = 2;

export interface CauseState {
  dismissals: number;
  cooldownUntil: number;
}
export type Hysteresis = Record<InferredCause, CauseState>;

export const freshHysteresis = (): Hysteresis => ({
  device: { dismissals: 0, cooldownUntil: 0 },
  behavior: { dismissals: 0, cooldownUntil: 0 },
});

export type Gate =
  | { open: true }
  | { open: false; why: "pinned" | "cooldown" | "stopped"; until?: number };

/** May this cause put a suggestion on screen right now? */
export function gate(h: Hysteresis, cause: InferredCause, pinned: boolean, now: number): Gate {
  if (pinned) return { open: false, why: "pinned" };
  const s = h[cause];
  if (s.dismissals >= MAX_DISMISSALS) return { open: false, why: "stopped" };
  if (now < s.cooldownUntil) return { open: false, why: "cooldown", until: s.cooldownUntil };
  return { open: true };
}

export function dismiss(h: Hysteresis, cause: InferredCause, now: number): Hysteresis {
  const s = h[cause];
  return { ...h, [cause]: { dismissals: s.dismissals + 1, cooldownUntil: now + COOLDOWN_MS } };
}

const structure = (p: LayoutPlan) =>
  JSON.stringify({
    archetype: p.archetype,
    nav: p.nav,
    stages: p.stages.map((s) => [s.id, s.components.map((c) => c.id), (s.context ?? []).map((c) => c.id)]),
    globals: p.globals.map((g) => g.id),
    drawer: [...p.drawer].sort(),
    preferTables: p.a11y.preferTables,
  });

/**
 * True when the candidate would move, add or hide something. Those changes
 * need consent. A change that only adjusts spacing, target size, contrast or
 * motion keeps everything where it was, so it can follow the device at once:
 * if someone turns on "reduce motion", asking them again would be absurd.
 */
export function isStructuralChange(from: LayoutPlan, to: LayoutPlan): boolean {
  return structure(from) !== structure(to);
}

/**
 * True when nothing the viewer can see or hear would differ: same structure
 * and same spacing, targets, contrast and motion. Two such plans can still
 * have different ids, because the id also hashes how the plan was asked for
 * (a scenario button and the same words typed are different inputs).
 */
export function looksSame(from: LayoutPlan, to: LayoutPlan): boolean {
  return (
    !isStructuralChange(from, to) &&
    from.density === to.density &&
    from.a11y.minTargetPx === to.a11y.minTargetPx &&
    from.a11y.contrast === to.a11y.contrast &&
    from.a11y.motion === to.a11y.motion
  );
}

export interface ProposalSummary {
  /** The target layout in words, e.g. "focus flow, 4 steps, spacious spacing". */
  shape: string;
  headline: string;
  reasons: Reason[];
}

const shape = (p: LayoutPlan) => {
  const n = p.stages.length;
  return `${p.archetype.replace("-", " ")}, ${n} step${n === 1 ? "" : "s"}, ${p.density} spacing`;
};

/**
 * What a suggestion says. Built only from the planner's own Reasons, never
 * from hand-written copy, so the banner cannot claim something the planner
 * did not decide.
 */
export function summarize(from: LayoutPlan, to: LayoutPlan): ProposalSummary {
  const before = new Set(from.inputs.needs.provenance.map((r) => r.code));
  const after = new Set(to.inputs.needs.provenance.map((r) => r.code));
  const added = to.inputs.needs.provenance.filter((r) => !before.has(r.code));
  const gone = from.inputs.needs.provenance
    .filter((r) => !after.has(r.code))
    .map((r) => ({ ...r, message: `No longer applies: ${r.message}` }));
  const reasons = [...added, ...gone];
  return {
    shape: shape(to),
    headline: `Suggested layout: ${shape(to)}.`,
    reasons: reasons.length > 0 ? reasons : [{ code: "CONTEXT", subject: "plan", message: "Your screen or settings changed." }],
  };
}
