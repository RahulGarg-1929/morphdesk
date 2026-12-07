# SUBMISSION.md — SNH'26 submission kit

> Submitted 8 Dec 2026. Kept as the kit the form was filled from; the form also held the participant's contact details and the video link.

Fields below mirror the Official Rules §Project Submission. Never claim anything untested.

## Fields
- **Participant / Registration ID, Track:** Rahul Garg / registered email (given in the form) / Web Development · Challenge SNH-WD-02 WebMorph
- **Title:** MorphDesk
- **Problem statement:** Operational web apps show the same 20 widgets to everyone: an on-call engineer on a phone, a keyboard-only user, someone zoomed to 300%, a person overloaded mid-incident. Responsive CSS only resizes; the information hierarchy, navigation and interaction sequence stay wrong for the task and the person.
- **Solution overview:** An interface that rebuilds its structure around what you're trying to do and what you need. A payments-ops console whose UI is generated from a typed LayoutPlan. Intent (typed or inferred) and local functional needs feed a deterministic constraint planner that restructures hierarchy, navigation, sequence, density and controls. Changes are explainable, reversible and consent-based.
- **Key features:** structural morphing (dashboard ↔ split ↔ guided flow ↔ single column) · deterministic intent matching (no LLM needed) · local functional-needs inference · Morph Contract checked before every render (the badge shows how many of the 11 rules applied), 2,500-plan fuzz with 0 violations · suggestion banner for inferred changes, undo, pin, hysteresis · live going-back detector (earlier step or Undo) that suggests a simpler layout, never applies it · per-task memory of accepted / declined suggestions, kept in the browser · focus kept + every change announced · each task opens its obvious first item (the newest failure of the main pattern, the dispute due soonest), so no step is empty · why / why-not panel with tree diff, bring back any hidden panel, plan JSON export · simulate-a-device panel · reproducible proxy benchmark vs a fair baseline (/bench) · registry-driven domains.
- **Tech stack:** Next.js 16, React 19, TypeScript, Tailwind 4, zod 4, zustand 5, Vitest, Playwright + axe-core, Vercel. No LLM at runtime; intent matching and layout planning are deterministic.
- **Architecture/workflow:** Mermaid diagram from ARCHITECTURE.md §3 (also in README).
- **Repo (public):** https://github.com/RahulGarg-1929/morphdesk · **Live demo (no login):** https://morphdesk.vercel.app · **Demo video:** linked from the submission form · **Documentation:** README + ARCHITECTURE.md
- **AI / model / dataset disclosure:** No AI model at runtime; intent matching and layout planning are deterministic code. AI coding assistant used during development: Claude (Anthropic), in claude.ai chat (planning, early scaffolding) and Claude Code (implementation, testing). Data: fully synthetic, seeded generator, no real data. Libraries: Next.js, React, Tailwind CSS, zod, zustand, Vitest, Playwright, axe-core. Fonts: Inter, Bricolage Grotesque, IBM Plex Sans, IBM Plex Mono (SIL Open Font License), bundled through Fontsource, so nothing is fetched from a font server. (Same text as README "AI and third-party disclosure".)
- **Known limitations (also in README):** needs inference uses heuristics, not clinical or user-study validation · only one behaviour detector is live (going back); rage clicks, mis-taps and dwell are planner inputs only · automated testing in Chromium only; screen reader: the owner's NVDA + Brave pass found 4 defects, all fixed; a final re-test on 7 Dec confirmed the fixes. Not tested with VoiceOver, JAWS or TalkBack · synthetic data · benchmarks are simulated proxy metrics, and the baseline wins on clicks/taps.

## 60-second judge path (in README, and built into the app as the "60-second tour" button)
1. Open live URL (no login), press **60-second tour**. 2. **Ask: investigate failures** → 4-step split view, badge 11/11. 3. **Simulate a phone** (on a real phone: **Simulate a wide screen**) → suggestion banner with reasons → **Switch layout**. 4. **Show why** → tree diff; **Why not?** → Show a hidden panel. 5. **Undo**. 6. **Open the benchmark** (`/bench`).

## Demo video script (≈3:00)
- 0:00–0:15 Hook: the 20-widget dashboard; "what an on-call engineer on a phone sees at 3 am."
- 0:15–0:45 Type "Investigate today's failed transactions" → structure rebuilds (point out hierarchy + nav + sequence changed).
- 0:45–1:15 Simulate device: phone, then 300% zoom → suggestion banner (nothing moved yet) → Switch layout → different structure, not just size.
- 1:15–1:45 Undo (exact previous plan) · Not now → "paused for 60 s" in the Simulate panel · Pin layout; mention consent. Open the badge: 11 checks, fuzz 2,500 / 0.
- 1:45–2:15 Why panel + tree diff.
- 2:15–2:40 `/bench`: say "simulated proxy metrics".
- 2:40–3:00 Architecture, scalability (new domain = registry), AI disclosure.
Tips: keep captions on; no real personal data on screen. Say "simulated proxy metrics" and that the baseline wins on clicks.

## Pre-submit checklist (do Dec 5 night)
- [ ] Repo public; README renders; commit history is real and incremental; no secrets in history (`git log -p | grep -i key`) · `.env.example` present
- [ ] Live demo works in incognito, on phone, in Chrome + Firefox
- [ ] Video plays without login; docs link opens
- [ ] AI/model/dataset disclosure complete and truthful; I can explain every module
- [ ] Backups: zip of repo + video + screenshots; second git remote
- [ ] Registration ID correct; submit; screenshot the confirmation
