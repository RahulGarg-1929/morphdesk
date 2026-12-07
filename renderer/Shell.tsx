"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { LayoutPlan } from "@/lib/schema";
import { STAGE_VIEWS } from "./archetypes";
import { NAV_VIEWS } from "./nav";
import { ComponentHost } from "./ComponentHost";

/**
 * The frame every plan renders into. It owns the things that must never vary
 * with the layout: the skip link and the landmarks. The announcement
 * region is deliberately not here: it lives in the root layout (LiveRegion),
 * so a morph can never re-create it.
 */
export function Shell({
  plan,
  activeStage,
  onStage,
  header,
  footer,
  frameWidth,
}: {
  plan: LayoutPlan;
  activeStage: number;
  onStage: (index: number) => void;
  header: ReactNode;
  footer?: ReactNode;
  /** When a narrower screen is being simulated, show the content at that width. */
  frameWidth?: number;
}) {
  // Moving between steps of the same plan staggers the panels in (CSS
  // [data-enter="step"]). A new plan does not: the morph has its own view
  // transition, and two animations at once would fight. Adjust-state-on-prop-
  // change pattern, so no effect and no extra render pass.
  const [track, setTrack] = useState({ planId: plan.id, stage: activeStage, entering: false });
  if (track.planId !== plan.id || track.stage !== activeStage) {
    setTrack({ planId: plan.id, stage: activeStage, entering: track.planId === plan.id });
  }

  // The first-paint "settle" animation (globals.css) runs only until the shell
  // has been up for a moment; later morphs and step changes have their own.
  useEffect(() => {
    const id = window.setTimeout(() => {
      document.documentElement.dataset.settled = "";
    }, 900);
    return () => window.clearTimeout(id);
  }, []);

  const StageView = STAGE_VIEWS[plan.archetype];
  const Nav = NAV_VIEWS[plan.nav];
  const showsAllStages = plan.archetype === "dashboard" || plan.archetype === "linear-compact";
  const visible = showsAllStages ? plan.stages : [plan.stages[Math.min(activeStage, plan.stages.length - 1)]];

  return (
    <div
      data-density={plan.density}
      data-contrast={plan.a11y.contrast === "high" ? "high" : undefined}
      data-motion={plan.a11y.motion === "reduced" ? "reduced" : undefined}
      data-archetype={plan.archetype}
      data-plan={plan.id}
      className="flex min-h-full flex-col"
    >
      <a href="#morph-main" className="mdk-skip-link">
        Skip to content
      </a>

      {/* Above the content: glass panels blur what is behind them, which makes
          each one its own layer, and without this they painted over the
          header's pop-overs (the safety-checks panel was cut off). */}
      <header className="relative z-30 border-b" style={{ background: "var(--surface-1)", borderColor: "var(--border)" }}>
        {/* Keyed by plan id so the brand line sweeps once per new layout. */}
        <div key={plan.id} className="mdk-brandbar" data-sweep aria-hidden="true" />
        <div style={{ padding: "var(--pad)", paddingBlock: "calc(var(--pad) * 1.25)" }}>{header}</div>
      </header>

      <div
        className="mx-auto flex w-full max-w-7xl flex-1 flex-col"
        data-simulated-width={frameWidth}
        style={{
          padding: "var(--pad)",
          paddingBlockStart: "calc(var(--pad) * 1.5)",
          gap: "var(--gap)",
          ...(frameWidth ? { maxWidth: frameWidth, outline: "1px dashed var(--border)", outlineOffset: -1 } : {}),
        }}
      >
        {/* A sidebar sits beside the content on wide screens and above it on
            narrow ones; other nav patterns always sit above. */}
        <div
          className={plan.nav === "sidebar" ? "grid items-start lg:grid-cols-[12rem_minmax(0,1fr)]" : "flex flex-col"}
          style={{ gap: "var(--gap)" }}
        >
          {plan.nav !== "bottom-bar" ? <Nav plan={plan} activeStage={activeStage} onStage={onStage} /> : null}

          <main id="morph-main" tabIndex={-1} data-enter={track.entering ? "step" : undefined} className="flex min-w-0 flex-1 flex-col" style={{ gap: "calc(var(--gap) * 1.5)" }}>
            {visible.map((stage) =>
              stage ? <StageView key={stage.id} stage={stage} plan={plan} headingId={`${stage.id}-heading`} /> : null,
            )}
          </main>
        </div>

        {plan.globals.length > 0 ? (
          <aside
            aria-label="Always available"
            className="grid"
            style={{ gap: "var(--gap)", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}
          >
            {plan.globals.map((node) => (
              <ComponentHost key={node.id} node={node} preferTables={plan.a11y.preferTables} />
            ))}
          </aside>
        ) : null}

        {footer}
      </div>

      {plan.nav === "bottom-bar" ? <Nav plan={plan} activeStage={activeStage} onStage={onStage} /> : null}
    </div>
  );
}
