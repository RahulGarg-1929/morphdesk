# AGENTS.md — MorphDesk (SNH'26 · Web Development · WD-02 WebMorph)

> Single source of truth for ANY agent or human continuing this project (Claude, Codex, Cursor, Copilot, Gemini CLI…).
> Read this file fully, then `TASKS.md`. Read `ARCHITECTURE.md` only for the sections you need. `SUBMISSION.md` = submission kit.
> **Before you stop for any reason (limit, crash, handoff): tick tasks in TASKS.md and add a Handoff log entry below.**

## 1. Mission
Finish in the Top 10 (aim higher) of the Web Development track at the SpectoV National Hackathon (individual, India). Prize: ₹10k + 6-month paid internship at SpectoV (AR/VR assistive-tech startup — **the judges are SpectoV's team**). Owner: Rahul, solo student. Strongest stack: React/Next.js, Node, TypeScript.

## 2. Dates (IST)
Build Dec 1–6 2026 · submission deadline Dec 6 (exact time unpublished) · evaluation Dec 7–13 (may include demos/technical checks) · winners Dec 14. **Treat Dec 5 23:00 as the real deadline; feature freeze Dec 5 17:00.** No edits after the deadline.

## 3. Product
MorphDesk: a payments-operations console (synthetic data) whose whole UI is generated from a typed `LayoutPlan`. Intent (typed, clicked or inferred) + local functional needs → deterministic constraint planner → renderer restructures hierarchy, navigation, interaction sequence, density, controls (not CSS resizing). Morphs are explainable (why-panel + tree diff), reversible (undo/pin) and consent-based when inferred.
**Hero demo = the brief's own example:** 20-widget dashboard → "Investigate today's failed transactions" → Failed Transactions → Root Cause → Related Events → Resolution. It must work flawlessly.

## 4. Scoring map (rubric → what we must show)
| Criterion | Weight | Show |
|---|---|---|
| Technical Implementation | 25% | typed pure planner, invariants I1–I11 tests, CI, clean repo + architecture diagram |
| Innovation & Originality | 20% | passive inference + propose/apply/undo, constraint planner, why-panel/tree diff |
| Problem Solving & Impact | 20% | concrete personas (phone on-call, keyboard-only, 300% zoom, overloaded) tied to real WCAG 2.2 criteria; any statistic must be verified |
| User Experience | 15% | baseline looks like a real product; smooth morph; focus preserved; no layout surprises |
| Scalability & Feasibility | 10% | registry-driven domains, cacheable pure planner, works without LLM |
| Presentation & Demo | 10% | 3-min video, 60-second judge path, scenario chips, Simulate-context panel |

## 5. Locked decisions (don't relitigate without the owner)
- **D-01** Challenge WD-02. Runner-up WD-04 (more measurable but less impactful/UX; no SpectoV mission fit). WD-01/03/05 rejected for demo risk or scope.
- **D-02** Domain = payments-ops console (it IS the brief's example). Second domain `claims-intake` = stretch S1 only.
- **D-03** LLM never writes layout; it only maps text → intent id + slots (zod, enum). Deterministic fallback is the default; 5 s timeout.
- **D-04** Explicit intent auto-applies at a step boundary; inferred changes are *proposed* (banner); everything undoable; "Pin layout" toggle; hysteresis.
- **D-05** Needs are functional (motor/vision/cognitive/situational), inferred locally, never sent to a server, never ask users to declare a disability.
- **D-06** No fabricated results. Benchmarks = scripted proxy metrics, labeled as such. Don't claim "works for blind users" unless tested with a screen reader.
- **D-07** Synthetic data only.
- **D-08** Stack: Next.js App Router + TS strict + Tailwind + zod + zustand + Vitest + Playwright/axe + Vercel; one LLM provider behind `lib/llm/client.ts`.
- **D-09 (USP — the thing we are judged on)** "Adaptation you can trust and audit." Most WD-02 entries will show a clever re-layout; the risk a team that builds assistive tech cares about is an adaptive UI that hides controls, shifts under the user, or cannot explain itself. Three parts, in priority order:
  1. **Morph Contract** — every plan is checked against invariants I1–I11 before it renders; the shell shows a live "11/11 checks passed" badge; CI fuzzes thousands of random context × needs × intent combinations and reports the real violation count (tasks U1, T08).
  2. **Why / Why-not** — the why-panel explains what changed, and clicking any drawer item explains why it is *not* on screen and how to reach it (task U2, extends T13).
  3. **One plan, second renderer** — the same `LayoutPlan` spoken as a linear audio guide via Web Speech API. Ties to SpectoV's AR/VR work without overclaiming. **Stretch only** (task S3); do not start it unless T01–T13 are green on Day 3 morning.
  Honest limit, stated in the README: the fuzz proves our own rules hold, not that real users perform better.
- **D-10 Definition of done** — a task is ticked only when `npm run verify` passes. That is the rule, not a suggestion: it runs typecheck, lint, unit tests, a production build and the real-browser axe scan, all from a clean state (CI uses a fresh checkout, and a stale `.next` once hid a real type error). `npm run verify -- quick` skips the build and the browser scan for fast loops, but the full run must pass before ticking. New logic needs new tests. UI work also needs a keyboard-only check by hand. Never tick a task on "it compiles".

## 6. Repo map (target)
```
app/ (page.tsx, bench/, gallery/, api/intent, api/data/[resource])
domains/payments-ops/ (registry.ts, intents.ts, components/, data/seed.ts)
lib/ schema/ signals/ intent/ planner/ morph/ prefs/ diff/ llm/
renderer/ (Shell, Stage, ComponentHost, archetypes/)
ui/ (primitives with target-size tokens)
tests/ (unit/, invariants/, golden/, e2e/)   bench/ (run.ts, scenarios.ts, results.json)
AGENTS.md CLAUDE.md ARCHITECTURE.md TASKS.md SUBMISSION.md README.md
```

## 7. Commands
**`npm run verify`** — the definition of done (D-10). Clean typecheck + lint + unit tests + production build + real-browser axe scan, with its own server on a free port. ~45s.
**`npm run verify -- quick`** — typecheck + lint + unit tests only. ~10s. For fast loops, not for ticking a task.

Individually: `npm run dev` · `npm run typecheck` · `npm run lint` · `npm test` · `npm run build` · `npm run bench` (T14, not yet).
`npm run test:a11y` needs a server already running; `npm run verify` handles that for you.

**First-time setup on a new machine:** `npm install`, then `npm i -D playwright` and `npx playwright install chromium` (the axe scan drives a real browser; colour-contrast results are meaningless without one).

### Test layers (all must stay green to the end)
unit (Vitest) → registry consistency → invariants + fuzz (U1/T08) → golden plans (T08) → real-browser axe (`test:a11y`) → Playwright keyboard e2e (T14) → benchmark (T14) → manual screen-reader pass (T15).
Final rehearsal, Dec 5 evening: cold start the live URL in incognito, on a phone, with no LLM key, in a second browser. After feature freeze: fixes and tests only.

## 8. Rules for agents
1. Take the first unblocked `[ ]` task in TASKS.md; mark `[~]` when starting, `[x]` only when its acceptance criteria are met.
2. Changing a contract in `lib/schema/*` ⇒ update ARCHITECTURE.md §4 in the same commit and note it in the log.
3. Keep `main` deployable; small, meaningful commits (judges may inspect history).
4. No secrets in git; maintain `.env.example`.
5. Every morph must preserve focus, announce via aria-live and respect reduced motion. Accessibility is a feature, not polish.
6. Prefer simple readable code; the owner must be able to explain every module. Note any non-obvious decision in a short comment.
7. Never invent numbers or claims. Cite or omit. Keep the README "AI & third-party disclosure" current.
8. Cut order if behind: S* → T12 (rage-click only) → T14 to 4 metrics → T16 extras. Never cut T05–T11, T13, T15, T17–T19.

## 9. Status board (update every session)
- Phase: **Day 3** (proof, polish, packaging)
- Last completed task: **T17** (README, SUBMISSION fields)
- Next task: owner — push to GitHub (deploys Vercel), T15 NVDA pass (fill README line), T18 video, T19 submit. Agent-doable if time allows: T08 golden plans, T11 LLM intent (optional), T12 detectors (cuttable)
- Live URL: https://morphdesk.vercel.app · Repo: https://github.com/RahulGarg-1929/morphdesk (public, CI green)
- Blockers / open questions: confirm exact submission cutoff time and form fields on the Submit page; choose LLM provider (any structured-output model; must work with key unset).

## 10. Handoff log (newest first)
- 2026-12-05 05:10 IST — Claude (Claude Code): pre-submission doc review. CLAIM CORRECTED: `checkContract` runs 10 rules (I1–I9, I11); I10 comes from `undoCheck` only when history is non-empty, so the badge reads 10/10 at first render and 11/11 after the first morph. README and SUBMISSION no longer say "11 invariants before every render"; they say the badge shows how many of the 11 rules applied. README: new "Who this is for" section (owner's text), benchmark row directions, the click-count trade reframed (monitoring on a wide screen stays a dashboard — tests/unit/planner.test.ts:76), screen-reader line now states "Not tested with a screen reader" until the owner's NVDA pass, task numbers removed. SUBMISSION: DRAFT markers and internal notes removed, Title = "MorphDesk", tagline moved into the solution overview. de51d54 (benchmark commit) is in public history, so bench not re-run.
- 2026-12-05 04:35 IST — Claude (Claude Code): T17 done. README rewritten for judges; diagram shows only what is built (no LLM, no preference model, no live detectors — README Limitations says so). Fact-checked every number against tests/results: 147 tests, fuzz 2500/0/6, bring-back 181, 11 axe console states, bench table = bench/results.json (de51d54). SUBMISSION.md: key features, tech stack, AI disclosure, limitations, 60-second path and video script updated to match the app (old script relied on struggle detection, which is not wired). `.env.example` comment corrected. NOT PUSHED: all of today's commits are local; pushing main deploys Vercel — owner's call.
- 2026-12-05 04:10 IST — Claude (Claude Code): T15 (automated part) + T16. NEW: `tests/a11y/keyboard.mjs` runs inside verify (7 layouts; focus ring, name, not obscured, no trap); verify also checks 320 px reflow on /, /baseline, /gallery, /bench and axe-scans tour states. FIXED, ALL FOUND BY TOOLS NOT BY READING CODE: sticky bottom bar covered focused elements on phones (2.4.11, now scroll-padding from its measured height); selected tab / pressed chip invisible in forced colours (1.4.1, Highlight border + underline); KPI tiles overflowed 320 px at spacious density (1.4.10, grid now sized by the panel). T16: `app/tour.tsx` "60-second tour" button; data-error alert with Try again (tested by forcing /api/data to 500); on narrow plans the scenario chips fold into "Or start from a common task (5)" so a phone shows content on its first screen — the bench counts that extra tap; dashboard sidebar now beside content on desktop; nav shows titles; registry "Today at a glance" renamed "At a glance" (KPIs are the latest 500 transactions, not today). BENCH re-run on de51d54: focus moves 25 -> 17/18, clicks 2 -> 4/7 (baseline wins, stated), interactive 38 -> 23/24, phone target 32 -> 48 px, action position ~3x nearer the top, h-scroll 0 = 0, axe 0 = 0. NOT DONE: screen-reader pass (owner), real-phone check (rehearsal). Next: T17 README.
- 2026-12-05 03:00 IST — Claude (Claude Code): T14 done. `bench/run.mjs` + `npm run bench` (builds, own server via new `scripts/server.mjs`, shared with verify), `/baseline` (fixed dashboard, all 16 panels, same components; KPI strip + failed table full width so it is not a strawman), `/bench` page. RESULTS (commit 9e32ee8, simulated proxy metrics): keyboard focus moves 25 -> 16; clicks/taps 2 -> 4 (desktop) / 6 (phone, 320 px) = BASELINE WINS, stated on the page; interactive elements when acting 38 -> 21-23; smallest target on phone 32 -> 48 px; Retry position 1376/3141/3275 px -> 309/826/588 px down the page; horizontal scroll 0 = 0; axe 0 = 0. Metric is fewest Tab-or-Shift+Tab moves per step. FOUND BY THE BENCHMARK (both real, both fixed): (1) a visually-hidden span inside table headers escaped the table's scroll wrapper and gave EVERY page a 63-69 px horizontal scrollbar at 320 px (WCAG 1.4.10) — wrapper is now `relative`, and verify now checks reflow at 320 px on /, /baseline, /gallery, /bench; (2) table row buttons swapped visible text to "Selected" while keeping aria-label "Investigate tx…" (WCAG 2.5.3); now stable name + aria-pressed + check mark. Also: harness first measured only at the decision point, which hid the reflow failure — it now records the worst overflow along the path. UX CHANGE: after an explicit intent (chip or typed) focus moves to the new first step heading (route-change pattern); load/inferred changes still never move focus. Verify axe scan now also covers /bench (light, dark) and /baseline. Next: T15.
- 2026-12-05 02:35 IST — Claude (Claude Code): T13 + U2 done. `lib/diff/tree.ts` (pure diff by placement: step title / globals / drawer), `renderer/WhyPanel.tsx` ("Why this layout?" button in the header), plan JSON view + download. U2: drawer items have a "Show" button; `PlanInput.include` hard-includes them (step 2b, before closure and splitting, so dependencies come along and the budget still holds); console navigates to the step and focuses the panel heading. SCHEMA CHANGE: `LayoutPlan.inputs.include?: string[]` (ARCHITECTURE §4 updated). Planner now emits FLOW and GLOBAL reasons, so every on-screen component is explained (test-enforced) — plan ids changed as a result, expected. New test `tests/invariants/include.test.ts`: 181 bring-backs across 5 intents x 4 contexts, all pass the contract; verify prints that count. FOUND BY AXE: "Show it" buttons with aria-label "Show X in this layout" failed WCAG 2.5.3 label-in-name; visible text is now "Show" + visually hidden title. Verified by keyboard in Chromium: download id = on-screen plan id; Show -> 11/11 checks, focus on the restored panel, announced; Undo restores exact id. KNOWN for T16: registry title "Today at a glance" vs on-screen heading "At a glance". KNOWN: Undo after a bring-back keeps the item in the console's `include` state, so a later device suggestion would include it again. 147 unit tests. Next: T14.
- 2026-12-05 02:10 IST — Claude (Claude Code, VS Code): T09 + T10 done. BASELINE WAS RED on arrival: every test file failed with "Cannot read properties of undefined (reading 'config')" because VS Code opened the folder as `c:\` and Vitest loaded two copies of its runner; `scripts/vitest.mjs` now upper-cases the drive letter (npm test + verify use it). T10: `lib/morph/proposals.ts` (pure: structural-change test, hysteresis gate, summary from planner Reasons), store gains offer/accept/decline/resetSuggestions, `renderer/ProposalBanner.tsx`, `renderer/SimulatePanel.tsx`; console waits for the first real device reading so a phone never sees desktop then a banner. DESIGN REFINEMENT (ARCHITECTURE §8): only structural changes are proposed; density/target/contrast/motion-only changes follow the device at once (announced, undoable). T09: View Transitions via `morphTo` in the store, per-component `view-transition-name` (safe because I7 places each component once), none under reduced motion. FOUND BY BROWSER TESTING: (1) with View Transitions the state update runs a frame later, so `accept()` reading `get().plan` right after `apply()` saw the old plan and the banner never reached "Layout switched"; `apply` now takes `extra` state merged into the same update; (2) stopping `next start` from a tool left its worker holding the port and serving the OLD build — kill the port's PID, or just use `npm run verify`. Verified by keyboard in Chromium: phone width -> banner, plan unchanged; Switch layout -> focus on "Layout switched", next Tab = Undo; Undo restores exact plan id; Not now keeps layout, focus to main; pin blocks; cold phone load has no banner; 0 console errors. Tab stops to hero chip are now 8 (new Simulate button in the header). KNOWN: first Tab infers keyboard-only and bumps density to spacious immediately (non-structural; pre-existing behaviour). 119 unit tests. Next: T13.
- 2026-12-04 01:40 IST — Claude: T05 + T06 + T07 + U1 done; T09/U2 mostly done. The hero demo works end to end and is verified in a real browser: dashboard -> "Investigate today's failed transactions" -> 4-step split view (Failed transactions / Root cause / Related events / Resolution); same intent on a phone becomes focus-flow + spacious. Added `lib/planner/*` (needs, scoring, capability closure, dependency repair, stage splitting, archetype/nav/density, content-hash plan id), `lib/intent/matcher.ts`, `lib/morph/store.ts`, `lib/signals/context.ts`, `renderer/*`, `domains/payments-ops/intents.ts`, console at `/`. 108 tests. CONTRACT: `checkContract` runs I1-I9+I11; the controller adds I10 only when there is something to undo, so the badge counts only rules that ran (shows 11/11 live). FUZZ: 2500 random context x needs x intent plans, 0 violations, 6 distinct layout shapes. FOUND BY TESTING, ALL REAL BUGS: (1) fuzz found 438/2500 violations - a step could precede the step producing its input; fixed with a dependency-repair pass + ordering before stage splitting, and the triage flow was genuinely mis-authored; (2) panels were `<section aria-labelledby>` = duplicate landmarks, now `role="group"`; (3) morph stole focus on load so the skip link was the 20th tab stop - focus is now restored only when it was inside the replaced region, and the scenario chip is reachable in 7 stops; (4) a contract-rejected morph was silently ignored with nothing announced. ALSO: soft-include floor raised to 0.45 and flow-order ranking added, so a focused task is not crowded by overview panels. Schema changed: `a11y.preferTables` (ARCHITECTURE §4 updated). Next: T10.
- 2026-12-04 00:45 IST — Claude: T04 done + USP locked (D-09) + definition of done (D-10). Added design tokens in `app/globals.css` (density / contrast / motion driven by `data-*` attributes on the shell), `ui/primitives.tsx`, `ui/density.ts`, `domains/payments-ops/{lib,store,registry,components}`, `/gallery`, and a real landing page replacing Next boilerplate. 16 components, 3 densities each. 37 unit tests; axe clean across 3 densities x light/raised-contrast/dark. FIXED BY TESTING: axe caught white-on-#338ced at 3.43:1 in dark mode — added `--accent-solid`/`--accent-on` tokens (7.0:1 light, 9.6:1 dark) separate from the chart ramp. Verified in-browser: target sizes 24/32/48px actually hold, 5 tab stops to the first Investigate action, focus ring on every stop. Chart palette validated for CVD + contrast in both modes. KNOWN: store loads the most recent 500 transactions, so KPI copy says exactly that — do not relabel it "today". Next: T05.
- 2026-12-03 23:40 IST — Claude: T03 done. `domains/payments-ops/data/{types,seed,query}.ts` + `GET /api/data/[resource]` (transactions, events, settlements, disputes, alerts; params status, gateway, bin, from, txId, severity, limit<=500). Seeded PRNG, `generateData(seed, now)` is pure; route rebuilds hourly. Built-in demo incident: NovaPay timeouts on BIN 524891 in the last 4h (critical alert al_001); settlements ~1/6 mismatched. NOTE: "today" filters use the UTC date (`from=YYYY-MM-DD`); client should pass local midnight ISO if IST-correct "today" matters. 17 tests pass; API smoke-tested on a prod build. Next: T04.
- 2026-12-03 15:45 IST — Claude: Next dev server auto-writes its own AGENTS.md; disabled via `agentRules: false` + `experimental.agentUpgrade: false` in next.config.ts. Pinned `eslint@^9` (eslint-config-next 16.5 plugins do not support 10). Typecheck/lint/test/build pass.
- 2026-12-03 14:25 IST — Claude (claude.ai chat): T01 code + T02 done. Next.js 16 + React 19, Tailwind 4, zod 4, zustand 5, Vitest 5 (needed `@types/node@^22`). Removed Google Fonts (sandbox can't fetch them; system font stack instead). `lib/schema/*` implements ARCHITECTURE §4 (zod 4 `z.partialRecord` for per-intent relevance). 7 schema tests pass. `.gitignore` allows `.env.example`. Not done: GitHub push, Vercel connect, Prettier. Next: T03.
- 2026-12-03 — Claude (claude.ai chat): chose WD-02, domain payments-ops; wrote AGENTS.md, CLAUDE.md, ARCHITECTURE.md, TASKS.md, SUBMISSION.md. No code written. Next: T01.

## 11. New agent — first 5 minutes
1. Read this file, then TASKS.md; find the first `[~]` or `[ ]`.
2. `git log --oneline -10` and `git status`.
3. `npm run verify` — confirm the repo is green **before** changing anything, so any failure you see later is yours.
4. Do the task. Keep commits small; `main` stays deployable.
5. `npm run verify` again. Only then tick it in TASKS.md and add a Handoff log entry here.

## 12. How this project has actually found its bugs
Tests passing has not meant the thing worked. Every real defect so far came from building it, running it in a real browser, and looking at the result:
- axe in a real browser found white-on-blue at 3.43:1 in dark mode (jsdom cannot see colour contrast).
- axe found two landmarks sharing a name, because panels were `<section aria-labelledby>`; they are `role="group"` now.
- A 2500-case fuzz found 438 plans where a step preceded the step producing its input.
- Driving the page with Playwright found the morph stealing keyboard focus on load, pushing the skip link to the 20th tab stop.
- A controller test found a contract-rejected morph being silently ignored with nothing announced.
So: after any UI change, run `npm run verify`, then actually open the page and tab through it. Screenshot it if you can. Do not assume green tests mean it works.
