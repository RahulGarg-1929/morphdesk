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

/**
 * Intent ids are declared by each domain (domains/<name>/intents.ts), not here,
 * so adding a domain never edits the shared schema. snake_case, so they cannot
 * be confused with kebab-case component ids.
 */
export const IntentIdSchema = z.string().regex(/^[a-z]+(_[a-z]+)*$/, "must be snake_case");
export type IntentId = z.infer<typeof IntentIdSchema>;

/** Plain-English record of one planner decision; powers the why-panel. */
export const ReasonSchema = z.object({
  code: z.string().min(1),
  subject: z.string().min(1),
  message: z.string().min(1),
  evidence: z.string().optional(),
});
export type Reason = z.infer<typeof ReasonSchema>;
