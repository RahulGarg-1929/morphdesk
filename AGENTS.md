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

## 7. Commands (create in T01 and keep in sync)
`npm run dev` · `npm run typecheck` · `npm run lint` · `npm test` · `npm run bench` · `npm run build`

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
- Phase: **Day 1 build** (scaffold, schemas, data layer done)
- Last completed task: **T03 Synthetic data + API** (T01 deploy/CI pending owner)
- Next task: **T04 Payments-ops components**, then T05 renderer, T06 intents + planner v0
- Live URL: — (owner: connect Vercel) · Repo URL: — (owner: push to public GitHub)
- Blockers / open questions: confirm exact submission cutoff time and form fields on the Submit page; choose LLM provider (any structured-output model; must work with key unset).

## 10. Handoff log (newest first)
- 2026-12-03 23:40 IST — Claude: T03 done. `domains/payments-ops/data/{types,seed,query}.ts` + `GET /api/data/[resource]` (transactions, events, settlements, disputes, alerts; params status, gateway, bin, from, txId, severity, limit<=500). Seeded PRNG, `generateData(seed, now)` is pure; route rebuilds hourly. Built-in demo incident: NovaPay timeouts on BIN 524891 in the last 4h (critical alert al_001); settlements ~1/6 mismatched. NOTE: "today" filters use the UTC date (`from=YYYY-MM-DD`); client should pass local midnight ISO if IST-correct "today" matters. 17 tests pass; API smoke-tested on a prod build. Next: T04.
- 2026-12-03 15:45 IST — Claude: Next dev server auto-writes its own AGENTS.md; disabled via `agentRules: false` + `experimental.agentUpgrade: false` in next.config.ts. Pinned `eslint@^9` (eslint-config-next 16.5 plugins do not support 10). Typecheck/lint/test/build pass.
- 2026-12-03 14:25 IST — Claude (claude.ai chat): T01 code + T02 done. Next.js 16 + React 19, Tailwind 4, zod 4, zustand 5, Vitest 5 (needed `@types/node@^22`). Removed Google Fonts (sandbox can't fetch them; system font stack instead). `lib/schema/*` implements ARCHITECTURE §4 (zod 4 `z.partialRecord` for per-intent relevance). 7 schema tests pass. `.gitignore` allows `.env.example`. Not done: GitHub push, Vercel connect, Prettier. Next: T03.
- 2026-12-03 — Claude (claude.ai chat): chose WD-02, domain payments-ops; wrote AGENTS.md, CLAUDE.md, ARCHITECTURE.md, TASKS.md, SUBMISSION.md. No code written. Next: T01.

## 11. New agent — first 5 minutes
1. Read this file. 2. `git log --oneline -20` and `git status`. 3. Read TASKS.md and find the first `[~]`/`[ ]`. 4. `npm run typecheck && npm test` (if repo exists). 5. Continue; log before stopping.
