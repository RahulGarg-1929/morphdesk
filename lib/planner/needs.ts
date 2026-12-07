import type { ContextSnapshot, FunctionalNeeds, Reason } from "@/lib/schema";
import { NARROW_PX, ZOOM_VISION_1, ZOOM_VISION_2 } from "./constants";

/** Effective width: CSS pixels divided by zoom, so 200% zoom halves the usable width. */
export function effectiveWidth(ctx: ContextSnapshot): number {
  return ctx.viewport.w / Math.max(0.25, ctx.zoom);
}

/** Context with any Simulate-context overrides applied. Pure. */
export function resolveContext(ctx: ContextSnapshot): ContextSnapshot {
  if (!ctx.overrides) return ctx;
  return { ...ctx, ...ctx.overrides, behavior: ctx.behavior, overrides: ctx.overrides };
}

/**
 * Functional needs inferred from context. Needs are about what the interface
 * must do (bigger targets, fewer decisions), never about labelling the person.
 * Every level carries a Reason, so the why-panel can always answer "why".
 */
export function deriveNeeds(raw: ContextSnapshot): FunctionalNeeds {
  const ctx = resolveContext(raw);
  const provenance: Reason[] = [];
  const say = (code: string, subject: string, message: string, evidence?: string) =>
    provenance.push({ code, subject, message, evidence });

  let motor: 0 | 1 | 2 = 0;
  if (ctx.pointer === "coarse") {
    motor = 1;
    say("MOTOR_COARSE", "motor", "Touch input, so targets are enlarged and spacing increased.", "pointer: coarse");
  }
  if (ctx.keyboardOnly) {
    motor = motor === 0 ? 1 : motor;
    say("MOTOR_KEYBOARD", "motor", "Keyboard-only use detected, so hover-only actions are avoided.", "recent Tab use without pointer events");
  }
  if (ctx.behavior.misTaps >= 2 || ctx.behavior.rageClicks >= 2) {
    motor = 2;
    say("MOTOR_MISTAPS", "motor", "Repeated missed taps, so the layout moves to one action at a time.", `misTaps=${ctx.behavior.misTaps}, rageClicks=${ctx.behavior.rageClicks}`);
  }

  let vision: 0 | 1 | 2 = 0;
  if (ctx.zoom >= ZOOM_VISION_1 || ctx.prefersContrast === "more" || ctx.forcedColors) {
    vision = 1;
    say("VISION_ZOOM_CONTRAST", "vision", "Raised contrast and a single reading order.", `zoom=${ctx.zoom}, prefersContrast=${ctx.prefersContrast}, forcedColors=${ctx.forcedColors}`);
  }
  if (ctx.zoom >= ZOOM_VISION_2) {
    vision = 2;
    say("VISION_HIGH_ZOOM", "vision", "At this zoom charts are replaced by tables and the layout is one column.", `zoom=${ctx.zoom}`);
  }

  let cognitive: 0 | 1 | 2 = 0;
  if (ctx.behavior.dwellMsOnStep > 45_000 || ctx.behavior.backtracks >= 2) {
    cognitive = 1;
    // Name the signal that actually fired. Only going back is detected on the
    // live page; a long pause is a planner input the fuzz exercises, and the
    // sentence must not suggest the page watched for one when it did not.
    const signal = ctx.behavior.backtracks >= 2 ? "Going back more than once (to an earlier step, or with Undo)" : "A long pause on one step";
    say("COG_STRUGGLE", "cognitive", `${signal} suggests the task is hard to follow, so fewer controls are shown per step.`, `dwell=${Math.round(ctx.behavior.dwellMsOnStep / 1000)}s, backtracks=${ctx.behavior.backtracks}`);
  }
  if (ctx.behavior.backtracks >= 4 || (ctx.behavior.dwellMsOnStep > 45_000 && ctx.behavior.rageClicks >= 1)) {
    cognitive = 2;
    const signal = ctx.behavior.backtracks >= 4 ? "Going back four or more times" : "A long pause with repeated clicks";
    say("COG_STRUGGLE_STRONG", "cognitive", `${signal} suggests real difficulty, so the task becomes one decision per screen.`, `backtracks=${ctx.behavior.backtracks}`);
  }

  const narrow = effectiveWidth(ctx) < NARROW_PX;
  if (narrow) {
    say("SIT_NARROW", "situational", "Narrow effective width, so the layout goes to a single column.", `${Math.round(effectiveWidth(ctx))}px effective`);
  }
  if (ctx.saveData) {
    say("SIT_SAVEDATA", "situational", "Data saver is on, so heavy visuals are dropped.", "saveData: true");
  }

  return {
    motor,
    vision,
    cognitive,
    situational: { narrow, lowBandwidth: ctx.saveData === true, coarsePointer: ctx.pointer === "coarse" },
    provenance,
  };
}

/** Only the fields that can change a plan; keeps the plan id stable under noise. */
export function contextHashInput(raw: ContextSnapshot) {
  const ctx = resolveContext(raw);
  return {
    narrow: effectiveWidth(ctx) < NARROW_PX,
    pointer: ctx.pointer,
    keyboardOnly: ctx.keyboardOnly,
    zoomBand: ctx.zoom >= ZOOM_VISION_2 ? 2 : ctx.zoom >= ZOOM_VISION_1 ? 1 : 0,
    reducedMotion: ctx.reducedMotion,
    prefersContrast: ctx.prefersContrast,
    forcedColors: ctx.forcedColors,
    saveData: ctx.saveData,
  };
}
