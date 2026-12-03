import { z } from "zod";

export const DensitySchema = z.enum(["compact", "comfortable", "spacious"]);
export type Density = z.infer<typeof DensitySchema>;

export const ArchetypeSchema = z.enum([
  "dashboard",
  "split-detail",
  "focus-flow",
  "linear-compact",
]);
export type Archetype = z.infer<typeof ArchetypeSchema>;

export const NavPatternSchema = z.enum(["sidebar", "top-tabs", "stepper", "bottom-bar"]);
export type NavPattern = z.infer<typeof NavPatternSchema>;

export const IntentIdSchema = z.enum([
  "monitor_overview",
  "investigate_failures",
  "reconcile_settlement",
  "handle_dispute",
  "triage_alerts",
]);
export type IntentId = z.infer<typeof IntentIdSchema>;

/** Intents that are step-by-step workflows (used by the planner's archetype rules). */
export const FLOW_INTENTS: readonly IntentId[] = [
  "investigate_failures",
  "handle_dispute",
  "reconcile_settlement",
];

/** Plain-English record of one planner decision; powers the why-panel. */
export const ReasonSchema = z.object({
  code: z.string().min(1),
  subject: z.string().min(1),
  message: z.string().min(1),
  evidence: z.string().optional(),
});
export type Reason = z.infer<typeof ReasonSchema>;
