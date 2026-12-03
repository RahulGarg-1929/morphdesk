# SUBMISSION.md — SNH'26 submission kit

Fields below mirror the Official Rules §Project Submission. Verify against the live Submit page on Dec 3 (it may differ). Drafts marked DRAFT — edit with real facts at the end; never claim anything untested.

## Fields
- **Participant / Registration ID, Track:** Rahul / <REG ID> / Web Development · Challenge SNH-WD-02 WebMorph
- **Title (DRAFT):** MorphDesk — an interface that rebuilds its structure around what you're trying to do and what you need
- **Problem statement (DRAFT):** Operational web apps show the same 20 widgets to everyone: an on-call engineer on a phone, a keyboard-only user, someone zoomed to 300%, a person overloaded mid-incident. Responsive CSS only resizes; the information hierarchy, navigation and interaction sequence stay wrong for the task and the person.
- **Solution overview (DRAFT):** A payments-ops console whose UI is generated from a typed LayoutPlan. Intent (typed or inferred) and local functional needs feed a deterministic constraint planner that restructures hierarchy, navigation, sequence, density and controls. Changes are explainable, reversible and consent-based.
- **Key features (DRAFT):** structural morphing (dashboard ↔ split ↔ stepper ↔ linear) · intent resolution (LLM optional, deterministic fallback) · local functional-needs inference · propose/apply/undo/pin · focus + aria-live preservation · why-panel with tree diff · reproducible proxy benchmarks · registry-driven (new domain = new JSON/components).
- **Tech stack:** Next.js, TypeScript, Tailwind, zod, zustand, Vitest, Playwright + axe-core, Vercel; <LLM provider/model>.
- **Architecture/workflow:** Mermaid diagram from ARCHITECTURE.md §3 (also in README).
- **Repo (public):** <URL> · **Live demo (no login):** <URL> · **Demo video:** <URL> · **Documentation:** README + ARCHITECTURE.md
- **AI / model / dataset disclosure (fill accurately):** LLM used at runtime: <provider/model>, only to map text → intent id (layout is deterministic). AI coding assistants used during development: <list honestly>. Data: fully synthetic, seeded generator, no real data. Notable libraries: <list>.
- **Known limitations (also in README):** needs inference uses heuristics, not clinical or user-study validation · tested with <screen reader/browsers actually used> · synthetic data · benchmarks are simulated proxy metrics.

## 60-second judge path (put at top of README)
1. Open live URL (no login). 2. Click chip "Investigate today's failed transactions". 3. Open "Simulate context" → phone + 300% zoom, accept the proposal banner. 4. Open "Why" panel → tree diff. 5. Press Undo. 6. Visit `/bench`.

## Demo video script (≈3:00)
- 0:00–0:15 Hook: the 20-widget dashboard; "what an on-call engineer on a phone sees at 3 am."
- 0:15–0:45 Type "Investigate today's failed transactions" → structure rebuilds (point out hierarchy + nav + sequence changed).
- 0:45–1:15 Simulate context: coarse pointer / zoom 300% / keyboard-only → different structure, not just size.
- 1:15–1:45 Struggle → proposal banner → apply → undo; mention consent + pin.
- 1:45–2:15 Why panel + tree diff.
- 2:15–2:40 `/bench`: say "simulated proxy metrics".
- 2:40–3:00 Architecture, scalability (new domain = registry), AI disclosure.
Tips: record the LLM-off version too; keep captions on; no real personal data on screen.

## Pre-submit checklist (do Dec 5 night)
- [ ] Repo public; README renders; commit history is real and incremental; no secrets in history (`git log -p | grep -i key`) · `.env.example` present
- [ ] Live demo works in incognito, on phone, with no LLM key (fallback), in Chrome + Firefox
- [ ] Video plays without login; docs link opens
- [ ] AI/model/dataset disclosure complete and truthful; I can explain every module
- [ ] Backups: zip of repo + video + screenshots; second git remote
- [ ] Registration ID correct; submit; screenshot the confirmation
