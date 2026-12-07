import {
  type ComponentRef,
  type ComponentSpec,
  type ContextSnapshot,
  type Density,
  type IntentPlan,
  type LayoutPlan,
  type Reason,
  type Stage,
} from "@/lib/schema";
import { REGISTRY } from "@/domains/payments-ops/registry";
import { INTENTS } from "@/domains/payments-ops/intents";
import { findIntent, type IntentDef } from "@/lib/domain";
import { LOAD_BUDGET, NARROW_PX, SCORE_WEIGHTS, TARGET_BY_DENSITY } from "./constants";
import { contextHashInput, deriveNeeds, effectiveWidth, resolveContext } from "./needs";
import { hashOf } from "./hash";

export interface PlanInput {
  intent: IntentPlan;
  context: ContextSnapshot;
  /**
   * Components the viewer explicitly brought back from the drawer. Treated
   * like required ones: placed, with their dependencies, within the budget.
   */
  include?: string[];
  /** Per-component bias in [-1, 1] learned from this viewer's feedback. */
  preferences?: Record<string, number>;
  /**
   * The domain's registry and intent catalogue. Both default to payments-ops,
   * the first domain; any other domain passes its own (see domains/claims-intake).
   */
  registry?: ComponentSpec[];
  intents?: IntentDef[];
}

/**
 * Relevance below which a non-required component is not worth a slot. Set so a
 * focused task stays focused: "mildly related" panels go to the drawer with a
 * reason rather than crowding the first step.
 */
const SOFT_INCLUDE_FLOOR = 0.45;

function scoreOf(spec: ComponentSpec, intentId: IntentPlan["intentId"], cognitive: number, prefs: Record<string, number>) {
  const relevance = spec.relevance[intentId] ?? 0;
  const pref = prefs[spec.id] ?? 0;
  return (
    SCORE_WEIGHTS.relevance * relevance +
    SCORE_WEIGHTS.preference * pref -
    SCORE_WEIGHTS.cost * (spec.cost / 5) * (1 + cognitive)
  );
}

/**
 * Providers precede consumers inside a stage. Ties break by the order the task
 * itself puts things in (its flow), then by id, so the ordering is total and
 * the task's own first step always leads.
 */
function orderWithinStage(ids: string[], byId: Map<string, ComponentSpec>, rank: Map<string, number>): string[] {
  const priority = (id: string) => rank.get(id) ?? 500;
  const inStage = new Set(ids);
  const placed: string[] = [];
  const satisfied = new Set<string>();
  const remaining = [...ids];
  while (remaining.length > 0) {
    const ready = remaining.filter((id) => {
      const spec = byId.get(id);
      if (!spec) return true;
      return spec.requires.every((need) => {
        const providerInStage = [...inStage].some((other) => other !== id && (byId.get(other)?.provides ?? []).includes(need));
        return !providerInStage || satisfied.has(need);
      });
    });
    // A cycle would stall the loop; fall back to id order rather than hanging.
    const next = (ready.length > 0 ? ready : [...remaining]).sort(
      (a, b) => priority(a) - priority(b) || a.localeCompare(b),
    )[0];
    placed.push(next);
    for (const p of byId.get(next)?.provides ?? []) satisfied.add(p);
    remaining.splice(remaining.indexOf(next), 1);
  }
  return placed;
}

export function buildPlan(input: PlanInput): LayoutPlan {
  const registry = input.registry ?? REGISTRY;
  const byId = new Map(registry.map((s) => [s.id, s]));
  const prefs = input.preferences ?? {};
  const ctx = resolveContext(input.context);
  const needs = deriveNeeds(input.context);
  const intentDef: IntentDef = findIntent(input.intents ?? INTENTS, input.intent.intentId);
  const reasons: Reason[] = [...needs.provenance];
  const say = (code: string, subject: string, message: string, evidence?: string) =>
    reasons.push({ code, subject, message, evidence });

  const budget = LOAD_BUDGET[needs.cognitive];
  say("BUDGET", "plan", `At most ${budget} controls per step.`, `cognitive need level ${needs.cognitive}`);

  // --- 1. Skeleton: the intent's own flow, restricted to components that exist.
  // `rank` records why/when each component was added, which later decides the
  // order inside a step: flow first, then pulled-in dependencies, then extras.
  const rank = new Map<string, number>();
  const used = new Set<string>();
  const groups: { id: string; title: string; ids: string[] }[] = intentDef.flow.map((stage) => {
    const ids = stage.components.filter((id) => byId.has(id) && !used.has(id));
    ids.forEach((id, i) => {
      used.add(id);
      rank.set(id, i);
      say("FLOW", id, `${byId.get(id)?.title ?? id} is part of the "${stage.title}" step of this task.`, `intent ${input.intent.intentId}`);
    });
    return { id: stage.id, title: stage.title, ids };
  });
  if (groups.length === 0 || groups.every((g) => g.ids.length === 0)) {
    groups.push({ id: "main", title: intentDef.label, ids: [] });
  }

  // --- 2. Hard constraint: every requiredFor component is present (invariant I1).
  for (const spec of registry) {
    if (!spec.requiredFor.includes(input.intent.intentId) || used.has(spec.id)) continue;
    groups[0].ids.push(spec.id);
    used.add(spec.id);
    rank.set(spec.id, 100 + rank.size);
    say("REQUIRED", spec.id, `${spec.title} is required for this task, so it can never be dropped.`);
  }

  // --- 2b. Asked for by the viewer from the drawer. Goes into the first step
  // with room; step splitting below still enforces the budget (I3).
  const include = [...new Set(input.include ?? [])].filter((id) => byId.has(id)).sort();
  const countIds = (ids: string[]) => ids.reduce((n, id) => n + (byId.get(id)?.interactiveCount ?? 0), 0);
  for (const id of include) {
    const spec = byId.get(id)!;
    if (used.has(id) || spec.region === "global") continue;
    const target = groups.find((g) => countIds([...g.ids, id]) <= budget) ?? groups[groups.length - 1];
    target.ids.push(id);
    used.add(id);
    rank.set(id, 150 + rank.size);
    say("ASKED", id, `${spec.title} is here because you asked for it from the drawer.`);
  }

  // --- 3. Capability closure: pull in a provider for anything still unmet (I2).
  for (let g = 0; g < groups.length; g++) {
    for (const id of [...groups[g].ids]) {
      for (const need of byId.get(id)?.requires ?? []) {
        const satisfiedEarlier = groups
          .slice(0, g + 1)
          .some((grp) => grp.ids.some((other) => other !== id && (byId.get(other)?.provides ?? []).includes(need)));
        if (satisfiedEarlier) continue;
        const provider = registry
          .filter((s) => s.provides.includes(need) && !used.has(s.id))
          .sort((a, b) => scoreOf(b, input.intent.intentId, needs.cognitive, prefs) - scoreOf(a, input.intent.intentId, needs.cognitive, prefs) || a.id.localeCompare(b.id))[0];
        if (!provider) continue;
        groups[Math.max(0, g - 1)].ids.push(provider.id);
        used.add(provider.id);
        // Just ahead of whatever needed it.
        rank.set(provider.id, (rank.get(id) ?? 0) - 0.5);
        say("CLOSURE", provider.id, `${provider.title} is included because ${byId.get(id)?.title ?? id} needs "${need}".`);
      }
    }
  }

  // --- 4. Globals. At the lowest budget only search survives as persistent chrome.
  // A global that the task itself puts in a step (Export, when reconciling) is
  // shown there and not a second time in the global row (I7). Found on Dec 8:
  // the reconcile task drew Export twice, and I7 did not yet look at globals.
  const globalSpecs = registry.filter((s) => s.region === "global" && !used.has(s.id));
  const keptGlobals =
    needs.cognitive >= 2 ? globalSpecs.filter((s) => s.id === "global-search" || include.includes(s.id)) : globalSpecs;
  for (const s of keptGlobals) if (needs.cognitive >= 2 && include.includes(s.id)) say("ASKED", s.id, `${s.title} is here because you asked for it from the drawer.`);
  for (const s of globalSpecs) {
    if (!keptGlobals.includes(s)) say("DRAWER_LOAD", s.id, `${s.title} is in the drawer: at this load level only search stays on screen.`, `cognitive need level ${needs.cognitive}`);
  }
  for (const s of keptGlobals) {
    used.add(s.id);
    if (!include.includes(s.id)) say("GLOBAL", s.id, `${s.title} stays available in every layout.`);
  }

  // --- 5. Soft include by score, respecting the per-stage budget.
  const countOf = (ids: string[]) => ids.reduce((n, id) => n + (byId.get(id)?.interactiveCount ?? 0), 0);
  const candidates = registry
    .filter((s) => !used.has(s.id) && s.region !== "global")
    .map((s) => ({ spec: s, score: scoreOf(s, input.intent.intentId, needs.cognitive, prefs) }))
    .sort((a, b) => b.score - a.score || a.spec.id.localeCompare(b.spec.id));
  for (const { spec, score } of candidates) {
    const relevance = spec.relevance[input.intent.intentId] ?? 0;
    // Feedback shifts the threshold itself, so "too much" / "too little" can
    // actually promote or demote a panel rather than only reorder it.
    const pref = prefs[spec.id] ?? 0;
    const effective = Math.max(0, Math.min(1, relevance + SCORE_WEIGHTS.preference * pref));
    if (effective < SOFT_INCLUDE_FLOOR) {
      const why = pref < 0
        ? `${spec.title} is in the drawer: you have asked for less like this.`
        : `${spec.title} is in the drawer: not part of this task.`;
      say("DRAWER_RELEVANCE", spec.id, why, `relevance ${relevance.toFixed(2)}${pref !== 0 ? `, preference ${pref.toFixed(2)}` : ""} for ${input.intent.intentId}`);
      continue;
    }
    const target = groups.find((g) => countOf([...g.ids, spec.id]) <= budget);
    if (!target) {
      say("DRAWER_BUDGET", spec.id, `${spec.title} is in the drawer: every step is already at its control budget.`, `budget ${budget}`);
      continue;
    }
    target.ids.push(spec.id);
    used.add(spec.id);
    rank.set(spec.id, 200 + rank.size);
    say("SOFT_INCLUDE", spec.id, `${spec.title} added: relevant to this task.`, `score ${score.toFixed(2)}`);
  }

  // --- 5b. Dependency repair. A step may never sit before the step that
  // produces its input, however the flow was authored or wherever feedback
  // placed it: pull the provider forward into the consumer's step (I2).
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let g = 0; g < groups.length; g++) {
      for (const id of [...groups[g].ids]) {
        for (const need of byId.get(id)?.requires ?? []) {
          const providerIdx = groups.findIndex((grp) => grp.ids.some((o) => o !== id && (byId.get(o)?.provides ?? []).includes(need)));
          if (providerIdx <= g) continue;
          const provider = groups[providerIdx].ids.find((o) => o !== id && (byId.get(o)?.provides ?? []).includes(need));
          if (!provider) continue;
          groups[providerIdx].ids = groups[providerIdx].ids.filter((x) => x !== provider);
          groups[g].ids.push(provider);
          say("REORDER", provider, `${byId.get(provider)?.title ?? provider} moved earlier because ${byId.get(id)?.title ?? id} needs "${need}".`);
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  // Order inside each step before splitting, so a split can never separate a
  // provider from the step that consumes it.
  for (const g of groups) g.ids = orderWithinStage(g.ids, byId, rank);

  // --- 6. Repair: split any stage still over budget rather than dropping anything (I3).
  const split: typeof groups = [];
  for (const g of groups) {
    if (g.ids.length === 0) continue;
    if (countOf(g.ids) <= budget) {
      split.push(g);
      continue;
    }
    let part: string[] = [];
    let partNo = 1;
    for (const id of g.ids) {
      if (part.length > 0 && countOf([...part, id]) > budget) {
        split.push({ id: `${g.id}-${partNo}`, title: `${g.title} (${partNo})`, ids: part });
        partNo += 1;
        part = [];
      }
      part.push(id);
    }
    if (part.length > 0) split.push({ id: partNo === 1 ? g.id : `${g.id}-${partNo}`, title: partNo === 1 ? g.title : `${g.title} (${partNo})`, ids: part });
    if (partNo > 1) say("SPLIT", g.id, `"${g.title}" was split into ${partNo} steps to stay within the control budget.`);
  }

  // --- 7. Archetype, first match wins.
  const effW = effectiveWidth(ctx);
  const narrow = effW < NARROW_PX;
  const isFlow = intentDef.flow.length > 1;
  let archetype: LayoutPlan["archetype"];
  if (needs.cognitive >= 2) {
    archetype = "focus-flow";
    say("ARCH", "plan", "One step at a time, because the interface is reduced to a single decision per screen.");
  } else if (isFlow && (narrow || needs.cognitive >= 1 || needs.motor >= 2)) {
    archetype = "focus-flow";
    say("ARCH", "plan", "A guided sequence, because this is a step-by-step task on a constrained screen or input.");
  } else if (isFlow && !narrow) {
    archetype = "split-detail";
    say("ARCH", "plan", "A split view: the task's steps as tabs, with context beside the main panel.");
  } else if (narrow) {
    archetype = "linear-compact";
    say("ARCH", "plan", "A single column, because the effective width is narrow.", `${Math.round(effW)}px`);
  } else {
    archetype = "dashboard";
    say("ARCH", "plan", "A dashboard grid, because this is a monitoring task on a wide screen.");
  }
  if (split.length <= 1 && archetype === "focus-flow") archetype = "linear-compact";

  const nav: LayoutPlan["nav"] =
    archetype === "focus-flow" ? "stepper" : archetype === "split-detail" ? "top-tabs" : archetype === "dashboard" ? "sidebar" : "bottom-bar";

  // --- 8. Density.
  let density: Density;
  if (needs.motor >= 1 || ctx.pointer === "coarse") {
    density = "spacious";
    say("DENSITY", "plan", "Spacious: larger targets and more spacing.");
  } else if (!narrow && needs.vision === 0 && needs.cognitive === 0 && (prefs.__density ?? 0) > 0) {
    density = "compact";
    say("DENSITY", "plan", "Compact, as this viewer has preferred denser layouts.");
  } else {
    density = "comfortable";
    say("DENSITY", "plan", "Comfortable spacing.");
  }

  // --- 9. Assemble.
  const emphasisOf = (id: string, index: number): ComponentRef["emphasis"] =>
    byId.get(id)?.region === "primary" && index === 0 ? "primary" : byId.get(id)?.region === "context" ? "muted" : "normal";

  const stages: Stage[] = split.map((g) => {
    const ordered = orderWithinStage(g.ids, byId, rank);
    const main = ordered.filter((id) => byId.get(id)?.region !== "context");
    const context = ordered.filter((id) => byId.get(id)?.region === "context");
    return {
      id: g.id,
      title: g.title,
      components: main.map((id, i) => ({ id, density, emphasis: emphasisOf(id, i) })),
      context: context.length > 0 ? context.map((id) => ({ id, density, emphasis: "muted" as const })) : undefined,
    };
  });

  const placed = new Set(stages.flatMap((s) => [...s.components, ...(s.context ?? [])].map((c) => c.id)));
  const globals: ComponentRef[] = keptGlobals.map((s) => ({ id: s.id, density, emphasis: "normal" as const }));
  for (const g of globals) placed.add(g.id);
  const drawer = registry.map((s) => s.id).filter((id) => !placed.has(id));

  const preferTables = needs.vision >= 2 || needs.situational.lowBandwidth;
  if (preferTables) say("TABLES", "plan", "Charts are shown as data tables instead.");

  const body = {
    archetype,
    nav,
    density,
    stages,
    globals,
    drawer,
    a11y: {
      minTargetPx: TARGET_BY_DENSITY[density],
      contrast: (needs.vision >= 1 ? "high" : "normal") as "high" | "normal",
      motion: (ctx.reducedMotion ? "reduced" : "full") as "reduced" | "full",
      landmarks: ["main", "nav"],
      preferTables,
    },
    reasons,
    inputs: {
      intent: input.intent,
      needs,
      ctxHash: hashOf(contextHashInput(input.context)),
      ...(include.length > 0 ? { include } : {}),
    },
  };

  // The id is a content hash: identical inputs give an identical plan, so an
  // identical id (invariant I6), and validate can recompute it.
  return { id: hashOf({ ...body, reasons: reasons.map((r) => r.code) }), ...body };
}
