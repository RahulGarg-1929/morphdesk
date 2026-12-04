import type { LayoutPlan } from "@/lib/schema";

/**
 * What a morph did to the component tree, in terms a person can check:
 * which panels appeared, which moved to another step, which went to the
 * drawer. Pure, so the why-panel, the announcement and tests all agree.
 */

export const GLOBAL_PLACE = "Always available";
export const DRAWER_PLACE = "Drawer";

export interface PlanDiff {
  archetype?: [string, string];
  nav?: [string, string];
  density?: [string, string];
  steps?: [number, number];
  /** On screen now, not on screen before (it was in the drawer or new). */
  added: { id: string; to: string }[];
  /** On screen before, now moved to another step. */
  moved: { id: string; from: string; to: string }[];
  /** On screen before, now in the drawer. */
  demoted: { id: string; from: string }[];
  /** Same place as before. */
  kept: number;
}

/** Where each component sits: its step title, the globals area, or the drawer. */
export function placements(plan: LayoutPlan): Map<string, string> {
  const where = new Map<string, string>();
  for (const stage of plan.stages) {
    for (const c of [...stage.components, ...(stage.context ?? [])]) where.set(c.id, stage.title);
  }
  for (const g of plan.globals) where.set(g.id, GLOBAL_PLACE);
  for (const id of plan.drawer) if (!where.has(id)) where.set(id, DRAWER_PLACE);
  return where;
}

export function diffPlans(from: LayoutPlan, to: LayoutPlan): PlanDiff {
  const before = placements(from);
  const after = placements(to);
  const diff: PlanDiff = { added: [], moved: [], demoted: [], kept: 0 };

  if (from.archetype !== to.archetype) diff.archetype = [from.archetype, to.archetype];
  if (from.nav !== to.nav) diff.nav = [from.nav, to.nav];
  if (from.density !== to.density) diff.density = [from.density, to.density];
  if (from.stages.length !== to.stages.length) diff.steps = [from.stages.length, to.stages.length];

  // Iterate in the new plan's order so the list reads top to bottom.
  for (const [id, now] of after) {
    const was = before.get(id) ?? DRAWER_PLACE;
    if (now === DRAWER_PLACE) {
      if (was !== DRAWER_PLACE) diff.demoted.push({ id, from: was });
    } else if (was === DRAWER_PLACE) {
      diff.added.push({ id, to: now });
    } else if (was !== now) {
      diff.moved.push({ id, from: was, to: now });
    } else {
      diff.kept += 1;
    }
  }
  return diff;
}

export const isEmptyDiff = (d: PlanDiff) =>
  !d.archetype && !d.nav && !d.density && !d.steps && d.added.length + d.moved.length + d.demoted.length === 0;
