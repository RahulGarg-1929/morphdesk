# BRIEF.md — what this project is for, and the standard it is held to

AGENTS.md says **how** to work here (decisions, commands, definition of done).
This file says **why**, and **what good looks like**. Read both. When they
disagree, raise it rather than guessing.

Owner: Rahul, competing alone. Everything below is the owner's situation, not
background colour: decisions get made against it.

---

## 1. The competition

**SpectoV National Hackathon (SNH'26)**, Web Development track, challenge
**SNH-WD-02 WebMorph**. Individual entry, 250 registrants across 3 tracks.

- Build phase 1–6 Dec 2026. **Submission deadline 6 Dec; the cutoff time is not
  published, so treat midday 6 Dec as the deadline and aim to submit 5 Dec.**
- Evaluation 7–13 Dec, which "may include submission review, technical
  evaluation, project demonstration, presentation, or other assessment".
  Winners 14 Dec.
- Goal: **Top 10 in the Web track** — ₹10,000 and a 6-month paid internship.

**The organiser is SpectoVX Assistive Technology Pvt Ltd, which builds AR/VR
assistive technology, and its team are the judges.** This single fact shapes
every priority below. Accessibility here is not a checkbox for a rubric; it is
the thing the people reading this submission do for a living, and they will
notice both real care and faked care.

### Judging weights

| Criterion | Weight | What carries it here |
|---|---|---|
| Technical Implementation | 25% | Pure typed planner, Morph Contract, fuzz, CI, clean repo |
| Innovation & Originality | 20% | Contract + why/why-not + consent model, not "it re-lays-out" |
| Problem Solving & Impact | 20% | Named users, real stakes, measured evidence |
| User Experience | 15% | Baseline looks like a real product; focus kept; nothing jumps |
| Scalability & Feasibility | 10% | Registry-driven domains; no server, no model needed |
| Presentation & Demonstration | 10% | The 3-minute video and the 60-second judge path |

---

## 2. The challenge, verbatim

> **WebMorph: Interfaces That Reconfigure Around User Intent**
>
> Most web applications have static layouts. But the optimal interface for a
> user changes depending on: Task · Device · Available screen space ·
> Interaction history · Urgency · User workflow · Accessibility requirements.
>
> Build a web platform whose interface dynamically restructures itself
> according to the user's current objective. **The system should not merely
> resize components responsively.** It should alter: Information hierarchy ·
> Component arrangement · Navigation · Interaction sequence · Density ·
> Controls — based on inferred task intent.
>
> **Example:** A dashboard normally displays 20 widgets. When the user enters
> "Investigate today's failed transactions." the interface dynamically
> restructures itself around: Failed Transactions → Root Cause → Related
> Events → Resolution.
>
> **Expected Output:** A working application demonstrating: Intent detection ·
> Dynamic UI generation · Component prioritization · Task-specific navigation ·
> Real-time interface transformation · User feedback and adaptation.

**That example is our hero demo, deliberately.** The judges will recognise
their own words. It must work flawlessly, first try, cold, on any machine.

**Coverage self-check** — every expected output must be demonstrable in the live app:

| Expected output | Where it is |
|---|---|
| Intent detection | Deterministic matcher; free text and task buttons; asks instead of guessing below a confidence floor |
| Dynamic UI generation | Whole UI generated from a typed `LayoutPlan` |
| Component prioritization | Scoring, capability closure, control budget, drawer |
| Task-specific navigation | 4 archetypes × 4 nav patterns chosen by the planner |
| Real-time interface transformation | Morph controller with animation and focus preservation |
| User feedback and adaptation | Suggestion banner, accept/decline, undo, pin, going-back detector, per-task memory of suggestion answers |

If a change would weaken any row, it is the wrong change.

---

## 3. Rules that bind what we write

From the Official Rules. These are not advice.

- **A submission must demonstrate:** the problem, **target users or
  stakeholders**, the solution, key features, technical implementation,
  technologies used, a working demonstration, and **potential impact, use case
  or practical value.** Check the README still covers all eight.
- **AI tools are allowed, but significant third-party technologies, APIs,
  models and datasets must be disclosed** — and "use of AI-assisted development
  does not exempt participants from understanding and being able to explain
  their implementation." The owner must be able to explain any module on demand.
- **Fabricated project results or demonstrations can mean disqualification.**
  Every number we publish must come from a run anyone can repeat. Cite the
  commit. Never round in our favour. Never describe an untested thing as tested.
- **Working links and evaluator access are entirely the participant's
  responsibility.** The live demo must need no login and no API key.
- Submission fields: participant and registration ID, track, title, problem
  statement, solution overview, key features, tech stack, architecture or
  workflow, repo, live demo, demo video, documentation, AI/model/dataset
  details. `SUBMISSION.md` mirrors these; keep it in step with the app.

---

## 4. What makes this entry different — protect these

Everyone in this track has access to the same AI tooling. A polished morphing
UI is table stakes. Three things separate this entry, and they are the things
to protect when choosing what to do with remaining time.

**1. It answers the question nobody else will have asked.**
Most entries will demo a clever re-layout. Almost none can answer *"how do I
know it hasn't hidden something I need?"* The **Morph Contract** — invariants
checked before a plan is allowed to render, a plan that fails never shown, a
2,500-case fuzz over random context × needs × intent — is a design position,
not a feature. It is aimed precisely at what an assistive-technology team fears
about adaptive interfaces: vanishing controls, layouts that shift under you,
changes nobody can explain.

**2. It publishes a result where it loses.**
The benchmark says the conventional dashboard beats us on clicks (2 against
4–7). Almost no AI-assisted submission will contain a losing number. That one
row is why every other number is believable. **Never quietly remove it.**

**3. Evidence instead of adjectives.**
Measured metrics, a named commit, and a list of real defects that testing found
and we fixed. Different genre from "we built an innovative adaptive interface".

**What would destroy all three:** one overstated claim. If the README says
something the app does not do, the honesty that carries this entry is gone and
the Contract reads as marketing. This has already happened once — the README
claimed 11 invariants were checked before every render when the code ran 10 —
and it was caught by asking rather than assuming. Ask again whenever a sentence
sounds stronger than the code.

---

## 5. The standard every change is held to

1. **Tests passing has never meant the thing worked here.** Every real defect
   in this project was found by building it, running it in a real browser, and
   looking at the result. After any UI change: `npm run verify`, then open the
   page and tab through it.
2. **Prefer deleting a claim over defending one.** If something cannot be
   verified today, it goes in Limitations, plainly.
3. **Never invent a number.** Cite the run and the commit, or omit.
4. **Honesty is the competitive asset here**, not a liability. "We tested with
   a screen reader and found our headline numbers were read aloud wrong, so we
   fixed them" beats any feature we could add instead.
5. **When behind, cut features, never verification.** A smaller app that is
   demonstrably correct beats a larger one that is not.
6. **Protect the hero demo above everything.** No change ships that risks it.
7. **Write for someone who will read it once, quickly, on a phone**, and who is
   judging thirty other entries that week.
8. **The owner has to be able to explain it.** Code he cannot explain is a
   liability under these rules, however good it is.

---

## 6. Where things stand

Built and verified: scaffold, schemas, seeded synthetic data and API, 16
payments-ops components, renderer with 4 archetypes and 4 nav patterns,
deterministic intent matcher, constraint planner, Morph Contract + fuzz,
morph controller (apply / suggest / accept / decline / undo / pin / hysteresis /
focus preservation / animation), simulate-a-device panel, why panel with tree
diff, why-not with bring-back, benchmark against a fair baseline, 60-second
tour, README and submission kit.

Deliberately **not** built, and disclosed as such: the optional LLM intent path,
rage-click / mis-tap / dwell detectors (going back is live since 7 Dec), the voice renderer.
Built after this list was first written (7 Dec): golden plan tests and a second domain (`/claims`).
Do not start any of the unbuilt ones now.

### Screen-reader findings, 5 Dec (NVDA + Brave, live site)

The first real screen-reader pass found four defects. They matter because they
belong in the README's record of what testing found:

1. **The layout-change announcement never reached the screen reader.** NVDA
   re-read page context by itself; our live region said nothing. This was the
   project's central accessibility claim and it did not hold in practice.
2. **Adjacent inline text ran together, so numbers were announced wrong**:
   `Transactions5001 pending`, `Captured volume₹23,99,3742.0`,
   `BIN 52489125 min ago`. A blind user got wrong figures off the headline KPIs.
3. Row action buttons were missing a space: `Investigatetx_02158`.
4. The gateway filter was double-labelled.

Confirmed working in the same pass: skip link, landmark structure, heading
order, full table header association, and a genuinely good chart text
alternative ("Stacked bar chart of transaction volume for the last 18 hours.
290 successful and 72 failed in total. Peak hour volume 56.").

**Also observed, and worth saying out loud in the video:** NVDA read the entire
default dashboard aloud, for several screens, before reaching anything useful.
That is the clearest evidence this project needed to exist, from the user who
feels the problem most.

---

## 7. What is left (as written on 5 Dec; AGENTS.md section 9 has the current state)

1. Confirm the four screen-reader fixes with NVDA.
2. Real-device phone test (currently only emulated — the README says so).
3. Fill the screen-reader section of the README with what was actually tested.
4. Fill `<REG ID>` and the repo / live / video URLs in SUBMISSION.md.
5. Record the demo video.
6. Back up: repo zip, video file, screenshots, a second git remote.
7. Submit, and screenshot the confirmation.

**No new features.** If time is left after all seven, the only addition worth
considering is a screen-reader-specific benchmark row — accessibility-tree nodes
a screen reader must traverse to reach the retry action, baseline versus
morphed — because no other entry in this track will have one, and today's NVDA
session is the evidence it matters. Only after the video exists.

---

## 8. The owner must be able to explain this

The rules require it, and evaluation may include a technical check. He should
be able to answer these without notes. If an answer is shaky, walk him through
that file rather than writing more code.

1. What is a `LayoutPlan`, and why is its id a hash of its contents?
2. How does the planner choose the archetype? The rules, in order.
3. Name three invariants and say what breaks if each is removed.
4. Why does no LLM write layout — and why is there no LLM at all?
5. What does `deriveNeeds` read, and why does none of it leave the browser?
6. What decides whether a change applies immediately or is only suggested?
7. Why does the baseline win on clicks, and why is that acceptable?
8. What does "nothing is silently removed" mean concretely?
9. What did the fuzz find, and what was the bug?
10. What is in the drawer right now, and why that and not something else?

---

## 9. The video (10% of the score, and the only artifact some judges finish)

Three minutes. The first fifteen seconds decide whether the rest is watched.

- Open on the dense dashboard and the on-call engineer at 3 am. Not architecture.
- Type the brief's own sentence; let the structure rebuild on camera.
- Same task, phone: suggestion banner with reasons, then Switch layout. Say
  "nothing moved until I agreed".
- Undo. Pin. Open the Contract badge.
- Why / why-not, and bring a hidden panel back.
- `/bench`: say "simulated proxy metrics", and say out loud that the plain
  dashboard wins on clicks and why that is the expected trade.
- Close on architecture, new-domain-is-a-folder, and the AI disclosure.

Include one honest limitation. Thirty seconds of that buys more trust than a
minute of features.
