import { z } from "zod";
import { IntentIdSchema, ReasonSchema } from "./common";

export const BehaviorSchema = z.object({
  rageClicks: z.number().int().min(0),
  misTaps: z.number().int().min(0),
  dwellMsOnStep: z.number().min(0),
  backtracks: z.number().int().min(0),
});

const DeviceFields = {
  viewport: z.object({ w: z.number().positive(), h: z.number().positive() }),
  /** Best-effort zoom estimate; overridable from the Simulate-context panel. */
  zoom: z.number().min(0.25).max(8),
  pointer: z.enum(["coarse", "fine"]),
  /** Inferred from recent Tab/Enter use without pointer events. */
  keyboardOnly: z.boolean(),
  reducedMotion: z.boolean(),
  prefersContrast: z.enum(["more", "no-preference"]),
  forcedColors: z.boolean(),
  /** Chromium only; null when unknown. */
  saveData: z.boolean().nullable(),
};

export const ContextSnapshotSchema = z.object({
  ...DeviceFields,
  behavior: BehaviorSchema,
  overrides: z.object(DeviceFields).partial().optional(),
});
export type ContextSnapshot = z.infer<typeof ContextSnapshotSchema>;

const Level = z.union([z.literal(0), z.literal(1), z.literal(2)]);

export const FunctionalNeedsSchema = z.object({
  motor: Level,
  vision: Level,
  cognitive: Level,
  situational: z.object({
    narrow: z.boolean(),
    lowBandwidth: z.boolean(),
    coarsePointer: z.boolean(),
  }),
  /** Why each need was inferred. */
  provenance: z.array(ReasonSchema),
});
export type FunctionalNeeds = z.infer<typeof FunctionalNeedsSchema>;

export const IntentPlanSchema = z.object({
  intentId: IntentIdSchema,
  confidence: z.number().min(0).max(1),
  slots: z.object({
    timeframe: z.enum(["today", "7d", "30d"]).optional(),
    entity: z.string().max(80).optional(),
    severity: z.enum(["any", "high"]).optional(),
  }),
  source: z.enum(["scenario", "matcher", "llm", "inferred"]),
  rawText: z.string().max(500).optional(),
  /** Low confidence: offer these as chips instead of guessing. */
  clarify: z.array(IntentIdSchema).max(3).optional(),
});
export type IntentPlan = z.infer<typeof IntentPlanSchema>;

/**
 * The intent schema narrowed to one domain's catalogue. Anything that turns
 * outside input into an intent (an LLM, a URL parameter) must parse with this,
 * so an id the domain does not define is rejected rather than planned.
 */
export function intentPlanSchemaFor(ids: readonly [string, ...string[]]) {
  const known = z.enum(ids);
  return IntentPlanSchema.extend({ intentId: known, clarify: z.array(known).max(3).optional() });
}
