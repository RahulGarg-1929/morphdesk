# ARCHITECTURE.md — MorphDesk (WD-02 WebMorph)

Status: written as the design on 3 Dec 2026, before the code, and updated as it was built. Where this file and the code differ, **the code wins**, and a contract change updates §4 in the same commit.

> **Designed, not built:** the LLM intent path (§8, `POST /api/intent`), the preference model and feedback buttons (§9), and the rage-click, mis-tap and dwell detectors (§9). They are kept here as design and drawn dashed in §3. The [README](README.md) describes only what is built.

## 1. Summary
MorphDesk is a payments-operations console (synthetic data) whose entire UI is generated from a typed `LayoutPlan`. Input = intent (typed, clicked, or inferred) + context (device, accessibility needs, behavior). A deterministic constraint planner turns that into a plan; the renderer reconfigures **information hierarchy, navigation, interaction sequence, density and controls** — not just CSS sizes. Every morph is explainable (why-panel + tree diff), reversible (undo), and consent-based when inferred.

The brief's own example is the hero demo: ~20-widget dashboard → "Investigate today's failed transactions" → Failed Transactions → Root Cause → Related Events → Resolution.

## 2. Principles
1. **Structure, not size.** If the change could be done with media queries, it doesn't count.
2. **LLM proposes meaning, code decides layout.** The LLM only maps text → `intentId` + slots. It never emits layout.
3. **Deterministic core, optional intelligence.** Fallback is the default path; LLM is an enhancement with a 5 s timeout.
4. **Consent and reversibility.** Explicit intent auto-applies at a step boundary; inferred changes are proposed; everything is undoable; "Pin layout" blocks inferred changes.
5. **Explainable by construction.** Every planner decision appends a `Reason`.
6. **Local-first needs.** Functional needs are inferred in the browser and never sent anywhere. Never ask users to declare a disability.
7. **Reproducible proof.** Benchmarks are scripted proxy metrics, labeled as such. Never fabricate.

## 3. Data flow
```mermaid
flowchart LR
  SIG[Signals: device, behavior, explicit] --> NEEDS[deriveNeeds]
  TXT[Intent text / scenario chip] --> INTENT[Deterministic intent matcher]
  LLM[LLM intent path: not built] -.-> INTENT
  NEEDS --> PLAN[Constraint planner]
  INTENT --> PLAN
  REG[Component registry] --> PLAN
  PREF[Preference model: not built] -.-> PLAN
  PLAN --> VAL[validatePlan invariants + repair]
  VAL --> MORPH[Morph controller: propose / apply / undo / pin]
  MORPH --> REND[Renderer + focus restore + aria-live + view transitions]
  VAL --> EXPL[Reasons + tree diff] --> WHY[Why panel]
  REND --> DET[Behavior detectors: going back is live] --> SIG
  FB[Feedback buttons: not built] -.-> PREF
```

## 4. Contracts (zod in `lib/schema/*`; sketch)
```ts
type Density = 'compact' | 'comfortable' | 'spacious';
type Archetype = 'dashboard' | 'split-detail' | 'focus-flow' | 'linear-compact';
type NavPattern = 'sidebar' | 'top-tabs' | 'stepper' | 'bottom-bar';
type IntentId = string;           // snake_case; each domain declares its own ids (domains/<name>/intents.ts).
                                // payments-ops: monitor_overview | investigate_failures | reconcile_settlement
                                //               | handle_dispute | triage_alerts. claims-intake: claims_overview | triage_claim.
                                // Outside input (an LLM, a URL) must parse with intentPlanSchemaFor(domainIds),
                                // which rejects ids the domain does not define.

interface ComponentSpec {
  id: string;                    // kebab-case, stable; also used as data-morph-key
  title: string;
  region: 'primary' | 'secondary' | 'context' | 'global';
  provides: string[];            // capabilities, e.g. 'failed-tx-list', 'root-cause'
  requires: string[];            // e.g. 'selected-tx'
  relevance: Partial<Record<IntentId, number>>; // 0..1
  requiredFor: IntentId[];       // hard constraint
  cost: 1 | 2 | 3 | 4 | 5;       // cognitive cost
  interactiveCount: number;      // controls it adds (load budget)
  densities: Density[];
  destructive?: boolean;         // needs confirm; never first in a flow
}

interface ContextSnapshot {
  viewport: { w: number; h: number };
  zoom: number;                  // best-effort estimate (visualViewport.scale / outer-inner ratio); overridable
  pointer: 'coarse' | 'fine';
  keyboardOnly: boolean;         // inferred: recent Tab/Enter usage without pointer events
  reducedMotion: boolean;
  prefersContrast: 'more' | 'no-preference';
  forcedColors: boolean;
  saveData: boolean | null;      // Chromium only
  behavior: { rageClicks: number; misTaps: number; dwellMsOnStep: number; backtracks: number };
  overrides?: Partial<Omit<ContextSnapshot, 'behavior' | 'overrides'>>; // from Simulate-context panel / settings
}

interface FunctionalNeeds {
  motor: 0 | 1 | 2; vision: 0 | 1 | 2; cognitive: 0 | 1 | 2;
  situational: { narrow: boolean; lowBandwidth: boolean; coarsePointer: boolean };
  provenance: Reason[];          // why each need was inferred
}

interface IntentPlan {
  intentId: IntentId; confidence: number;
  slots: { timeframe?: 'today' | '7d' | '30d'; entity?: string; severity?: 'any' | 'high' };
  source: 'scenario' | 'matcher' | 'llm' | 'inferred';
  rawText?: string; clarify?: IntentId[];   // if low confidence: offer chips instead of guessing
}

interface LayoutPlan {
  id: string;                    // hash of inputs → determinism check
  archetype: Archetype; nav: NavPattern; density: Density;
  stages: { id: string; title: string; components: ComponentRef[]; context?: ComponentRef[] }[];
  globals: ComponentRef[];       // search, undo, why, simulate-context
  drawer: string[];              // components demoted but still reachable (nothing is silently deleted)
  a11y: { minTargetPx: number; contrast: 'normal' | 'high'; motion: 'full' | 'reduced'; landmarks: string[];
          preferTables: boolean };   // charts become tables (vision 2, or saveData)
  reasons: Reason[];
  inputs: { intent: IntentPlan; needs: FunctionalNeeds; ctxHash: string;
            include?: string[] };  // include = components the viewer brought back from the drawer (U2)
}
interface ComponentRef { id: string; density: Density; emphasis: 'primary' | 'normal' | 'muted' }
interface Reason { code: string; subject: string; message: string; evidence?: string } // message = plain English
```

## 5. Planner (`lib/planner/*`, pure functions)
Steps (in order):
1. `deriveNeeds(ctx)` → needs + provenance (table §6).
2. `loadBudget` = 12 interactive controls per stage; 8 if cognitive=1; 5 if cognitive=2 (constants in `lib/planner/constants.ts`).
3. Score each component: `0.6·relevance + 0.25·pref − 0.15·(cost/5)·(1 + cognitive)`.
4. Hard-include `requiredFor(intent)` plus the capability closure (add providers for every `requires`).
5. Soft-include by score until `loadBudget`; the rest go to `drawer` (still reachable via global search/menu).
6. Order: topological sort of the capability DAG; tie-break by relevance desc, then id (deterministic).
7. Choose archetype (first match wins), with `effW = viewport.w / zoom` and `narrow = effW < 768`:
   1. cognitive ≥ 2 → `focus-flow`
   2. flow-type intent AND (narrow OR cognitive ≥ 1 OR motor ≥ 2) → `focus-flow`
   3. flow-type intent AND wide → `split-detail`
   4. narrow → `linear-compact`
   5. else → `dashboard`
   Flow-type intents: investigate_failures, handle_dispute, reconcile_settlement.
8. Group into stages per archetype; pick nav: focus-flow→stepper (+back/next/progress), split-detail→top-tabs, dashboard→sidebar (icon rail when compact), linear-compact→bottom-bar.
9. Density: spacious if motor ≥ 1 or coarse pointer; compact only if fine pointer, no needs, wide, and preference model agrees; else comfortable.
10. `a11y` block from needs. Append `Reason`s at every step.
11. `validatePlan` (invariants below). On failure: repair (split stage / demote) → else fall back to last valid plan → else the minimal safe `focus-flow`.

**Invariants (property tests, `tests/invariants`)**
- I1 every `requiredFor(intent)` component is present · I2 every `requires` is satisfied earlier or same stage · I3 interactive controls per stage ≤ loadBudget · I4 plan `minTargetPx` ≥ needs-derived minimum · I5 destructive components never first in a flow and always confirm · I6 same inputs ⇒ same `plan.id` · I7 each component is placed once, counting the steps and the always-available row (so reading order = DOM order = visual order, no CSS reordering; the global row was added to the check on 8 Dec after Export was drawn twice in reconcile) · I8 landmarks `main`, `nav` present and skip-link first · I9 plan parses with zod · I10 undo restores the previous `plan.id` exactly · I11 nothing is silently removed: every registry component is in a stage or `drawer`.

## 6. Functional needs → effects
| Need | Inferred from | Effects |
|---|---|---|
| motor ≥1 | coarse pointer, mis-taps, keyboard-only | min target 44–48px (WCAG 2.2 SC 2.5.8 min is 24px AA; 2.5.5 enhanced 44px — verify before quoting), spacious density, no drag-only or hover-only actions, shortcuts shown, larger gaps |
| motor 2 | repeated mis-taps / rage clicks + coarse | focus-flow, one primary action per stage, confirm via large buttons |
| vision ≥1 | zoom ≥150%, prefers-contrast, forced-colors | high contrast tokens, linear reading order, reflow without horizontal scroll at 320 CSS px (SC 1.4.10) |
| vision 2 | zoom ≥300% | single column, charts replaced by data tables with text summaries |
| cognitive ≥1 | long dwell, backtracks, user chose "too much" | lower load budget, progressive disclosure, plain-language labels, stepper |
| cognitive 2 | repeated struggle + user accepted simplification | focus-flow, one decision per screen |
| situational | viewport/zoom, saveData, coarse | narrow layouts, drop heavy charts, skip animations |

## 7. Morph controller (`lib/morph/*`)
State machine: `idle → proposing(plan, cause) → applying → applied(plan)`; `applied → undo → applied(prev)`.
- cause=`explicit` (typed intent / scenario click): apply at next step boundary (immediately if none in progress).
- cause=`device`|`behavior`: **propose** via non-modal banner (`role=status`, polite, dismissible, no timeout). Never apply silently.
  - Refinement (T10, `lib/morph/proposals.ts`): only a *structural* change (archetype, nav, stage contents, globals, drawer, charts↔tables) is proposed. A change that only adjusts density, target size, contrast or motion moves nothing, so it follows the device at once (still announced, still undoable): asking "reduce motion?" of someone who just turned it on in their OS would be absurd.
  - Initial load plans with the first real device reading, so a phone never sees a desktop layout and then a suggestion.
- Hysteresis: 60 s cooldown per cause; after 2 dismissals stop proposing that cause this session; `pinned` blocks all non-explicit morphs. Undoing an accepted suggestion counts as a dismissal. The Simulate panel shows the current state ("paused for 42 s", "off for this session") and can reset it.
- Before apply: snapshot focused `data-morph-key`, selection and form values into a store keyed by component id (zustand). After apply: restore focus to the same key; if absent, focus the stage heading (`tabIndex=-1`). Announce: "Layout changed: {summary}." and expose an Undo button directly after.
- Animation: `document.startViewTransition` when available and not reduced-motion (shared `view-transition-name` = morph key); else instant.

## 8. Intent resolution (`lib/intent/*`)
- **Deterministic matcher** (default): tokenize + light stemming; each intent has weighted keywords and phrase patterns; confidence = normalized overlap; below 0.35 → return `clarify` (top 3 chips) instead of guessing.
- **LLM** (designed, not built; `POST /api/intent`): input `{text, viewportClass}` only (no PII). Provider behind `lib/llm/client.ts`. Use structured output / tool schema with `intentId` as an **enum** from the catalog, temperature 0, small token cap. Server re-validates with zod. Timeout 5 s (AbortController). Cache: normalized text hash → result, pre-seeded fixtures for demo scenarios. Per-IP token bucket (~20/min; note it is instance-local on serverless). Key is server-side only. Free text is never rendered unescaped; model output can only select from the enum (prompt-injection safe by construction).
- Any failure → matcher. UI shows a small "AI on / off" toggle and which path produced the plan.

## 9. Feedback & adaptation (`lib/signals/*`, `lib/prefs/*`)
**What is built (Dec 7)** — the rest of this section is the original design and is not built:
- `lib/signals/behavior.ts`: one live detector, *going back* = moving to an earlier step, or Undo (counted once the undone layout is on screen). 2 within 120 s sets `behavior.backtracks`, which `deriveNeeds` already maps to cognitive 1 (COG_STRUGGLE; 4 → cognitive 2). The value is the peak for the current task, so it does not decay into a suggestion to revert; it resets when the viewer picks a task. Offered with cause `behavior` through the same contract check, banner and hysteresis as device changes; never applied silently. A bring-back from the drawer only keeps the struggle signal if the viewer accepted it.
- `lib/prefs/memory.ts`: per `intentId × cause` tally of accepted / declined (undoing an accepted suggestion = declined) in `localStorage`, zod-validated on load. Declined ≥ 2 and more than accepted → that cause is not offered for that task (across visits). Accepted more than declined → the banner says so, and the going-back trigger drops to 1. It never applies a layout. "Turn suggestions back on" / "Forget my choices" / tour "Start over" clear it.

Heuristics (tunable constants in `lib/signals/thresholds.ts`; calibrate with scripted sessions; describe honestly as heuristics):
- rage click: ≥3 clicks within 700 ms inside a 40 px radius · mis-tap: click on non-interactive element then an adjacent interactive one within 1.5 s · dwell: step time > max(45 s, 2× median) · backtrack: ≥2 previous-step navigations.
- Explicit feedback: "Too much" / "Too little" / "Wrong task" buttons on the why-panel.
- `PreferenceModel`: per-component weight and density bias in [-1, 1], decays ×0.9 per session, persisted in localStorage (fallback in-memory). Feeds planner step 3 and 9. Never leaves the browser.

## 10. Why panel & tree diff (`lib/diff/*`)
Flatten plan to keyed nodes (key = component id): ops `added | removed | moved(from→to) | changed(density/emphasis)`, plus plan-level changes (archetype, nav, density, a11y). Each op links to the `Reason` that caused it. UI: plain-English summary on top, expandable tree diff, "Export plan JSON". Golden tests on diff output.

## 11. Data layer
Deterministic seeded generator (fixed seed) → ~2k transactions with gateway, BIN/issuer, failure codes (issuer decline, timeout, 3DS failure, fraud rule), event chains, settlements (some mismatched), disputes, alerts. Served by Next route handlers `GET /api/data/[resource]`. Synthetic only; say so in README (organizers may publish screenshots).

## 12. Component catalog (payments-ops) — build these first
| id | purpose | cost | required for |
|---|---|---|---|
| kpi-strip | success rate, volume, failures | 1 | monitor_overview |
| volume-trend | chart | 2 | monitor_overview |
| failed-tx-table | list + filters | 3 | investigate_failures |
| failure-reasons | breakdown by code (root cause) | 2 | investigate_failures |
| tx-detail | selected txn + attempts | 3 | investigate_failures |
| event-timeline | events for selected txn | 2 | investigate_failures |
| related-events | similar failures by gateway/BIN/merchant | 3 | investigate_failures |
| resolution-actions | retry, contact issuer, mark resolved (confirm) | 2 | investigate_failures |
| settlements-list | settlement batches | 3 | reconcile_settlement |
| settlement-recon | mismatch highlighter | 3 | reconcile_settlement |
| disputes-queue | open disputes | 3 | handle_dispute |
| dispute-evidence | evidence form | 4 | handle_dispute |
| alerts-feed | alerts | 2 | triage_alerts |
| global-search, quick-export, action-log | globals / audit | 1 | — |
Each has compact/comfortable/spacious variants, `data-morph-key`, labelled controls, and uses `ui/` primitives that honor target-size tokens.

**Intent flows:** investigate_failures = failed-tx-table → failure-reasons → tx-detail + event-timeline → related-events → resolution-actions · reconcile_settlement = settlements-list → settlement-recon → quick-export · handle_dispute = disputes-queue → dispute-evidence (evidence is the response; until 8 Dec this flow ended on resolution-actions, which acts on a failed payment, not a dispute) · triage_alerts = alerts-feed → failure-reasons → failed-tx-table · monitor_overview = all widgets (~16–20).

## 13. Benchmark harness (`bench/*`)
Playwright + axe-core (`bench/run.mjs`). Scenarios × profiles, each run on **baseline (fixed dashboard)** vs **MorphDesk**. Task: "retry one failed transaction".
Metrics (proxy, deterministic, reproducible): keyboard focus moves (Tab or Shift+Tab) to reach and activate the action · clicks/taps · smallest interactive target (px) · interactive elements visible per screen at decision points · horizontal scroll at 320 CSS px / 200–300% zoom · axe violations. Output `bench/results.json`, rendered at `/bench`. Label clearly: simulated proxy metrics, not a user study.

## 14. Scalability story (state honestly)
Stateless route handlers; planner is a pure function (runs on server, edge or worker) and its output is cacheable by input hash; per-tenant registry/config JSON; a new domain = a new `domains/<name>/` folder exporting one `Domain` (`lib/domain.ts`: registry, intents, components, data hook), plus an optional `startTask(intentId)` that opens the obvious first item when a task is asked for (newest failure of the main pattern, dispute due soonest, claim waiting longest; it changes what panels show, never the layout), passed to `buildPlan({ registry, intents })`, `matchIntent(text, intents)` and `<Console domain>`; payments-ops is the default everywhere. Built: `domains/claims-intake` at `/claims` (S1), with its own 2,500-plan fuzz. Convention to know: at cognitive level 2 the planner keeps only the global with id `global-search`. Navigation between consoles is a full page load on purpose: Next's Activity keeps a left page in the DOM, and two consoles share one morph store and element ids; `LayoutPlan` is JSON and renderer-agnostic, so other renderers (voice, AR/VR, native) could consume it later — a design property, not built.

## 15. Failure modes
| Failure | Mitigation |
|---|---|
| LLM down/slow/invalid (LLM path not built) | 5 s timeout → matcher; zod rejects; toggle visible |
| Plan violates invariants | repair → last valid → safe focus-flow |
| Focus lost on morph | restore by key → stage heading |
| Morph flip-flopping | hysteresis + cooldown + pin |
| View Transitions unsupported | instant swap |
| localStorage blocked | in-memory store |
| Judge opens app cold | landing has scenario chips + "Simulate context" panel; no login |
| Safari/Firefox differences | feature-detect; manually test Chrome + Firefox (+ Safari if available) |

## 16. Tests
Unit (planner steps, matcher, diff) · invariants I1–I11 · golden plans for 5 scenarios (S1 desktop+investigate, S2 phone+coarse+investigate, S3 zoom 300%+investigate, S4 keyboard-only+reconcile, S5 cognitive+dispute) · e2e keyboard flow · axe on every archetype · bench.
