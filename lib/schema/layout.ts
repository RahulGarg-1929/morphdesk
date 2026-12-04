import { z } from "zod";
import { ArchetypeSchema, DensitySchema, NavPatternSchema, ReasonSchema } from "./common";
import { FunctionalNeedsSchema, IntentPlanSchema } from "./context";

export const ComponentRefSchema = z.object({
  id: z.string().min(1),
  density: DensitySchema,
  emphasis: z.enum(["primary", "normal", "muted"]),
});
export type ComponentRef = z.infer<typeof ComponentRefSchema>;

export const StageSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  components: z.array(ComponentRefSchema),
  context: z.array(ComponentRefSchema).optional(),
});
export type Stage = z.infer<typeof StageSchema>;

export const LayoutPlanSchema = z.object({
  /** Hash of the inputs; same inputs must give the same id (invariant I6). */
  id: z.string().min(1),
  archetype: ArchetypeSchema,
  nav: NavPatternSchema,
  density: DensitySchema,
  stages: z.array(StageSchema).min(1),
  /** Search, undo, why-panel, simulate-context. */
  globals: z.array(ComponentRefSchema),
  /** Demoted but still reachable; nothing is silently removed (I11). */
  drawer: z.array(z.string()),
  a11y: z.object({
    minTargetPx: z.number().positive(),
    contrast: z.enum(["normal", "high"]),
    motion: z.enum(["full", "reduced"]),
    landmarks: z.array(z.string()),
    /** Charts render as data tables instead (high zoom, or data saver). */
    preferTables: z.boolean(),
  }),
  reasons: z.array(ReasonSchema),
  inputs: z.object({
    intent: IntentPlanSchema,
    needs: FunctionalNeedsSchema,
    ctxHash: z.string().min(1),
    /** Components the viewer brought back from the drawer (U2). */
    include: z.array(z.string()).optional(),
  }),
});
export type LayoutPlan = z.infer<typeof LayoutPlanSchema>;
