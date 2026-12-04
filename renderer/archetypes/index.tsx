"use client";

import type { LayoutPlan, Stage } from "@/lib/schema";
import { ComponentHost } from "../ComponentHost";

interface StageViewProps {
  stage: Stage;
  plan: LayoutPlan;
  /** Heading level so the document outline stays correct inside the page. */
  headingId?: string;
}

/**
 * Always in the document outline and always the focus target after a morph,
 * but hidden visually when the step holds a single panel that already says the
 * same thing — structure for assistive technology, no repetition on screen.
 */
function StageHeading({ stage, headingId }: { stage: Stage; headingId?: string }) {
  const onlyPanel = stage.components.length === 1 && (stage.context?.length ?? 0) === 0;
  return (
    <h2
      id={headingId}
      data-stage-heading
      tabIndex={-1}
      className={onlyPanel ? "mdk-visually-hidden" : "font-semibold tracking-tight"}
      style={onlyPanel ? undefined : { fontSize: "calc(var(--fs) * 1.1)" }}
    >
      {stage.title}
    </h2>
  );
}

/** Wide monitoring view: a fluid grid, everything visible at once. */
export function DashboardStage({ stage, plan, headingId }: StageViewProps) {
  return (
    <section aria-labelledby={headingId} className="flex flex-col" style={{ gap: "var(--gap)" }}>
      <StageHeading stage={stage} headingId={headingId} />
      <div
        className="grid"
        style={{ gap: "var(--gap)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))" }}
      >
        {[...stage.components, ...(stage.context ?? [])].map((node) => (
          <ComponentHost key={node.id} node={node} preferTables={plan.a11y.preferTables} />
        ))}
      </div>
    </section>
  );
}

/** Task view: the work on the left, supporting context beside it. */
export function SplitDetailStage({ stage, plan, headingId }: StageViewProps) {
  const hasContext = (stage.context?.length ?? 0) > 0;
  return (
    <section aria-labelledby={headingId} className="flex flex-col" style={{ gap: "var(--gap)" }}>
      <StageHeading stage={stage} headingId={headingId} />
      <div
        className="grid"
        style={{ gap: "var(--gap)", gridTemplateColumns: hasContext ? "minmax(0, 3fr) minmax(0, 2fr)" : "1fr" }}
      >
        {/* Main column first in the DOM, so reading order matches visual order. */}
        <div className="flex min-w-0 flex-col" style={{ gap: "var(--gap)" }}>
          {stage.components.map((node) => (
            <ComponentHost key={node.id} node={node} preferTables={plan.a11y.preferTables} />
          ))}
        </div>
        {hasContext ? (
          <aside aria-label={`${stage.title}: context`} className="flex min-w-0 flex-col" style={{ gap: "var(--gap)" }}>
            {stage.context?.map((node) => (
              <ComponentHost key={node.id} node={node} preferTables={plan.a11y.preferTables} />
            ))}
          </aside>
        ) : null}
      </div>
    </section>
  );
}

/** One step at a time: a single column, nothing competing for attention. */
export function FocusFlowStage({ stage, plan, headingId }: StageViewProps) {
  return (
    <section aria-labelledby={headingId} className="flex flex-col" style={{ gap: "var(--gap)" }}>
      <StageHeading stage={stage} headingId={headingId} />
      <div className="mx-auto flex w-full max-w-2xl flex-col" style={{ gap: "var(--gap)" }}>
        {[...stage.components, ...(stage.context ?? [])].map((node) => (
          <ComponentHost key={node.id} node={node} preferTables={plan.a11y.preferTables} />
        ))}
      </div>
    </section>
  );
}

/** Narrow screens: every step stacked in one readable column. */
export function LinearStage({ stage, plan, headingId }: StageViewProps) {
  return (
    <section aria-labelledby={headingId} className="flex flex-col" style={{ gap: "var(--gap)" }}>
      <StageHeading stage={stage} headingId={headingId} />
      {[...stage.components, ...(stage.context ?? [])].map((node) => (
        <ComponentHost key={node.id} node={node} preferTables={plan.a11y.preferTables} />
      ))}
    </section>
  );
}

export const STAGE_VIEWS = {
  dashboard: DashboardStage,
  "split-detail": SplitDetailStage,
  "focus-flow": FocusFlowStage,
  "linear-compact": LinearStage,
} as const;
