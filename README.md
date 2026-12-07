# MorphDesk

[![CI](https://github.com/RahulGarg-1929/morphdesk/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RahulGarg-1929/morphdesk/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live%20demo-morphdesk.vercel.app-0f766e?logo=vercel)](https://morphdesk.vercel.app)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-2563eb)](LICENSE)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Next.js 16](https://img.shields.io/badge/Next.js-16-111111)
![AI at runtime: none](https://img.shields.io/badge/AI_at_runtime-none-555555)

**An interface that rebuilds its structure around what you are trying to do, and checks itself before it does.**
A payments-operations console (synthetic data) whose whole UI is generated from a typed `LayoutPlan`. Built for SpectoV National Hackathon SNH'26, Web Development track, challenge SNH-WD-02 WebMorph.

**Live:** https://morphdesk.vercel.app (no login, no API key) · **Benchmark:** [/bench](https://morphdesk.vercel.app/bench) · **Baseline it is compared with:** [/baseline](https://morphdesk.vercel.app/baseline) · **Demo video (3 min):** linked from the submission form

| The default dashboard | After typing *"Investigate today's failed transactions"* |
|---|---|
| ![The overview dashboard: KPIs, volume chart, alerts, failures, settlements and disputes on one page](docs/screenshots/1-dashboard.png) | ![The same console rebuilt as a four-step investigation: failed transactions, root cause, related events, resolution, with the failure pattern called out first and 11 of 11 safety checks passed](docs/screenshots/2-investigate.png) |
| **The safety checks behind the badge** | **The same task on a phone: one column, a stepper, bigger targets** |
| ![The Morph Contract panel listing the 11 rules this layout passed, each with what it checked](docs/screenshots/4-contract.png) | <img src="docs/screenshots/5-phone.png" width="320" alt="On a phone the investigation is a guided one-column flow: Back, Step 1 of 4, Next, then the failure pattern and the failures as cards"> |

**Contents:** [Try it](#try-it-in-60-seconds) · [Problem](#the-problem) · [Who it is for](#who-this-is-for) · [What it does](#what-it-does) · [Why you can trust it](#why-you-can-trust-it) · [Architecture](#architecture) · [Evidence](#evidence) · [Accessibility](#accessibility-what-was-tested) · [Run it](#run-it) · [Disclosure](#ai-and-third-party-disclosure) · [Limitations](#limitations)

## Try it in 60 seconds

Open the live site (no login) and press **60-second tour**. Each step does the thing for you:

1. **Ask: investigate failures.** The overview dashboard becomes a four-step investigation: Failed transactions → Root cause → Related events → Resolution. It opens on the newest failure of the main pattern (50 of 75 failures are one gateway timing out on one card range), so every step has something to show; any row switches to another failure. The badge at the top shows that the new layout passed its 11 safety checks before it was drawn.
2. **Simulate a phone.** Nothing moves under you. A suggestion appears with the planner's reasons; choose **Switch layout** and the same task becomes a one-column guided flow with bigger targets. (On a real phone the page already opened in the phone layout, so this step simulates a wide screen instead and the suggestion goes the other way.)
3. **Show why.** Every panel, where it went and why, from the planner's own reasons. At the bottom, **Why not?** explains each hidden panel and brings any of them back.
4. **Undo** restores the exact previous layout.
5. **Open the benchmark**: scripted measurements against a conventional dashboard, including where the dashboard wins.

## The problem

Operations consoles show everyone the same dashboard: the on-call engineer on a phone, the person who cannot use a mouse, the person reading at 300% zoom, the person three hours into an incident. Responsive CSS changes sizes, but the hierarchy, navigation and order of steps stay the same, and they are wrong for the task and for the person.

The usual fix, an interface that adapts itself, creates a new problem, and it is the one an assistive-technology team will worry about first: controls that disappear, layouts that shift under you, and changes nobody can explain. So MorphDesk is built around one idea: **adaptation you can trust and audit.**

## Who this is for

Operations consoles are used under pressure, by people whose circumstances vary far more than the interface does:

- **The on-call engineer at 3 am**, on a phone, one-handed, needing one answer and not twenty widgets.
- **The analyst who works by keyboard**, for whom every extra focus move is a cost paid again on every ticket, all day.
- **The person reading at 300% zoom**, for whom a dense grid becomes horizontal scrolling and lost context.
- **Anyone three hours into an incident**, whose attention is already spent and who does not need 38 controls competing for it.

Most of these are situational as often as permanent: the same person is a keyboard user on Tuesday and a one-handed phone user on Thursday. An interface that can only be configured once, by someone who knows to go looking for settings, does not help any of them. One that reconfigures itself — and can prove it has not hidden anything they need — might.

## What it does

**Structure, not size.** Intent (typed or clicked) plus locally inferred functional needs go into a deterministic constraint planner. The planner decides the archetype (dashboard, split view, guided flow, single column), navigation (sidebar, tabs, stepper, bottom bar), which panels appear in which step and in what order, density and target size, and whether charts become tables.

| Situation | What changes |
|---|---|
| "Investigate today's failed transactions" on a desktop | Dashboard becomes a 4-step split view with tabs; unrelated panels move to the drawer |
| The same task on a phone, or at 200–300% zoom | Guided one-column flow with a stepper; 48 px targets |
| Touch input | Larger targets and spacing (WCAG 2.2 SC 2.5.5 / 2.5.8) |
| Keyboard-only use (Tab with no pointer) | Larger targets and spacing |
| Very high zoom or data saver | Charts render as data tables |
| Going back twice within 2 minutes (to an earlier step, or Undo) | A simpler layout is **suggested** (fewer controls per step; at 4, one decision per screen). Never applied without "Switch layout". Other struggle signals (rage clicks, mis-taps, dwell) are planner inputs only, not detected live (see Limitations) |

Needs are functional (bigger targets, fewer decisions), inferred in the browser from how the page is being used, and never sent anywhere. Nobody is asked to declare a disability.

**It remembers your answers, per task, in this browser only.** Turn a kind of suggestion down twice for a task and it is no longer offered for that task, on later visits too. Accept it and the banner says so next time, and the simpler layout is offered after one step back instead of two. It is still only offered: a "yes" last week is not consent today. The Simulate panel shows what is remembered and has "Forget my choices". Stored in `localStorage`, never sent anywhere.

## Why you can trust it

1. **Morph Contract.** Every plan is checked against the Morph Contract before it can render; the badge shows how many of the 11 rules applied. A plan that fails is never shown, and the viewer is told.

   | | Invariant | | Invariant |
   |---|---|---|---|
   | I1 | Required controls are present | I7 | Each component placed once (unambiguous reading order) |
   | I2 | A step never comes before the step that produces its input | I8 | Landmarks present |
   | I3 | Control budget per step respected | I9 | Plan matches its schema |
   | I4 | Targets large enough for the inferred motor need | I10 | Undo restores the previous plan exactly |
   | I5 | No destructive action as the first step | I11 | Nothing silently removed: every component is on screen or in the drawer |
   | I6 | Plan is reproducible (id is a hash of its contents) | | |

   A fuzz test runs **2,500 random context × needs × intent combinations: 0 violations, 6 distinct layout shapes.** A second test brings back **every drawer item in every intent and context (189 cases): all pass the contract.** These prove our own rules hold. They do not prove real users do better. They are only as good as the rules: until 8 Dec, I7 counted the steps but not the always-available row, so a layout that drew Export twice (in the reconcile task's last step and in that row) passed. With I7 widened, the same fuzz found it in 168 of 2,500 plans; the planner was fixed and the count is back to 0.
2. **Why and why not.** The why panel shows the new layout as a tree marked *new here*, *moved from X* or *moved to the drawer*, what the page noticed (with evidence) and every layout decision. Every sentence comes from the planner's own `Reason` list, and tests check that every on-screen and every hidden component has one. The plan can be downloaded as JSON.
3. **Consent and reversibility.** An explicit request applies at once. A change nobody asked for that would move, add or hide something is only *suggested* in a banner, with reasons, until you choose **Switch layout**. Changes that only adjust spacing, contrast or motion follow the device directly. After "Not now", that kind of suggestion pauses for 60 s; after two, it stops for the session; undoing an accepted suggestion counts as a "no". **Pin layout** blocks everything not asked for. Focus is kept through every change, each change is announced to screen readers, and morphs animate only when reduced motion is off.

## Architecture

```mermaid
flowchart LR
  DEV["Device signals: width, zoom, pointer, keyboard use, contrast, motion, data saver"] --> NEEDS["deriveNeeds: functional needs + reasons"]
  SIM["Simulate panel overrides"] --> NEEDS
  BACK["Going-back detector: earlier step or Undo"] --> NEEDS
  MEM["Suggestion memory per task (localStorage)"] --> PROPOSE
  TXT["Typed intent or scenario button"] --> MATCH["Deterministic intent matcher"]
  ASK["Brought back from the drawer"] --> PLAN
  NEEDS --> PLAN["Constraint planner: pure function"]
  MATCH --> PLAN
  REG["Component registry"] --> PLAN
  PLAN --> CONTRACT["Morph Contract I1-I11"]
  CONTRACT -->|"asked for"| APPLY["Apply"]
  CONTRACT -->|"inferred and structural"| PROPOSE["Suggestion banner"]
  PROPOSE -->|"Switch layout"| APPLY
  APPLY --> REND["Renderer: focus kept, change announced, view transition"]
  APPLY --> UNDO["Undo and Pin"]
  CONTRACT --> WHY["Why panel, tree diff, plan JSON"]
```

| Folder | What lives there |
|---|---|
| `app/` | Next.js routes: `/` payments console, `/claims`, `/bench`, `/baseline`, `/gallery`, and the synthetic data API |
| `lib/schema/` | zod contracts: `ContextSnapshot`, `FunctionalNeeds`, `IntentPlan`, `LayoutPlan` |
| `lib/planner/` | `deriveNeeds`, the planner (`plan.ts`), the Morph Contract (`validate.ts`), content-hash ids |
| `lib/morph/` | Morph controller: apply, offer/propose, accept, decline, undo, pin, hysteresis, focus, view transitions |
| `lib/diff/` | Tree diff between two plans |
| `lib/signals/` | Device context, and the going-back detector (`behavior.ts`) |
| `lib/prefs/` | Per-task memory of accepted and declined suggestions (`localStorage`, validated on load) |
| `lib/intent/` | Deterministic text → intent matcher (asks instead of guessing below a confidence floor) |
| `renderer/` | Shell (skip link, landmarks, live region), 4 archetypes, 4 nav patterns, banner, why and simulate panels |
| `lib/domain.ts` | What a domain hands the planner and console: registry, intents, components, data |
| `domains/payments-ops/` | Registry of 16 components, intents, seeded synthetic data and API |
| `domains/claims-intake/` | Second domain at `/claims`: 8 components, 2 tasks, seeded synthetic claims, on the same planner and console |
| `ui/` | Primitives with target-size tokens, density, motion and theme |
| `bench/` | Benchmark harness and results |
| `tests/` | Unit, invariants, fuzz and golden plans (Vitest); real-browser axe, reflow, keyboard, screen-reader and glass-contrast checks (Playwright) |
| `scripts/` | `verify.mjs`, the one command that decides whether a change is done |
| `docs/` | The brief, build plan, submission kit and screenshots ([index](docs/README.md)) |

Design notes and contracts in full: [ARCHITECTURE.md](ARCHITECTURE.md). Build log and decisions: [AGENTS.md](AGENTS.md). Every other project document: [docs/](docs/README.md).

## Evidence

### Benchmark (simulated proxy metrics, not a user study)

Task: retry one failed transaction. The baseline at `/baseline` is built from the same components, data and styles, with all 16 panels on one responsive page. MorphDesk is charged for every step, including stating the task. Measured by a scripted Chromium session (`npm run bench`) on commit `583f58e`:

| | Desktop 1440 px | Phone 390 px | 320 px (≈400% zoom) |
|---|---|---|---|
| Keyboard focus moves to finish (fewer is better) | 26 → **16** | 26 → **12** | 26 → **13** |
| Clicks or taps to finish (fewer is better) | **2** → 4 | **2** → 7 | **2** → 7 |
| Interactive elements on the page when acting | 39 → **26** | 39 → **21** | 39 → **21** |
| Screen reader: text items before Retry, from the top of the page | 178 → **34** | 178 → **14** | 178 → **14** |
| Screen reader: headings before Retry | 12 → **3** | 12 → **3** | 12 → **3** |
| Smallest target (larger is better) | 32 → 32 px | 32 → **48 px** | 32 → 32 px |
| Retry button, distance from top of page (less is better) | 1464 → **394 px** | 5116 → **517 px** | 5232 → **370 px** |
| Horizontal scroll / axe violations | 0 / 0 both | 0 / 0 both | 0 / 0 both |

Shown as baseline → MorphDesk; bold marks the better value. **The baseline wins on clicks and taps everywhere**: splitting the task into steps costs activations. In return each screen has fewer things on it, the action sits near the top, keyboard users need fewer focus moves, and touch targets grow. MorphDesk does not force that trade: ask for a monitoring task on a wide screen and the planner returns the dashboard, because that is the right shape there. The guided flow appears when the task is a sequence or the context is constrained. Whether that trade helps real people is what a user study would have to show; this does not claim it.

The two screen-reader rows are read from Chrome's accessibility tree, the tree NVDA and JAWS are given, at the moment of acting; a screen reader may group some items (a table row, for example), so they are not arrow-key counts.

<details>
<summary>What changed between benchmark runs, and what re-running it found</summary>

What moved since `34a2120` (8 Dec re-run): only the baseline's Retry distance on a phone and at 320 px, 20 px further down (5096 → 5116, 5213 → 5232), because the shared disputes list is now sorted by due date as its caption says; every MorphDesk number is identical. The investigation now opens the main pattern's newest failure by itself, but the harness still presses "Investigate this pattern", so MorphDesk is still charged that step (one activation, two focus moves) although it no longer needs it.

What moved before that, since `d2d7a7c`: on a phone the baseline grew, because both pages share components and a table now stacks each row as a card instead of scrolling sideways, which makes the 16-panel page much longer (Retry 3053 → 5096 px); the baseline also gained the failure-pattern button. On a wide screen MorphDesk got slightly worse (text items 26 → 34, Retry 327 → 394 px), because the header now names what the layout set aside and the first step leads with the failure pattern. The Home button costs one more keyboard move and one more interactive element on a wide screen (15 → 16, 24 → 26 counting the logo shortcut); on phones it sits inside More tools. The glass look changed spacing only.

While re-running, the benchmark found the logo's new home target was 34 px and lowered the phone's smallest target from 48 px (now sized like every other control), a 2 px sideways scroll at 320 px in the failure-pattern box (fixed), and the harness was changed to let the first key press's layout change land before it counts on (it raced the slower glass rendering and pressed the wrong button).

</details>

Full table and method: [/bench](https://morphdesk.vercel.app/bench), [bench/run.mjs](bench/run.mjs).

### Tests

`npm run verify` is the project's definition of done. From a clean state it runs typecheck, lint, **230 unit, invariant and golden-plan tests** (including a 2,500-plan fuzz for each domain, and stored payments plans for the five tasks on desktop and phone, at 300% zoom, keyboard-only and under repeated backtracking, so a change that reshapes a key layout fails until its diff is reviewed), a production build, then against a fresh server:
- **axe-core** on the component gallery (3 densities, raised contrast, dark) and 11 console states, including the suggestion banner, why panel, simulate panel and tour, plus 5 states of the claims console, `/bench` and `/baseline`;
- **reflow** at 320 px on five pages (no page-level horizontal scroll);
- a **keyboard walkthrough** of 10 layouts (7 payments, 3 claims) that tabs through the whole page and checks a visible focus ring, an accessible name, that focus is not hidden, and that focus cycles back (no trap);
- **screen-reader regression checks** read from Chrome's own accessibility tree (the tree screen readers consume): the announcement region is one node that survives every morph and is updated after the morph and the focus move; on every step of every task, the panels, `/bench` and `/baseline`, no two pieces of text run together ("Transactions5001 pending"); row actions and filters are named once and correctly. These check what a screen reader is given, not what it says.
- **contrast on the glass look**: axe cannot judge text over translucent, blurred surfaces (it reports them as incomplete, not as passes), so `tests/a11y/glass-contrast.mjs` hides the text, screenshots the page, and checks every visible run of text against the lightest and darkest pixel actually behind it (light, dark and OS dark; desktop and phone; dashboard and investigate). All must meet WCAG AA.

Real defects these tools found and that are fixed, each described in [AGENTS.md](AGENTS.md): a plan ordering bug found by fuzzing (438 of 2,500 plans), a component drawn twice that the contract missed until I7 also counted the always-available row (168 of 2,500 plans), a dispute task that ended on a failed payment's Retry button (found by walking every step of every task), a table component that gave every page a horizontal scrollbar at 320 px, a sticky bottom bar that hid the focused element, buttons whose visible label did not match their accessible name, a selected state that disappeared in Windows high contrast, dark-mode contrast of 3.43:1, duplicate landmarks, and a morph that stole keyboard focus on load.

## Accessibility: what was tested

Tested automatically, every run, in Chromium: axe-core (WCAG 2.0–2.2 A/AA + best practice), 320 px reflow, keyboard-only traversal of every archetype at desktop, phone, 200% and 300% zoom widths and forced colours, target sizes (24/32/48 px per density), reduced motion (no animation runs).

First tested with a screen reader by the owner: NVDA with Brave on Windows, on the live site, 5 Dec 2026. Confirmed working: skip link, landmarks, heading order, table headers, and the chart's text alternative. It found four defects, all fixed the same day with regression checks (above):
1. The "layout changed" announcement was never spoken. The live region now lives once in the root layout and is updated after the morph and the focus move.
2. Neighbouring text ran together, so headline numbers were read wrong ("Transactions5001 pending", "BIN 52489125 min ago"). Fixed in the KPI tiles and alerts, plus five more places the new check found.
3. Row buttons were read as "Investigatetx_02158".
4. The gateway filter's label was read twice.

A first re-test on 5 Dec found the announcement spoken, but a re-asked task was announced as "0 panels added, 0 moved to the drawer" and read three times. Both were addressed (the announcement now waits for the morph to settle). A final re-test on 7 Dec, NVDA + Brave on the live site, through every step of the investigate task, found no problems: the announcement was spoken once, after focus moved to the new step heading. Not tested with VoiceOver, JAWS or TalkBack. Not tested on real devices other than desktop; phone layouts are tested by emulation.

## Run it

Needs Node.js 22 (the version CI uses).

```bash
npm install
npx playwright install chromium   # first time only: the browser checks need it
npm run dev            # http://localhost:3000
npm run verify         # the full definition of done (≈100 s)
npm run verify -- quick   # typecheck + lint + unit tests (≈20 s)
npm run bench          # rebuilds bench/results.json
```

No API keys are needed. Pages: `/` console, `/claims` the same console on a second domain (claims intake), `/bench` benchmark, `/baseline` comparison dashboard, `/gallery` every component at every density.

## Scalability and feasibility

- The planner is a pure function of (intent, context, registry). It needs no server and no model; its output is cacheable by input hash and identical inputs give an identical plan id.
- A domain is a folder that exports one `Domain` object (`lib/domain.ts`): registry, intents, components, data. `/claims` is the proof: claims intake (insurance claims triage) runs on the planner, Morph Contract, morph controller, console and renderer used by payments, and adding it needed no change to the planner's rules or the contract. What did change, once, to make that possible: intent ids moved from a shared list into each domain, and the planner, matcher and console take the domain as an argument (payments-ops stays the default). One convention remains: at the highest load level the planner keeps only the global component with id `global-search`, so the claims search uses that id. The claims fuzz: 2,500 random plans, 0 contract violations.
- `LayoutPlan` is plain JSON and renderer-agnostic. Another renderer (voice, native, a headset) could consume the same plan. This is a design property; only the web renderer is built.
- Works without any LLM. Intent is resolved by a deterministic matcher that asks for clarification instead of guessing.

## AI and third-party disclosure

- **AI at runtime:** none. No model is called; intent matching and layout planning are deterministic code. (An optional LLM intent path is designed but not built.)
- **AI during development:** Claude (Anthropic) was used as a coding assistant, in claude.ai chat for planning and early scaffolding and in Claude Code for implementation, testing and documentation. The owner reviewed the work and can explain every module. Commits authored `Claude <noreply@anthropic.com>` come from those sessions, and the handoff log in [AGENTS.md](AGENTS.md) records those sessions: what was built, what testing found, and what was left undone.
- **Data:** fully synthetic, from seeded generators (`domains/payments-ops/data/seed.ts`, `domains/claims-intake/data.ts`). Gateway names, BINs, incidents, claims and policy numbers are invented; no person is named.
- **Libraries, fonts and services:**

  | Used for | What | Licence |
  |---|---|---|
  | App framework | Next.js 16, React 19 | MIT |
  | Styling | Tailwind CSS 4 | MIT |
  | Schemas and state | zod 4, zustand 5 | MIT |
  | Fonts | Inter (the default glass look), Bricolage Grotesque, IBM Plex Sans, IBM Plex Mono, bundled through the Fontsource packages, so no font is fetched from a third-party server at runtime | SIL Open Font License 1.1 |
  | Unit, invariant and golden-plan tests | Vitest | MIT |
  | Browser checks and the benchmark | Playwright driving Chromium | Apache 2.0 |
  | Accessibility rules | axe-core | MPL 2.0 |
  | Reading screenshots for the glass contrast check | sharp | Apache 2.0 |
  | Language and lint | TypeScript; ESLint with eslint-config-next | Apache 2.0; MIT |
  | Hosting | Vercel | hosted service |

### Who did what

Rahul Garg entered alone and owns the project. He chose the challenge and the problem, set the direction, and made the product and design decisions, including the glass visual design and what shipped when. He wrote the "Who this is for" section and tested the app himself, including the NVDA screen-reader passes described above. Claude wrote most of the code, tests and documentation in working sessions that he directed and reviewed.

## Limitations

- Needs are inferred with simple heuristics (pointer type, zoom estimate, Tab use, rapid repeated clicks). They are not validated with users or clinically.
- One behaviour detector is live: going back (to an earlier step, or Undo). Rage clicks, mis-taps and dwell are not detected on the live page; the planner supports them and the fuzz exercises them. The trigger (2 in 2 minutes) is a heuristic, not validated with users.
- Suggestion memory changes only whether and how soon something is offered. It does not learn which panels you prefer; the planner's per-component preference input exists but nothing feeds it yet.
- Browser zoom detection is best-effort; the Simulate panel exists partly because of this.
- The benchmark is a scripted proxy, and on clicks and taps the conventional dashboard does better.
- Two domains. Payments operations is the full product; claims intake is deliberately small (two tasks) and exists to show the planner is not tied to one domain. Its risk signals are four fixed rules, not fraud detection, and its decisions are simulated: nothing is paid or sent. The benchmark covers payments only. Synthetic data; the "most recent 500 transactions" window is labelled as such.
- Screen-reader testing is the owner's own NVDA + Brave passes, not sessions with screen-reader users (see above).

## Licence

The code is released under the [MIT licence](LICENSE), © 2026 Rahul Garg. The bundled fonts keep the SIL Open Font License, and each dependency keeps its own licence (listed above). All data is synthetic and generated by code in this repository.
