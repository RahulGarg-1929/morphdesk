"use client";

import { useEffect, useRef } from "react";
import type { LayoutPlan } from "@/lib/schema";
import { Button, cx } from "@/ui/primitives";
import { useTitleOf } from "../DomainContext";

interface NavProps {
  plan: LayoutPlan;
  activeStage: number;
  onStage: (index: number) => void;
}

/** Monitoring: jump links down a long page. */
export function Sidebar({ plan }: NavProps) {
  const titleOf = useTitleOf();
  return (
    <nav aria-label="Sections" className="min-w-0 lg:sticky lg:top-4">
      <ul className="flex flex-wrap lg:flex-col" style={{ gap: "calc(var(--gap) / 2)" }}>
        {plan.stages.flatMap((stage) =>
          stage.components.map((node) => (
            <li key={node.id}>
              <a
                href={`#${node.id}-title`}
                className="inline-flex items-center rounded-[var(--radius)] border px-3"
                style={{ minHeight: "var(--target)", fontSize: "var(--fs-small)", borderColor: "var(--border)" }}
              >
                {titleOf(node.id)}
              </a>
            </li>
          )),
        )}
      </ul>
    </nav>
  );
}

/** Task with steps on a wide screen: steps as tabs. */
export function TopTabs({ plan, activeStage, onStage }: NavProps) {
  return (
    <nav aria-label="Task steps">
      <ul role="tablist" className="flex flex-wrap" style={{ gap: "calc(var(--gap) / 2)" }}>
        {plan.stages.map((stage, i) => (
          <li key={stage.id} role="presentation">
            <button
              role="tab"
              id={`tab-${stage.id}`}
              aria-selected={i === activeStage}
              aria-controls="morph-main"
              onClick={() => onStage(i)}
              className={cx(
                "mdk-chip inline-flex items-center rounded-[var(--radius)] border px-3 font-medium",
                i === activeStage && "bg-[var(--accent-solid)] text-[var(--accent-on)]",
              )}
              style={{
                minHeight: "var(--target)",
                fontSize: "var(--fs-small)",
                borderColor: i === activeStage ? "transparent" : "var(--border)",
                background: i === activeStage ? "var(--accent-solid)" : "var(--surface-1)",
              }}
            >
              <span className="mdk-visually-hidden">Step {i + 1}: </span>
              {stage.title}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Guided sequence: back, progress, next. */
export function Stepper({ plan, activeStage, onStage }: NavProps) {
  const total = plan.stages.length;
  return (
    <nav aria-label="Task steps" className="flex flex-wrap items-center justify-between" style={{ gap: "var(--gap)" }}>
      <Button onClick={() => onStage(Math.max(0, activeStage - 1))} disabled={activeStage === 0}>
        Back
      </Button>
      <p aria-live="polite" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
        Step {activeStage + 1} of {total}: {plan.stages[activeStage]?.title}
      </p>
      <Button
        variant="primary"
        onClick={() => onStage(Math.min(total - 1, activeStage + 1))}
        disabled={activeStage >= total - 1}
      >
        Next
      </Button>
    </nav>
  );
}

/** Narrow screens: jump links within thumb reach. */
export function BottomBar({ plan, activeStage, onStage }: NavProps) {
  const ref = useRef<HTMLElement>(null);
  // The bar is sticky, so without this it covers whatever the keyboard moves
  // to near the bottom of the screen (WCAG 2.4.11 Focus Not Obscured). Scroll
  // padding makes the browser keep focused elements above it. Measured live
  // because the bar wraps to more rows on narrow screens.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => (root.style.scrollPaddingBottom = `${Math.ceil(el.getBoundingClientRect().height) + 8}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.scrollPaddingBottom = "";
    };
  }, []);
  return (
    <nav
      ref={ref}
      aria-label="Task steps"
      className="sticky bottom-0 border-t"
      style={{ background: "var(--surface-1)", borderColor: "var(--border)", padding: "calc(var(--pad) / 2)" }}
    >
      <ul className="flex flex-wrap justify-center" style={{ gap: "calc(var(--gap) / 2)" }}>
        {plan.stages.map((stage, i) => (
          <li key={stage.id}>
            <Button variant={i === activeStage ? "primary" : "quiet"} ariaPressed={i === activeStage} onClick={() => onStage(i)}>
              {stage.title}
            </Button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export const NAV_VIEWS = {
  sidebar: Sidebar,
  "top-tabs": TopTabs,
  stepper: Stepper,
  "bottom-bar": BottomBar,
} as const;
