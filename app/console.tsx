"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ContextSnapshot, IntentPlan } from "@/lib/schema";
import { buildPlan } from "@/lib/planner/plan";
import { matchIntent } from "@/lib/intent/matcher";
import { useMorph, undoCheck, morphSettled } from "@/lib/morph/store";
import { SSR_CONTEXT, useDeviceContext } from "@/lib/signals/context";
import { backtracksSignal, freshTracker, recordBack, type BackTracker } from "@/lib/signals/behavior";
import { stanceOf } from "@/lib/prefs/memory";
import type { Domain } from "@/lib/domain";
import { PAYMENTS_DOMAIN } from "@/domains/payments-ops/domain";
import { DomainProvider } from "@/renderer/DomainContext";
import { Shell } from "@/renderer/Shell";
import { announce } from "@/renderer/LiveRegion";
import { ContractBadge } from "@/renderer/ContractBadge";
import { ProposalBanner } from "@/renderer/ProposalBanner";
import { SimulatePanel, type Overrides } from "@/renderer/SimulatePanel";
import { WhyPanel } from "@/renderer/WhyPanel";
import { Tour } from "./tour";
import { tourDeviceStep } from "@/lib/morph/tourDevice";
import { Button, controlStyle } from "@/ui/primitives";
import { LogoMark } from "@/ui/brand";
import { Reveal, prefersReducedMotion, pulse } from "@/ui/motion";

/**
 * The console every domain runs in. It knows nothing about any domain: the
 * registry, the task catalogue, the components and the data all come in
 * through `domain`. Payments-ops is the default.
 */

// How many set-aside panels get a named chip; the rest are counted.
const SET_ASIDE_CHIPS = 6;
const INTRO_KEY = "mdk-intro-seen";
const INTRO_EVENT = "mdk-intro-seen";
const noSubscribe = () => () => {};
const platformShortcut = () => (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘K" : "Ctrl K");
function subscribeIntro(onChange: () => void) {
  window.addEventListener(INTRO_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(INTRO_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
function readFirstVisit(): boolean {
  try {
    return window.localStorage.getItem(INTRO_KEY) !== "1";
  } catch {
    return false;
  }
}

export function Console({ domain = PAYMENTS_DOMAIN }: { domain?: Domain }) {
  const SCENARIOS = domain.scenarios;
  const device = useDeviceContext();
  const { load: loadData, status: dataStatus, error: dataError } = domain.useData();
  const [showTour, setShowTour] = useState(false);

  const {
    plan, contract, activeStage, history, pinned, lastAnnouncement, announceSeq, proposal, hysteresis, memory,
    apply, offer, accept, decline, closeBanner, resetSuggestions, undo, setStage, setPinned, loadMemory,
    domainId, enterDomain,
  } = useMorph();
  /** Live detector: going back to an earlier step, or Undo. Reset when the viewer picks a task. */
  const [tracker, setTracker] = useState<BackTracker>(freshTracker);
  const noteBack = () => setTracker((t) => recordBack(t, Date.now()));
  const shownIntent = plan?.inputs.intent.intentId;
  // Accepted the simpler layout for this task before: offer it after one step back, not two.
  const eager = shownIntent ? stanceOf(memory, shownIntent, "behavior") === "welcomed" : false;
  const backtracks = backtracksSignal(tracker, eager);
  const [overrides, setOverrides] = useState<Overrides>({});
  const [showSimulate, setShowSimulate] = useState(false);
  const [showWhy, setShowWhy] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const tasksFold = useRef<HTMLDetailsElement>(null);
  // Ctrl+K / Cmd+K puts the cursor in the task field from anywhere (a modified
  // key, so WCAG 2.1.4 single-key shortcuts does not apply). The hint names the
  // right key once in the browser; on the server it renders nothing.
  const shortcutHint = useSyncExternalStore(noSubscribe, platformShortcut, () => null);
  // First visit: one line saying what this console does. Not a button, so it
  // adds no tab stop; it goes once a task has been chosen, and stays gone.
  const firstVisit = useSyncExternalStore(subscribeIntro, readFirstVisit, () => false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        const input = document.getElementById("intent-input") as HTMLInputElement | null;
        if (!input) return;
        e.preventDefault();
        input.focus();
        input.select();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const markIntroSeen = () => {
    try {
      window.localStorage.setItem(INTRO_KEY, "1");
    } catch {
      // Private mode: the line simply shows again next visit.
    }
    window.dispatchEvent(new Event(INTRO_EVENT));
  };
  const moreRoot = useRef<HTMLDivElement>(null);
  // Phone "More" menu: an item closes it; Escape closes it and returns focus to
  // the More button; a tap elsewhere closes it.
  const closeMoreAfter = (action: () => void) => {
    action();
    setMoreOpen(false);
  };
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMoreOpen(false);
      moreRoot.current?.querySelector<HTMLButtonElement>(".mdk-more-button button")?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!moreRoot.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [moreOpen]);
  /** Drawer items the viewer brought back for this task (U2). Reset per intent. */
  const [include, setInclude] = useState<string[]>([]);
  const [focusAfterMorph, setFocusAfterMorph] = useState<string | null>(null);
  /** Set by an explicit intent change; cleared once focus has moved. */
  const [focusStageFor, setFocusStageFor] = useState<IntentPlan["intentId"] | null>(null);
  const [text, setText] = useState("");
  const [intent, setIntent] = useState<IntentPlan>(() => matchIntent(domain.start.text, domain.intents, domain.defaultIntent));
  const [clarify, setClarify] = useState<IntentPlan["clarify"]>(undefined);
  const [showDrawer, setShowDrawer] = useState(false);
  /** Counts explicit rebuilds; keys the tick on "Rebuild interface". */
  const [rebuilt, setRebuilt] = useState(0);
  const planned = useRef<{ intent: IntentPlan; include: string[]; backtracks: number } | null>(null);
  const context = useMemo<ContextSnapshot>(() => {
    const withBehavior = backtracks > 0 ? { ...device, behavior: { ...device.behavior, backtracks } } : device;
    return Object.keys(overrides).length > 0 ? { ...withBehavior, overrides } : withBehavior;
  }, [device, overrides, backtracks]);

  // Declared before the replan effect so it runs first: the morph store must
  // hold this domain's registry before any plan is checked against it.
  useEffect(() => {
    // Arriving from another domain: this console's first plan is a fresh start.
    if (useMorph.getState().domainId !== domain.id) planned.current = null;
    enterDomain(domain.id, domain.registry);
  }, [domain, enterDomain]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    loadMemory();
  }, [loadMemory]);

  // Speak each announcement once, after the commit that caused it. The region
  // itself lives in the root layout; announce() sets its text a task later.
  const spoken = useRef("");
  useEffect(() => {
    const key = dataStatus === "ready" ? `seq:${announceSeq}` : `data:${dataStatus}`;
    if (spoken.current === key) return;
    spoken.current = key;
    const text = dataStatus === "ready" ? lastAnnouncement : dataStatus === "loading" ? "Loading data…" : "";
    if (text) announce(text, morphSettled());
  }, [dataStatus, announceSeq, lastAnnouncement]);

  // Replan whenever the intent or the context changes. A new intent was asked
  // for, so it applies. A context change was not, so it is offered: the
  // controller applies it only if nothing moves, otherwise it asks first.
  // Wait for the first real device reading, so a phone never sees a desktop
  // layout flash and then a suggestion to fix it.
  //
  // A behaviour signal (going back) is offered the same way, never applied:
  // it goes through the same contract check and the same consent banner.
  useEffect(() => {
    if (device === SSR_CONTEXT) return;
    const last = planned.current;
    const shown = useMorph.getState().plan;
    if (!last || last.intent !== intent || last.include !== include) {
      planned.current = { intent, include, backtracks };
      // A bring-back from the drawer keeps the simpler layout only if the
      // viewer accepted it; otherwise a declined suggestion would sneak in.
      const struggleShown = shown?.inputs.needs.provenance.some((r) => r.code.startsWith("COG_STRUGGLE")) ?? false;
      const explicitContext = struggleShown ? context : { ...context, behavior: device.behavior };
      apply(buildPlan({ intent, context: explicitContext, include, registry: domain.registry, intents: domain.intents }), "explicit");
    } else {
      // Plan for what is on screen now. After Undo that can be an earlier
      // task, and a suggestion must be about the layout the viewer is looking at.
      const candidate = buildPlan({
        intent: shown?.inputs.intent ?? intent,
        include: shown?.inputs.include ?? include,
        context,
        registry: domain.registry,
        intents: domain.intents,
      });
      const cause = backtracks !== last.backtracks ? "behavior" : "device";
      planned.current = { ...last, backtracks };
      offer(candidate, cause);
    }
  }, [intent, include, context, device, backtracks, apply, offer, domain]);

  // After "Show" in the drawer: go to the step that now holds the component
  // and put focus on it, because the button that was pressed is gone.
  useEffect(() => {
    if (!focusAfterMorph || !plan) return;
    const stageIndex = plan.stages.findIndex((s) =>
      [...s.components, ...(s.context ?? [])].some((c) => c.id === focusAfterMorph),
    );
    const isGlobal = plan.globals.some((g) => g.id === focusAfterMorph);
    if (stageIndex < 0 && !isGlobal) return; // the new plan has not landed yet
    if (stageIndex >= 0 && stageIndex !== activeStage) {
      setStage(stageIndex);
      return;
    }
    let frames = 0;
    const tryFocus = () => {
      const host = document.querySelector<HTMLElement>(`[data-morph-host="${focusAfterMorph}"]`);
      const target = host?.querySelector<HTMLElement>("h2, h3, h4") ?? host;
      if (target) {
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
        pulse(target);
        setFocusAfterMorph(null);
      } else if (frames++ < 20) {
        requestAnimationFrame(tryFocus);
      }
    };
    requestAnimationFrame(tryFocus);
  }, [focusAfterMorph, plan, activeStage, setStage]);

  // After the viewer picks a task, the page they asked for replaces the old one,
  // like a route change: move focus to its first heading so the next Tab is in
  // the new content, not the rest of the header. Only for explicit requests;
  // load and inferred changes never move focus.
  useEffect(() => {
    if (!focusStageFor || plan?.inputs.intent.intentId !== focusStageFor) return;
    const raf = requestAnimationFrame(() => {
      document.querySelector<HTMLElement>("#morph-main [data-stage-heading]")?.focus();
      setFocusStageFor(null);
    });
    return () => cancelAnimationFrame(raf);
  }, [focusStageFor, plan]);

  const bringBack = (id: string) => {
    setInclude((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setFocusAfterMorph(id);
  };

  const focusMain = () => requestAnimationFrame(() => document.getElementById("morph-main")?.focus());

  const submit = (value: string) => {
    const resolved = matchIntent(value, domain.intents, domain.defaultIntent);
    if (resolved.clarify) {
      setClarify(resolved.clarify);
      return;
    }
    setClarify(undefined);
    setInclude([]);
    setTracker(freshTracker());
    markIntroSeen();
    domain.startTask?.(resolved.intentId);
    setIntent(resolved);
    setFocusStageFor(resolved.intentId);
    setRebuilt((n) => n + 1);
  };

  const chooseIntent = (id: IntentPlan["intentId"], label: string) => {
    // On a phone the task list folds away once a task is chosen, so the new
    // first step is on screen. Focus moves to that step's heading anyway.
    if (tasksFold.current) tasksFold.current.open = false;
    markIntroSeen();
    setClarify(undefined);
    setInclude([]);
    setTracker(freshTracker());
    setFocusStageFor(id);
    setText(label);
    domain.startTask?.(id);
    setIntent({ intentId: id, confidence: 1, slots: {}, source: "scenario" });
  };

  // Home: the full dashboard, the console's starting point. An explicit
  // request like any task button, so it moves focus to the new first step and
  // is one Undo away. The command box is cleared rather than filled in.
  const goHome = () => chooseIntent(domain.start.id, "");
  const atHome = plan?.inputs.intent.intentId === domain.start.id;

  const reasonFor = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of plan?.reasons ?? []) if (!map.has(r.subject)) map.set(r.subject, r.message);
    return map;
  }, [plan]);

  // `domainId` differs for the moment after arriving from another domain's
  // console, before enterDomain has cleared that domain's plan.
  if (!plan || !contract || domainId !== domain.id) {
    return (
      <main className="flex flex-1 items-center justify-center" style={{ padding: "var(--pad)" }}>
        <p style={{ color: "var(--text-secondary)" }}>Preparing the console…</p>
      </main>
    );
  }

  // What the matcher makes of the text so far, shown before anything changes.
  // The same deterministic matcher that Enter uses, so the preview cannot
  // promise a different result.
  const preview = text.trim().length >= 3 ? matchIntent(text, domain.intents, domain.defaultIntent) : null;
  const previewText = (() => {
    if (!preview) return null;
    if (preview.clarify) {
      const labels = preview.clarify.map((id) => domain.intents.find((i) => i.id === id)?.label).filter(Boolean);
      return { lead: "Not sure yet.", body: `Could be: ${labels.join(", ")}. Press Enter to choose; nothing changes until you do.` };
    }
    const def = domain.intents.find((i) => i.id === preview.intentId);
    if (!def) return null;
    // Already the task on screen: nothing to preview (pressing Enter says so).
    if (def.id === plan.inputs.intent.intentId) return null;
    const steps = def.flow.map((f) => f.title).join(" → ");
    return {
      lead: "Understood:",
      body: `${def.label}. ${def.flow.length === 1 ? "One view" : `Steps: ${steps}`}. Press Enter to rebuild; nothing changes until you do.`,
    };
  })();
  const titleOf = (id: string) => domain.registry.find((s) => s.id === id)?.title ?? id;
  const tourDevice = tourDeviceStep(device);

  return (
    <DomainProvider value={domain}>
    <Shell
      plan={plan}
      activeStage={activeStage}
      onStage={(index) => {
        if (index < activeStage) noteBack();
        setStage(index);
      }}
      header={
        <div className="mx-auto flex w-full max-w-7xl flex-col" style={{ gap: "var(--gap)" }}>
          <div className="flex flex-wrap items-center justify-between" style={{ gap: "var(--gap)" }}>
            <div className="relative flex min-w-0 items-center" style={{ gap: "calc(var(--gap) * 0.9)" }}>
              {/* Keyed by plan id: the mark rearranges once per new layout. */}
              {/* The logo goes home, as in most apps. A pointer shortcut only:
                  keyboard and screen-reader users have the labelled Home button,
                  so this one stays out of the tab order and the tree rather than
                  adding a second "Home" stop. */}
              <button type="button" tabIndex={-1} aria-hidden="true" onClick={goHome} className="mdk-logo-home" title="Home">
                <LogoMark key={plan.id} size={34} animate />
              </button>
              <div className="min-w-0">
                {/* On a phone the logo stands for the name, so the header fits one row; the h1 stays for screen readers. */}
                <h1 className="mdk-vh-narrow font-semibold" style={{ fontSize: "calc(var(--fs) * 1.3)", letterSpacing: "-0.02em", lineHeight: 1.2 }}>
                  {domain.title}
                </h1>
              </div>
            </div>
            {/* The contract and Undo are always in reach. On a phone the other
                tools fold into "More" so the header is one row and the task is
                on the first screen (the header took ~560 of 915 px on a Pixel 7).
                On wider screens "More" is hidden and they sit inline. The same
                number of controls precedes the content, so tab-stop counts in
                the benchmark are unchanged on desktop. */}
            <div ref={moreRoot} className="relative flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
              <span className="mdk-hide-narrow">
                <Button variant="ghost" onClick={goHome} ariaCurrent={atHome}>
                  <HomeIcon />
                  Home
                </Button>
              </span>
              <ContractBadge planId={plan.id} contract={contract} extra={undoCheck({ history, plan, registry: domain.registry })} />
              <Button
                variant="ghost"
                onClick={() => {
                  undo();
                  // Count it once the undone layout is on screen: with a view
                  // transition the store updates a frame later, and a
                  // suggestion made before that would be about the old layout.
                  void morphSettled().then(noteBack);
                }}
                disabled={history.length === 0}
              >
                Undo
              </Button>
              <span className="mdk-more-button">
                <Button variant="secondary" ariaExpanded={moreOpen} ariaControls="more-tools" ariaLabel="More tools" onClick={() => setMoreOpen((v) => !v)}>
                  <span aria-hidden="true" style={{ fontSize: 20, lineHeight: 1 }}>
                    ⋯
                  </span>
                </Button>
              </span>
              <div id="more-tools" className="mdk-more-panel" data-open={moreOpen || undefined}>
                <span className="mdk-only-narrow">
                  <Button variant="ghost" onClick={() => closeMoreAfter(goHome)} ariaCurrent={atHome}>
                    <HomeIcon />
                    Home
                  </Button>
                </span>
                <Button variant="ghost" ariaExpanded={showWhy} ariaControls="why-panel" onClick={() => closeMoreAfter(() => setShowWhy((v) => !v))}>
                  Why this layout?
                </Button>
                <Button variant="ghost" ariaPressed={pinned} onClick={() => closeMoreAfter(() => setPinned(!pinned))}>
                  {pinned ? "Layout pinned" : "Pin layout"}
                </Button>
                <Button
                  variant="ghost"
                  ariaExpanded={showSimulate}
                  ariaControls="simulate-panel"
                  onClick={() => closeMoreAfter(() => setShowSimulate((v) => !v))}
                >
                  {Object.keys(overrides).length > 0 ? "Simulating device" : "Simulate device"}
                </Button>
                {domain.tour ? (
                  <Button variant="ghost" ariaExpanded={showTour} ariaControls="tour-panel" onClick={() => closeMoreAfter(() => setShowTour((v) => !v))}>
                    60-second tour
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(text);
            }}
            className="flex flex-col"
            style={{ gap: "calc(var(--gap) / 2)" }}
          >
            {firstVisit ? (
              <p className="rounded-[var(--radius)]" style={{ fontSize: "var(--fs-small)", background: "var(--accent-tint)", color: "var(--accent-ink)", padding: "calc(var(--pad) / 2) calc(var(--pad) * 0.75)" }}>
                <strong>New here?</strong> Type a task and the layout rebuilds around it.<span className="mdk-hide-narrow"> Try the challenge&apos;s own example below, or say it your way.</span>
              </p>
            ) : null}
            <label htmlFor="intent-input" className="font-medium" style={{ fontSize: "var(--fs-small)" }}>
              What are you trying to do?
            </label>
            <div className="mdk-command flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)", padding: "calc(var(--pad) / 3)" }}>
              <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" className="shrink-0" style={{ marginInlineStart: "calc(var(--pad) / 2)", color: "var(--text-secondary)" }}>
                <path fill="currentColor" d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2zm7 12l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14z" />
              </svg>
              <input
                id="intent-input"
                aria-describedby={previewText ? "intent-preview" : undefined}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={domain.placeholder}
                className="min-w-[12rem] flex-1 rounded-[var(--radius)]"
                style={{ ...controlStyle, background: "transparent", fontSize: "var(--fs)" }}
              />
              {shortcutHint ? (
                <kbd
                  aria-hidden="true"
                  className="mdk-hide-narrow rounded border"
                  style={{ fontFamily: "var(--font-mono)", fontSize: 12, padding: "1px 6px", color: "var(--text-secondary)", borderColor: "var(--border)" }}
                >
                  {shortcutHint}
                </kbd>
              ) : null}
              <Button type="submit" variant="primary" ariaLabel="Rebuild interface">
                Rebuild<span className="mdk-hide-narrow">&nbsp;interface</span>
                {rebuilt > 0 ? (
                  <span key={rebuilt} className="mdk-done" aria-hidden="true">
                    ✓
                  </span>
                ) : null}
              </Button>
            </div>
            {previewText ? (
              <p id="intent-preview" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
                <strong style={{ color: "var(--accent-ink)" }}>{previewText.lead}</strong> {previewText.body}
              </p>
            ) : null}
          </form>

          {(() => {
            const chips = SCENARIOS.map((s) => (
              <Button
                key={s.id}
                variant={s.id === plan.inputs.intent.intentId ? "primary" : "secondary"}
                ariaPressed={s.id === plan.inputs.intent.intentId}
                onClick={() => chooseIntent(s.id, s.text)}
              >
                {s.text}
              </Button>
            ));
            // On a narrow screen five chips would fill the first screen and push
            // the content out of sight, so they fold away behind one control.
            return plan.inputs.needs.situational.narrow ? (
              <details ref={tasksFold}>
                <summary
                  className="mdk-summary cursor-pointer font-medium"
                  style={{ minHeight: "var(--target)", display: "flex", alignItems: "center", fontSize: "var(--fs-small)" }}
                >
                  Or start from a common task ({SCENARIOS.length})
                </summary>
                <div className="mt-1 flex flex-wrap" style={{ gap: "calc(var(--gap) / 2)" }}>
                  {chips}
                </div>
              </details>
            ) : (
              <div className="flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
                <span style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>Or start from:</span>
                {chips}
              </div>
            );
          })()}

          {plan.drawer.length > 0 && plan.archetype !== "dashboard" ? (
            // What this layout set aside, named where the eye already is. Each
            // chip shares its panel's view-transition name, so during a morph a
            // leaving panel visibly shrinks into its chip (and grows back out of
            // it on Undo). Not on a phone: there the strip would push the task
            // off the first screen, and the drawer below says the same thing.
            <div className="mdk-hide-narrow flex flex-wrap items-center" style={{ gap: "6px", fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
              <span id="set-aside-label">Set aside for this task ({plan.drawer.length}):</span>
              <ul aria-labelledby="set-aside-label" className="flex flex-wrap" style={{ gap: "6px" }}>
                {plan.drawer.slice(0, SET_ASIDE_CHIPS).map((id) => (
                  <li key={id} className="mdk-aside-chip" style={{ viewTransitionName: `mk-${id}` }}>
                    {titleOf(id)}
                  </li>
                ))}
                {plan.drawer.length > SET_ASIDE_CHIPS ? (
                  <li className="mdk-aside-chip">+{plan.drawer.length - SET_ASIDE_CHIPS} more, listed below</li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {clarify ? (
            <div role="status" className="rounded-[var(--radius)] border" style={{ borderColor: "var(--border)", padding: "calc(var(--pad) / 1.5)" }}>
              <p style={{ fontSize: "var(--fs-small)" }}>
                I am not confident what that means, so nothing has changed. Did you mean:
              </p>
              <div className="mt-2 flex flex-wrap" style={{ gap: "calc(var(--gap) / 2)" }}>
                {clarify.map((id) => {
                  const def = domain.intents.find((i) => i.id === id);
                  return def ? (
                    <Button key={id} onClick={() => chooseIntent(id, def.label)}>
                      {def.label}
                    </Button>
                  ) : null;
                })}
              </div>
            </div>
          ) : null}

          {dataStatus === "error" ? (
            <div role="alert" className="flex flex-wrap items-center justify-between rounded-[var(--radius)] border" style={{ borderColor: "var(--status-critical)", padding: "calc(var(--pad) / 1.2)", gap: "var(--gap)" }}>
              <p style={{ fontSize: "var(--fs-small)" }}>
                <strong>The data did not load.</strong> The layout still works; panels will stay empty until it does. ({dataError})
              </p>
              <Button onClick={() => void loadData()}>Try again</Button>
            </div>
          ) : null}

          {showTour && domain.tour ? (
            <Reveal fromSelector='[aria-controls="tour-panel"]'>
            <Tour
              onInvestigate={() => chooseIntent(domain.tour!.investigate.id, domain.tour!.investigate.text)}
              // Step 2 simulates a device unlike the real one, so a suggestion
              // can appear: a phone on a desktop, a wide screen on a phone.
              device={tourDevice}
              // Not opening the Simulate panel keeps the suggestion banner the
              // next thing after the tour for a keyboard user.
              onPhone={() => setOverrides(tourDevice.overrides)}
              onWhy={() => setShowWhy(true)}
              onStartOver={() => {
                setOverrides({});
                setShowWhy(false);
                setShowSimulate(false);
                setPinned(false);
                resetSuggestions();
                closeBanner();
                chooseIntent(domain.start.id, domain.start.text);
              }}
              onClose={() => {
                setShowTour(false);
                requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-controls="tour-panel"]')?.focus());
              }}
            />
            </Reveal>
          ) : null}

          {showWhy ? (
            <Reveal fromSelector='[aria-controls="why-panel"]'>
            <WhyPanel plan={plan} previous={history[0] ?? null} titleOf={titleOf} />
            </Reveal>
          ) : null}

          {showSimulate ? (
            <Reveal fromSelector='[aria-controls="simulate-panel"]'>
            <SimulatePanel
              device={device}
              overrides={overrides}
              onChange={setOverrides}
              hysteresis={hysteresis}
              pinned={pinned}
              onResetSuggestions={resetSuggestions}
              tracker={tracker}
              memory={memory}
              intentId={plan.inputs.intent.intentId}
            />
            </Reveal>
          ) : null}

          {proposal ? (
            <ProposalBanner
              proposal={proposal}
              onAccept={accept}
              onDecline={() => {
                decline();
                focusMain();
              }}
              onUndo={() => {
                undo();
                focusMain();
              }}
              onClose={() => {
                closeBanner();
                focusMain();
              }}
            />
          ) : null}
        </div>
      }
      frameWidth={overrides.viewport?.w}
      footer={
        <>
        {plan.drawer.length > 0 ? (
          <section
            aria-labelledby="drawer-heading"
            className="rounded-[calc(var(--radius)+4px)] border border-dashed"
            style={{ borderColor: "var(--border)", background: "var(--surface-1)", padding: "var(--pad)" }}
          >
            <div className="flex flex-wrap items-center justify-between" style={{ gap: "var(--gap)" }}>
              <h2 id="drawer-heading" className="font-semibold" style={{ fontSize: "var(--fs)" }}>
                Not shown right now ({plan.drawer.length})
              </h2>
              <Button onClick={() => setShowDrawer((v) => !v)} ariaPressed={showDrawer}>
                {showDrawer ? "Hide reasons" : "Why not?"}
              </Button>
            </div>
            {showDrawer ? (
              <ul className="mdk-reveal mt-2 flex flex-col origin-top-right" style={{ gap: "calc(var(--gap) / 2)" }}>
                {plan.drawer.map((id) => {
                  const title = titleOf(id);
                  return (
                    <li key={id} className="flex flex-wrap items-center justify-between" style={{ fontSize: "var(--fs-small)", gap: "calc(var(--gap) / 2)" }}>
                      <span className="min-w-0 flex-1">
                        <strong>{title}</strong>{" "}
                        <span style={{ color: "var(--text-secondary)" }}>— {reasonFor.get(id) ?? "Not part of this task."}</span>
                      </span>
                      {/* Visible "Show" starts the accessible name (WCAG 2.5.3), so
                          "click Show" works for voice control users too. */}
                      <Button onClick={() => bringBack(id)}>
                        Show<span className="mdk-visually-hidden"> {title} in this layout</span>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
                Nothing is deleted. Open “Why not?” to see why each one is hidden and bring any of them back.
              </p>
            )}
          </section>
        ) : null}
        {domain.crossLink ? (
          // In a landmark, like all page content (axe "region" rule caught a bare <p>).
          <nav aria-label="Other consoles">
            {/* A plain link, deliberately not next/link: Next keeps a page it
                navigates away from in the DOM (hidden, via React Activity), and
                two consoles sharing one morph store and the same element ids
                must never coexist. A full page load gives each domain a clean start. */}
            <a
              href={domain.crossLink.href}
              className="mdk-chip inline-flex items-center justify-center rounded-[var(--radius)] border font-medium"
              style={{ minHeight: "var(--target)", paddingInline: "calc(var(--pad) * 0.9)", borderColor: "var(--border)", fontSize: "var(--fs-small)" }}
            >
              {domain.crossLink.label}
            </a>
          </nav>
        ) : null}
        </>
      }
    />
    </DomainProvider>
  );
}

export type { ContextSnapshot };

/** House outline for the Home button. Decorative: the word "Home" is the name. */
function HomeIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" style={{ marginInlineEnd: 6 }}>
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}
