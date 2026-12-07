"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ContextSnapshot, IntentPlan } from "@/lib/schema";
import { buildPlan } from "@/lib/planner/plan";
import { matchIntent } from "@/lib/intent/matcher";
import { useMorph, undoCheck, morphSettled } from "@/lib/morph/store";
import { SSR_CONTEXT, useDeviceContext } from "@/lib/signals/context";
import { INTENTS, getIntentDef } from "@/domains/payments-ops/intents";
import { getSpec } from "@/domains/payments-ops/registry";
import { usePayments } from "@/domains/payments-ops/store";
import { Shell } from "@/renderer/Shell";
import { announce } from "@/renderer/LiveRegion";
import { ContractBadge } from "@/renderer/ContractBadge";
import { ProposalBanner } from "@/renderer/ProposalBanner";
import { SimulatePanel, type Overrides } from "@/renderer/SimulatePanel";
import { WhyPanel } from "@/renderer/WhyPanel";
import { Tour } from "./tour";
import { Button, controlStyle } from "@/ui/primitives";
import { LogoMark } from "@/ui/brand";
import { Reveal, prefersReducedMotion, pulse } from "@/ui/motion";

const SCENARIOS: { id: IntentPlan["intentId"]; text: string }[] = [
  { id: "investigate_failures", text: "Investigate today's failed transactions" },
  { id: "monitor_overview", text: "Show me everything" },
  { id: "reconcile_settlement", text: "Reconcile settlements" },
  { id: "handle_dispute", text: "Respond to a dispute" },
  { id: "triage_alerts", text: "What is on fire?" },
];

export function Console() {
  const device = useDeviceContext();
  const loadData = usePayments((s) => s.load);
  const dataStatus = usePayments((s) => s.status);
  const dataError = usePayments((s) => s.error);
  const [showTour, setShowTour] = useState(false);

  const {
    plan, contract, activeStage, history, pinned, lastAnnouncement, announceSeq, proposal, hysteresis,
    apply, offer, accept, decline, closeBanner, resetSuggestions, undo, setStage, setPinned,
  } = useMorph();
  const [overrides, setOverrides] = useState<Overrides>({});
  const [showSimulate, setShowSimulate] = useState(false);
  const [showWhy, setShowWhy] = useState(false);
  /** Drawer items the viewer brought back for this task (U2). Reset per intent. */
  const [include, setInclude] = useState<string[]>([]);
  const [focusAfterMorph, setFocusAfterMorph] = useState<string | null>(null);
  /** Set by an explicit intent change; cleared once focus has moved. */
  const [focusStageFor, setFocusStageFor] = useState<IntentPlan["intentId"] | null>(null);
  const [text, setText] = useState("");
  const [intent, setIntent] = useState<IntentPlan>(() => matchIntent("Show me everything"));
  const [clarify, setClarify] = useState<IntentPlan["clarify"]>(undefined);
  const [showDrawer, setShowDrawer] = useState(false);
  /** Counts explicit rebuilds; keys the tick on "Rebuild interface". */
  const [rebuilt, setRebuilt] = useState(0);
  const planned = useRef<{ intent: IntentPlan; include: string[] } | null>(null);
  const context = useMemo<ContextSnapshot>(
    () => (Object.keys(overrides).length > 0 ? { ...device, overrides } : device),
    [device, overrides],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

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
  useEffect(() => {
    if (device === SSR_CONTEXT) return;
    const candidate = buildPlan({ intent, context, include });
    const last = planned.current;
    if (!last || last.intent !== intent || last.include !== include) {
      planned.current = { intent, include };
      apply(candidate, "explicit");
    } else {
      offer(candidate, "device");
    }
  }, [intent, include, context, device, apply, offer]);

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
    const resolved = matchIntent(value);
    if (resolved.clarify) {
      setClarify(resolved.clarify);
      return;
    }
    setClarify(undefined);
    setInclude([]);
    setIntent(resolved);
    setFocusStageFor(resolved.intentId);
    setRebuilt((n) => n + 1);
  };

  const chooseIntent = (id: IntentPlan["intentId"], label: string) => {
    setClarify(undefined);
    setInclude([]);
    setFocusStageFor(id);
    setText(label);
    setIntent({ intentId: id, confidence: 1, slots: {}, source: "scenario" });
  };

  const reasonFor = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of plan?.reasons ?? []) if (!map.has(r.subject)) map.set(r.subject, r.message);
    return map;
  }, [plan]);

  if (!plan || !contract) {
    return (
      <main className="flex flex-1 items-center justify-center" style={{ padding: "var(--pad)" }}>
        <p style={{ color: "var(--text-secondary)" }}>Preparing the console…</p>
      </main>
    );
  }

  const intentDef = getIntentDef(plan.inputs.intent.intentId);

  return (
    <Shell
      plan={plan}
      activeStage={activeStage}
      onStage={setStage}
      header={
        <div className="mx-auto flex w-full max-w-7xl flex-col" style={{ gap: "var(--gap)" }}>
          <div className="flex flex-wrap items-center justify-between" style={{ gap: "var(--gap)" }}>
            <div className="flex min-w-0 items-center" style={{ gap: "calc(var(--gap) * 0.9)" }}>
              {/* Keyed by plan id: the mark rearranges once per new layout. */}
              <LogoMark key={plan.id} size={34} animate />
              <div className="min-w-0">
                <h1 className="font-semibold" style={{ fontSize: "calc(var(--fs) * 1.3)", letterSpacing: "-0.02em", lineHeight: 1.2 }}>
                  MorphDesk
                </h1>
                <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
                  {intentDef.description}
                </p>
              </div>
            </div>
            {/* Same controls, same order as before (tab stops are benchmarked);
                only their weight changes: the contract is a status pill, Undo
                and Pin share one outline, the explainers are quiet. */}
            <div className="flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
              <Button variant="ghost" ariaExpanded={showTour} ariaControls="tour-panel" onClick={() => setShowTour((v) => !v)}>
                60-second tour
              </Button>
              <ContractBadge contract={contract} extra={undoCheck({ history, plan })} />
              <div className="mdk-segmented">
                <Button variant="ghost" onClick={undo} disabled={history.length === 0}>
                  Undo
                </Button>
                <Button variant="ghost" ariaPressed={pinned} onClick={() => setPinned(!pinned)}>
                  {pinned ? "Layout pinned" : "Pin layout"}
                </Button>
              </div>
              <Button variant="ghost" ariaExpanded={showWhy} ariaControls="why-panel" onClick={() => setShowWhy((v) => !v)}>
                Why this layout?
              </Button>
              <Button
                variant="ghost"
                ariaExpanded={showSimulate}
                ariaControls="simulate-panel"
                onClick={() => setShowSimulate((v) => !v)}
              >
                {Object.keys(overrides).length > 0 ? "Simulating device" : "Simulate device"}
              </Button>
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
            <label htmlFor="intent-input" className="font-medium" style={{ fontSize: "var(--fs-small)" }}>
              What are you trying to do?
            </label>
            <div className="mdk-command flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)", padding: "calc(var(--pad) / 3)" }}>
              <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" className="shrink-0" style={{ marginInlineStart: "calc(var(--pad) / 2)", color: "var(--text-secondary)" }}>
                <path fill="currentColor" d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2zm7 12l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14z" />
              </svg>
              <input
                id="intent-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Investigate today's failed transactions"
                className="min-w-[12rem] flex-1 rounded-[var(--radius)]"
                style={{ ...controlStyle, background: "transparent", fontSize: "var(--fs)" }}
              />
              <Button type="submit" variant="primary">
                Rebuild interface
                {rebuilt > 0 ? (
                  <span key={rebuilt} className="mdk-done" aria-hidden="true">
                    ✓
                  </span>
                ) : null}
              </Button>
            </div>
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
              <details>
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

          {clarify ? (
            <div role="status" className="rounded-[var(--radius)] border" style={{ borderColor: "var(--border)", padding: "calc(var(--pad) / 1.5)" }}>
              <p style={{ fontSize: "var(--fs-small)" }}>
                I am not confident what that means, so nothing has changed. Did you mean:
              </p>
              <div className="mt-2 flex flex-wrap" style={{ gap: "calc(var(--gap) / 2)" }}>
                {clarify.map((id) => {
                  const def = INTENTS.find((i) => i.id === id);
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

          {showTour ? (
            <Reveal fromSelector='[aria-controls="tour-panel"]'>
            <Tour
              onInvestigate={() => chooseIntent("investigate_failures", "Investigate today's failed transactions")}
              // Not opening the Simulate panel keeps the suggestion banner the
              // next thing after the tour for a keyboard user.
              onPhone={() => setOverrides({ viewport: { w: 390, h: 844 }, pointer: "coarse" })}
              onWhy={() => setShowWhy(true)}
              onStartOver={() => {
                setOverrides({});
                setShowWhy(false);
                setShowSimulate(false);
                setPinned(false);
                resetSuggestions();
                closeBanner();
                chooseIntent("monitor_overview", "Show me everything");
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
            <WhyPanel plan={plan} previous={history[0] ?? null} titleOf={(id) => getSpec(id)?.title ?? id} />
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
        plan.drawer.length > 0 ? (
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
                  const title = getSpec(id)?.title ?? id;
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
        ) : null
      }
    />
  );
}

export type { ContextSnapshot };
