"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { LayoutPlan } from "@/lib/schema";
import { Button, cx } from "@/ui/primitives";
import { useStepNotes, useTitleOf } from "../DomainContext";
import { prefersReducedMotion, pulse } from "@/ui/motion";

/** Glide to a panel heading, put focus there and pulse the panel once. */
function jumpTo(id: string) {
  const target = document.getElementById(id);
  if (!target) return false;
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  history.replaceState(null, "", `#${id}`);
  pulse(target);
  return true;
}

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
                onClick={(e) => {
                  if (jumpTo(`${node.id}-title`)) e.preventDefault();
                }}
                className="mdk-btn mdk-btn-ghost inline-flex items-center rounded-[var(--radius)] border px-3 font-medium"
                style={{ minHeight: "var(--target)", fontSize: "var(--fs-small)", borderColor: "transparent", color: "var(--text-secondary)" }}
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

/**
 * Task with steps on a wide screen: steps as tabs, drawn as a progress rail.
 * The visible number and tick are aria-hidden; the hidden "Step N:" text
 * already says the position, so nothing is read twice.
 */
export function TopTabs({ plan, activeStage, onStage }: NavProps) {
  const notes = useStepNotes();
  const rail = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  // One indicator slides to the current tab (CSS transition), instead of the
  // highlight jumping. Written straight to the element: no extra render.
  useLayoutEffect(() => {
    const ul = list.current;
    const box = rail.current;
    const mark = indicator.current;
    if (!ul || !box || !mark) return;
    const place = () => {
      const tab = ul.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (!tab) return;
      const a = tab.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      mark.style.transform = `translate(${a.left - b.left - box.clientLeft}px, ${a.top - b.top - box.clientTop}px)`;
      mark.style.width = `${a.width}px`;
      mark.style.height = `${a.height}px`;
    };
    place();
    // First placement without animation; later ones slide.
    const id = requestAnimationFrame(() => mark.setAttribute("data-ready", ""));
    const ro = new ResizeObserver(place);
    ro.observe(ul);
    return () => {
      cancelAnimationFrame(id);
      ro.disconnect();
    };
  }, [activeStage, plan.id, notes]);
  return (
    <nav aria-label="Task steps">
      <div ref={rail} className="mdk-tabrail relative">
      <span ref={indicator} aria-hidden="true" className="mdk-tab-indicator" />
      <ul ref={list} role="tablist" className="relative flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
        {plan.stages.map((stage, i) => {
          const current = i === activeStage;
          const done = i < activeStage;
          // A finding is shown on the other steps, not the one on screen, whose panel already says it.
          const note = current ? undefined : notes[stage.id];
          return (
            <li key={stage.id} role="presentation" className="flex items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
              {i > 0 ? (
                <span
                  aria-hidden="true"
                  className="hidden h-[2px] w-6 rounded-full sm:block"
                  style={{ background: i <= activeStage ? "var(--accent-solid)" : "var(--border)" }}
                />
              ) : null}
              <button
                role="tab"
                id={`tab-${stage.id}`}
                aria-selected={current}
                aria-controls="morph-main"
                onClick={() => onStage(i)}
                className={cx("mdk-chip mdk-btn relative inline-flex items-center rounded-full border font-medium", !current && "mdk-btn-ghost")}
                style={{
                  minHeight: "var(--target)",
                  fontSize: "var(--fs-small)",
                  gap: 8,
                  paddingInline: "calc(var(--pad) * 0.5) calc(var(--pad) * 1.1)",
                  // The current tab is see-through: the sliding indicator behind it draws its fill and edge.
                  borderColor: current ? "transparent" : "var(--border)",
                  background: current ? "transparent" : "var(--surface-1)",
                  color: current ? "var(--accent-ink)" : "var(--text-primary)",
                }}
              >
                <span
                  aria-hidden="true"
                  className="inline-flex shrink-0 items-center justify-center rounded-full tabular-nums"
                  style={{
                    width: 22,
                    height: 22,
                    fontSize: 12,
                    fontWeight: 600,
                    background: current || done ? "var(--accent-solid)" : "var(--surface-3)",
                    color: current || done ? "var(--accent-on)" : "var(--text-secondary)",
                  }}
                >
                  {done ? "✓" : i + 1}
                </span>
                <span className="mdk-visually-hidden">Step {i + 1}: </span>
                {stage.title}
                {note ? (
                  <span
                    className="font-normal"
                    style={{ color: "var(--text-secondary)", borderInlineStart: "1px solid var(--border)", paddingInlineStart: 8 }}
                  >
                    {/* A real separator, so a screen reader hears "Root cause, Gateway timeout 72%". */}
                    <span className="mdk-visually-hidden">, </span>
                    {note}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      </div>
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
      <div className="flex min-w-[10rem] flex-1 flex-col items-center" style={{ gap: 6 }}>
        <p aria-live="polite" className="font-medium" style={{ fontSize: "var(--fs-small)" }}>
          Step {activeStage + 1} of {total}: {plan.stages[activeStage]?.title}
        </p>
        <div className="mdk-progress w-full max-w-xs" aria-hidden="true">
          {plan.stages.map((stage, i) => (
            <span key={stage.id} data-done={i <= activeStage || undefined} />
          ))}
        </div>
      </div>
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
