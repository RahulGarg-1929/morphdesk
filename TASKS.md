# TASKS.md — MorphDesk build plan

Legend: `[ ]` todo · `[~]` in progress · `[x]` done. (est) = hours. `needs:` = dependencies.
Update checkboxes and AGENTS.md "Handoff log" before stopping. Work top to bottom unless the owner says otherwise.

## Clock (IST)
- Now: Dec 3 ~00:30. Sleep first; start T01 ≈ 09:00.
- Day 1 = Dec 3 · Day 2 = Dec 4 · Day 3 = Dec 5 · Dec 6 = emergency buffer only.
- **Feature freeze: Dec 5 17:00. Real submission target: Dec 5 by 23:00.** (Exact cutoff time on Dec 6 is not published — don't gamble.)

## Day 1 — walking skeleton + first morph (≈10h)
- [x] **T01 Scaffold + deploy** (1h) — Next.js App Router, TS strict, Tailwind, ESLint/Prettier, Vitest, zod, zustand; public GitHub repo; Vercel connected; GitHub Action: typecheck+lint+test. `.env.example`. **AC:** Vercel URL loads; CI green. *Done 2026-12-04: repo public, CI green, deployed to https://morphdesk.vercel.app. Prettier not added (skipped).*
- [x] **T02 Schemas** (1h) — zod + types per ARCHITECTURE §4 in `lib/schema/*`. needs: T01. **AC:** sample objects parse; invalid ones rejected; unit tests.
- [x] **T03 Synthetic data + API** (1h) — seeded generator + `GET /api/data/[resource]`. needs: T01. **AC:** same seed ⇒ same data; failed-tx filter works.
- [x] **T04 Payments-ops components** (3h) — the 12 core components in ARCHITECTURE §12 (+globals), 3 densities each, `data-morph-key`, labelled controls, `ui/` primitives with target-size tokens. needs: T02, T03. **AC:** `/gallery` renders all in 3 densities; axe clean. *Done: 16 components, 37 unit tests, axe clean on 3 densities x light/raised-contrast/dark, target sizes and keyboard verified in-browser.*
- [x] **T05 Renderer + archetypes** (2h) — Shell, Stage, ComponentHost; archetypes dashboard / split-detail / focus-flow / linear-compact; nav patterns; skip-link + landmarks. needs: T04. **AC:** a hand-written LayoutPlan renders in each archetype. *Done: Shell + 4 archetypes + 4 nav patterns; skip link, landmarks, aria-live.*
- [x] **T06 Intents + matcher + planner v0 + scenario chips** (2h) — catalog, deterministic matcher, planner steps 3–8 (no needs yet), chips: Overview / Investigate failures / Reconcile / Dispute. needs: T05. **AC:** brief's example works end-to-end (dashboard → failed tx → root cause → related events → resolution), deployed. *Done and verified in a real browser.*
- **Day 1 checkpoint:** live URL; typing or clicking "Investigate today's failed transactions" visibly restructures the UI.

## Day 2 — intelligence, accessibility, feedback (≈10h)
- [x] **T07 Full constraint planner** (2.5h) — needs→effects, load budget, closure, drawer, density, a11y block, Reasons, validate+repair. needs: T06.
- [ ] **T08 Invariant + golden tests** (1.5h) — I1–I11, 5 golden scenarios. needs: T07. **AC:** all pass in CI.
- [x] **T09 Morph controller** (2h) — propose/apply/undo/pin, focus restore, aria-live, view transitions, reduced-motion. needs: T07. **AC:** keyboard user keeps focus through a morph; Undo restores exact `plan.id`. *Done 2026-12-05: apply/undo/pin, propose banner (Switch layout / Not now, Undo right after accepting), hysteresis (60 s cooldown, off after 2 dismissals, undo counts as a dismissal), View Transitions per component (skipped under reduced motion). Verified by keyboard in Chromium.*
- [x] **T10 Signals + needs + proposals + Simulate-context panel** (1.5h) — device signals, `deriveNeeds`, proposal banner; panel to override viewport/pointer/zoom/contrast/reduced-motion so judges see adaptation on desktop. needs: T09. *Done 2026-12-05: Simulate panel (width, zoom, pointer, keyboard-only, contrast, motion, data saver) shows what the planner infers and the suggestion state; structural changes are proposed, spacing/contrast/motion-only changes follow the device. Axe covers panel + banner, light and dark.*
- [ ] **T11 LLM intent API** (1.5h) — `/api/intent`, provider adapter, zod, 5 s timeout, cache + fixtures, rate limit, AI on/off toggle. needs: T06. **AC:** works with key unset (falls back silently).
- [ ] **T12 Feedback + behavior detectors + preference model** (1h) — rage click, mis-tap, dwell, backtrack; feedback buttons; PreferenceModel. needs: T10. (Trim to rage-click only if behind.)
- **Day 2 checkpoint:** deployed; invariants green; ability-driven morph with proposal banner works; LLM optional.

## Day 3 — proof, polish, packaging (≈10h)
- [x] **T13 Why panel + tree diff + plan JSON export** (2h) — needs: T07. *Done 2026-12-05: `lib/diff/tree.ts` (added / moved / to drawer / kept + archetype, steps, nav, density), `renderer/WhyPanel.tsx` (tree with "new here" / "moved from X" markers, needs with evidence, layout decisions, plan JSON view + download). Every on-screen component and global now has a planner reason (new FLOW and GLOBAL codes), enforced by a test.*
- [x] **T14 Bench harness + `/bench` page** (2h) — Playwright + axe, baseline vs morph, results.json. Honest labels. needs: T09, T10. *Done 2026-12-05: `npm run bench` (bench/run.mjs) — task "retry one failed transaction", baseline `/baseline` (all 16 panels, same components) vs MorphDesk, desktop / phone / 320 px, keyboard + pointer; 7 metrics; `/bench` shows each with a Better column (baseline wins clicks/taps on every profile, and the page says so). Found 2 real a11y bugs (reflow, label-in-name).*
- [~] **T15 Accessibility pass** (2h) — keyboard-only walkthrough of every archetype; NVDA (Windows) or VoiceOver; 200%/300% zoom; contrast; fix issues; record what was tested in README. *Automated part done 2026-12-05: `tests/a11y/keyboard.mjs` (in verify) tabs through 7 layouts — desktop dashboard/split, phone focus-flow/linear, 200% and 300% zoom widths, forced colours — checking focus ring, accessible name, not obscured, no trap; 320 px reflow on 4 pages; axe on 16 states. Fixed: bottom bar hid focus (2.4.11), selected state invisible in forced colours (1.4.1), reflow overflow x2 (1.4.10), label-in-name x2 (2.5.3). REMAINING (owner, by hand): NVDA + Chrome pass using the checklist in README "Accessibility: what was tested"; then tick.*
- [x] **T16 UX polish + judge onboarding** (1.5h) — baseline must look like a real product, not a strawman; empty/error/loading states; 60-second guided path; mobile check. *Done 2026-12-05: 60-second tour (each step performs its action, Start over), data-error alert with Try again, phone header folds the scenario chips so content shows on the first screen, sidebar beside content on desktop, real titles in nav, baseline panels sized fairly. Mobile checked by emulation only; real-phone check is in the Dec 5 rehearsal.*
- [x] **T17 README + diagram + disclosure** (1h) — problem, solution, architecture (Mermaid from ARCHITECTURE §3), how to run, bench method, AI/third-party disclosure, limitations. *Done 2026-12-05: README rewritten for judges (60-second path, trust model, Mermaid of what is actually built, module map, bench table on de51d54, tests, accessibility record, disclosure, limitations), every claim checked against code/tests. SUBMISSION.md fields updated to match. `.env.example` no longer claims an LLM path. OWNER: fill the screen-reader line in README after the NVDA pass, and the video link.*
- [ ] **T18 Demo video ×2** (1.5h) — script in SUBMISSION.md; record once with LLM on, once off; upload unlisted/public with no login.
- [ ] **T19 Submission dry-run + submit** (0.5h) — fill every SUBMISSION.md field, verify all links in incognito + phone, backup zip + second git remote, submit. **Do this Dec 5 night.**

## USP tasks (D-09) — these are what sets the entry apart; treat as core, not extras
- [x] **U1 Morph Contract badge + fuzz** (2h) — extends T07/T08: `validatePlan` returns a per-invariant pass list; shell shows a live "11/11 checks passed" badge; `tests/invariants/fuzz.test.ts` runs >=2000 random context x needs x intent combinations and asserts zero violations. needs: T07. **AC:** badge visible in the demo; fuzz count printed in CI output. *Done: badge shows 11/11 live; fuzz = 2500 plans, 0 violations, 6 distinct layout shapes.*
- [x] **U2 Why-not explanations** (1.5h) — extends T13: every drawer item is clickable and answers "why is this not on screen, and how do I reach it" from the planner's own `Reason` list (never hand-written copy). needs: T13. **AC:** every demoted component has a reason; none says "unknown". *Done 2026-12-05: each drawer item shows its DRAWER_* reason and a "Show" button; the planner takes `include` (hard include before closure + splitting), goes to the right step and focuses the panel. Tests: every drawer item in 5 intents x 4 contexts has a reason; all 181 bring-backs pass the full contract.*

## Stretch (only if ahead — never at the cost of Day-3 items)
- [ ] **S3 Voice renderer** (2h) — same `LayoutPlan` spoken as a linear audio guide (Web Speech API). Only if T01–T13 are green on Day 3 morning. Describe honestly: a second renderer over one plan, not an AR/VR product.
- [ ] **S1 Second domain** `claims-intake` (3h) — proves "new domain = new registry".
- [ ] **S2 Command palette (Ctrl+K)** (1h) — fast intent entry, keyboard-first.

## Cut order if behind
S* → T12 (keep rage-click only) → T14 to 4 metrics → T16 extras. **Never cut:** T05–T11, T13, T15, T17–T19.
