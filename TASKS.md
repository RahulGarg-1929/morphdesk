# TASKS.md — MorphDesk build plan

Legend: `[ ]` todo · `[~]` in progress · `[x]` done. (est) = hours. `needs:` = dependencies.
Update checkboxes and AGENTS.md "Handoff log" before stopping. Work top to bottom unless the owner says otherwise.

## Clock (IST)
- Now: Dec 3 ~00:30. Sleep first; start T01 ≈ 09:00.
- Day 1 = Dec 3 · Day 2 = Dec 4 · Day 3 = Dec 5 · Dec 6 = emergency buffer only.
- **Feature freeze: Dec 5 17:00. Real submission target: Dec 5 by 23:00.** (Exact cutoff time on Dec 6 is not published — don't gamble.)

## Day 1 — walking skeleton + first morph (≈10h)
- [~] **T01 Scaffold + deploy** (1h) — Next.js App Router, TS strict, Tailwind, ESLint/Prettier, Vitest, zod, zustand; public GitHub repo; Vercel connected; GitHub Action: typecheck+lint+test. `.env.example`. **AC:** Vercel URL loads; CI green. *Status: code done (typecheck/lint/test/build pass locally). OWNER STILL NEEDS TO: push to a public GitHub repo, connect Vercel, confirm CI is green. Prettier not added (skipped).*
- [x] **T02 Schemas** (1h) — zod + types per ARCHITECTURE §4 in `lib/schema/*`. needs: T01. **AC:** sample objects parse; invalid ones rejected; unit tests.
- [ ] **T03 Synthetic data + API** (1h) — seeded generator + `GET /api/data/[resource]`. needs: T01. **AC:** same seed ⇒ same data; failed-tx filter works.
- [ ] **T04 Payments-ops components** (3h) — the 12 core components in ARCHITECTURE §12 (+globals), 3 densities each, `data-morph-key`, labelled controls, `ui/` primitives with target-size tokens. needs: T02, T03. **AC:** `/gallery` renders all in 3 densities; axe clean.
- [ ] **T05 Renderer + archetypes** (2h) — Shell, Stage, ComponentHost; archetypes dashboard / split-detail / focus-flow / linear-compact; nav patterns; skip-link + landmarks. needs: T04. **AC:** a hand-written LayoutPlan renders in each archetype.
- [ ] **T06 Intents + matcher + planner v0 + scenario chips** (2h) — catalog, deterministic matcher, planner steps 3–8 (no needs yet), chips: Overview / Investigate failures / Reconcile / Dispute. needs: T05. **AC:** brief's example works end-to-end (dashboard → failed tx → root cause → related events → resolution), deployed.
- **Day 1 checkpoint:** live URL; typing or clicking "Investigate today's failed transactions" visibly restructures the UI.

## Day 2 — intelligence, accessibility, feedback (≈10h)
- [ ] **T07 Full constraint planner** (2.5h) — needs→effects, load budget, closure, drawer, density, a11y block, Reasons, validate+repair. needs: T06.
- [ ] **T08 Invariant + golden tests** (1.5h) — I1–I11, 5 golden scenarios. needs: T07. **AC:** all pass in CI.
- [ ] **T09 Morph controller** (2h) — propose/apply/undo/pin, focus restore, aria-live, view transitions, reduced-motion. needs: T07. **AC:** keyboard user keeps focus through a morph; Undo restores exact `plan.id`.
- [ ] **T10 Signals + needs + proposals + Simulate-context panel** (1.5h) — device signals, `deriveNeeds`, proposal banner; panel to override viewport/pointer/zoom/contrast/reduced-motion so judges see adaptation on desktop. needs: T09.
- [ ] **T11 LLM intent API** (1.5h) — `/api/intent`, provider adapter, zod, 5 s timeout, cache + fixtures, rate limit, AI on/off toggle. needs: T06. **AC:** works with key unset (falls back silently).
- [ ] **T12 Feedback + behavior detectors + preference model** (1h) — rage click, mis-tap, dwell, backtrack; feedback buttons; PreferenceModel. needs: T10. (Trim to rage-click only if behind.)
- **Day 2 checkpoint:** deployed; invariants green; ability-driven morph with proposal banner works; LLM optional.

## Day 3 — proof, polish, packaging (≈10h)
- [ ] **T13 Why panel + tree diff + plan JSON export** (2h) — needs: T07.
- [ ] **T14 Bench harness + `/bench` page** (2h) — Playwright + axe, baseline vs morph, results.json. Honest labels. needs: T09, T10.
- [ ] **T15 Accessibility pass** (2h) — keyboard-only walkthrough of every archetype; NVDA (Windows) or VoiceOver; 200%/300% zoom; contrast; fix issues; record what was tested in README.
- [ ] **T16 UX polish + judge onboarding** (1.5h) — baseline must look like a real product, not a strawman; empty/error/loading states; 60-second guided path; mobile check.
- [ ] **T17 README + diagram + disclosure** (1h) — problem, solution, architecture (Mermaid from ARCHITECTURE §3), how to run, bench method, AI/third-party disclosure, limitations.
- [ ] **T18 Demo video ×2** (1.5h) — script in SUBMISSION.md; record once with LLM on, once off; upload unlisted/public with no login.
- [ ] **T19 Submission dry-run + submit** (0.5h) — fill every SUBMISSION.md field, verify all links in incognito + phone, backup zip + second git remote, submit. **Do this Dec 5 night.**

## Stretch (only if ahead — never at the cost of Day-3 items)
- [ ] **S1 Second domain** `claims-intake` (3h) — proves "new domain = new registry".
- [ ] **S2 Command palette (Ctrl+K)** (1h) — fast intent entry, keyboard-first.

## Cut order if behind
S* → T12 (keep rage-click only) → T14 to 4 metrics → T16 extras. **Never cut:** T05–T11, T13, T15, T17–T19.
