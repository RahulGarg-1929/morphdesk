import { z } from "zod";
import { DensitySchema, IntentIdSchema } from "./common";

const kebab = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be kebab-case");

export const ComponentSpecSchema = z.object({
  /** Stable id; also used as data-morph-key for focus/state preservation. */
  id: kebab,
  title: z.string().min(1),
  region: z.enum(["primary", "secondary", "context", "global"]),
  provides: z.array(z.string()),
  requires: z.array(z.string()),
  /** Relevance 0..1 per intent. */
  relevance: z.partialRecord(IntentIdSchema, z.number().min(0).max(1)),
  /** Hard constraint: must be present whenever one of these intents is active. */
  requiredFor: z.array(IntentIdSchema),
  /** Cognitive cost 1 (light) .. 5 (heavy). */
  cost: z.number().int().min(1).max(5),
  /** Interactive controls this component adds (cognitive load budget). */
  interactiveCount: z.number().int().min(0),
  densities: z.array(DensitySchema).min(1),
  /** Needs a confirm step; never first in a flow. */
  destructive: z.boolean().optional(),
});
export type ComponentSpec = z.infer<typeof ComponentSpecSchema>;
