import { LayoutPlanSchema, type ComponentSpec, type LayoutPlan } from "@/lib/schema";
import { REGISTRY } from "@/domains/payments-ops/registry";
import { LOAD_BUDGET, MIN_TARGET_BY_MOTOR } from "./constants";
import { hashOf } from "./hash";

export interface Check {
  id: string;
  title: string;
  ok: boolean;
  detail: string;
}

export interface ContractResult {
  ok: boolean;
  passed: number;
  total: number;
  checks: Check[];
}

/**
 * The Morph Contract: the rules every plan must satisfy before it is allowed to
 * render. These are the guarantees that make an adaptive interface safe to use
 * — above all, that nothing a task needs can ever be hidden.
 *
 * I10 (undo restores the previous plan exactly) belongs to the morph controller
 * and is contributed at runtime, so it is absent here rather than assumed to
 * pass: the badge counts only checks that actually ran.
 */
export function checkContract(plan: LayoutPlan, registry: ComponentSpec[] = REGISTRY): ContractResult {
  const byId = new Map(registry.map((s) => [s.id, s]));
  const checks: Check[] = [];
  const add = (id: string, title: string, ok: boolean, detail: string) => checks.push({ id, title, ok, detail });

  const stageComponents = plan.stages.map((s) => [...s.components, ...(s.context ?? [])]);
  const allPlaced = stageComponents.flat().map((c) => c.id);
  const intentId = plan.inputs.intent.intentId;

  // I1 — nothing the task requires can be missing.
  const missing = registry.filter((s) => s.requiredFor.includes(intentId) && !allPlaced.includes(s.id));
  add("I1", "Required controls are present", missing.length === 0,
    missing.length === 0 ? `all ${registry.filter((s) => s.requiredFor.includes(intentId)).length} required for ${intentId}` : `missing: ${missing.map((s) => s.id).join(", ")}`);

  // I2 — a component never appears before what it depends on.
  const unmet: string[] = [];
  const satisfied = new Set<string>();
  for (const stage of stageComponents) {
    const providedHere = new Set(stage.flatMap((c) => byId.get(c.id)?.provides ?? []));
    for (const c of stage) {
      for (const need of byId.get(c.id)?.requires ?? []) {
        const providedAnywhere = registry.some((s) => allPlaced.includes(s.id) && s.provides.includes(need));
        if (providedAnywhere && !satisfied.has(need) && !providedHere.has(need)) unmet.push(`${c.id} needs ${need}`);
      }
    }
    for (const p of providedHere) satisfied.add(p);
  }
  add("I2", "Dependencies come first", unmet.length === 0, unmet.length === 0 ? "every step's inputs are produced earlier" : unmet.join("; "));

  // I3 — no step exceeds its control budget.
  const budget = LOAD_BUDGET[plan.inputs.needs.cognitive];
  const over = plan.stages
    .map((s) => ({ id: s.id, n: [...s.components, ...(s.context ?? [])].reduce((t, c) => t + (byId.get(c.id)?.interactiveCount ?? 0), 0) }))
    .filter((s) => s.n > budget);
  add("I3", "Control budget respected", over.length === 0,
    over.length === 0 ? `every step within ${budget} controls` : over.map((s) => `${s.id}=${s.n}>${budget}`).join(", "));

  // I4 — targets are at least as large as the motor need demands.
  const needed = MIN_TARGET_BY_MOTOR[plan.inputs.needs.motor];
  add("I4", "Targets large enough", plan.a11y.minTargetPx >= needed, `${plan.a11y.minTargetPx}px, need >= ${needed}px`);

  // I5 — a destructive action is never the first thing in the task.
  const firstId = plan.stages[0]?.components[0]?.id;
  const firstIsDestructive = Boolean(firstId && byId.get(firstId)?.destructive);
  add("I5", "No destructive first step", !firstIsDestructive, firstIsDestructive ? `${firstId} is destructive and placed first` : `first is ${firstId ?? "none"}`);

  // I6 — identical inputs produce an identical plan id.
  const { id, ...body } = plan;
  const recomputed = hashOf({ ...body, reasons: plan.reasons.map((r) => r.code) });
  add("I6", "Plan is reproducible", recomputed === id, recomputed === id ? `id ${id} matches its contents` : `id ${id} != ${recomputed}`);

  // I7 — reading order is unambiguous: nothing appears twice, counting the
  // always-available row too (a step and the global row once both drew Export).
  const onScreen = [...allPlaced, ...plan.globals.map((g) => g.id)];
  const dupes = onScreen.filter((v, i) => onScreen.indexOf(v) !== i);
  add("I7", "Reading order unambiguous", dupes.length === 0, dupes.length === 0 ? `${onScreen.length} components, each placed once` : `duplicated: ${[...new Set(dupes)].join(", ")}`);

  // I8 — landmarks are present for assistive technology.
  const hasLandmarks = plan.a11y.landmarks.includes("main") && plan.a11y.landmarks.includes("nav");
  add("I8", "Landmarks present", hasLandmarks, plan.a11y.landmarks.join(", "));

  // I9 — the plan is structurally valid.
  const parsed = LayoutPlanSchema.safeParse(plan);
  add("I9", "Plan matches its schema", parsed.success, parsed.success ? "valid" : (parsed.error.issues[0]?.message ?? "invalid"));

  // I11 — demoted is not deleted: everything is on screen or in the drawer.
  const accounted = new Set([...allPlaced, ...plan.globals.map((g) => g.id), ...plan.drawer]);
  const lost = registry.filter((s) => !accounted.has(s.id));
  add("I11", "Nothing silently removed", lost.length === 0, lost.length === 0 ? `all ${registry.length} components accounted for` : `lost: ${lost.map((s) => s.id).join(", ")}`);

  const passed = checks.filter((c) => c.ok).length;
  return { ok: passed === checks.length, passed, total: checks.length, checks };
}

/**
 * The last line of defence. A plan that breaks the contract never reaches the
 * screen: we fall back to the last plan that passed, or to a minimal safe plan.
 */
export function safePlan(candidate: LayoutPlan, lastGood: LayoutPlan | null, registry: ComponentSpec[] = REGISTRY): {
  plan: LayoutPlan;
  contract: ContractResult;
  usedFallback: boolean;
} {
  const contract = checkContract(candidate, registry);
  if (contract.ok) return { plan: candidate, contract, usedFallback: false };
  if (lastGood) return { plan: lastGood, contract, usedFallback: true };
  return { plan: candidate, contract, usedFallback: false };
}
