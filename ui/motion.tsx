"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Wraps a panel that a button opens, so it grows out of that button instead of
 * appearing from nowhere. On mount it measures the button named by
 * `fromSelector` and sets the panel's transform-origin to it; the animation
 * itself is the .mdk-reveal keyframes (off under reduced motion).
 * A plain div with no role: it adds nothing to the accessibility tree.
 */
export function Reveal({ fromSelector, children }: { fromSelector: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const from = document.querySelector<HTMLElement>(fromSelector);
    if (!el || !from) return;
    const a = from.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    el.style.transformOrigin = `${Math.round(a.left + a.width / 2 - b.left)}px ${Math.round(a.top + a.height / 2 - b.top)}px`;
  }, [fromSelector]);
  return (
    <div ref={ref} className="mdk-reveal">
      {children}
    </div>
  );
}

/** Briefly ring the panel around `el`, so the eye lands where a jump went. */
export function pulse(el: Element | null) {
  const panel = el?.closest(".mdk-panel") ?? el;
  if (!panel) return;
  panel.classList.remove("mdk-pulse");
  // Force a reflow so re-adding the class restarts the animation.
  void (panel as HTMLElement).offsetWidth;
  panel.classList.add("mdk-pulse");
  panel.addEventListener("animationend", () => panel.classList.remove("mdk-pulse"), { once: true });
}

export function prefersReducedMotion(): boolean {
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.querySelector('[data-motion="reduced"]') !== null
  );
}
