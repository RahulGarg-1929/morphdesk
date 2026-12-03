"use client";

import { useEffect, useState } from "react";
import type { ContextSnapshot } from "@/lib/schema";

/** Used before mount, so the server and the first client render agree. */
export const SSR_CONTEXT: ContextSnapshot = {
  viewport: { w: 1280, h: 800 },
  zoom: 1,
  pointer: "fine",
  keyboardOnly: false,
  reducedMotion: false,
  prefersContrast: "no-preference",
  forcedColors: false,
  saveData: null,
  behavior: { rageClicks: 0, misTaps: 0, dwellMsOnStep: 0, backtracks: 0 },
};

/**
 * Everything here is read from the browser's own settings and never leaves it.
 * Nobody is asked to declare a disability; the interface responds to how it is
 * being used right now.
 */
export function readContext(previous: ContextSnapshot = SSR_CONTEXT): ContextSnapshot {
  if (typeof window === "undefined") return previous;
  const mq = (query: string) => window.matchMedia?.(query).matches ?? false;
  // Best-effort zoom estimate; the Simulate-context panel can override it.
  const zoom = Math.round(((window.outerWidth || window.innerWidth) / window.innerWidth) * 100) / 100;
  return {
    ...previous,
    viewport: { w: window.innerWidth, h: window.innerHeight },
    zoom: Number.isFinite(zoom) && zoom > 0.25 ? Math.min(8, zoom) : 1,
    pointer: mq("(pointer: coarse)") ? "coarse" : "fine",
    reducedMotion: mq("(prefers-reduced-motion: reduce)"),
    prefersContrast: mq("(prefers-contrast: more)") ? "more" : "no-preference",
    forcedColors: mq("(forced-colors: active)"),
    saveData:
      typeof navigator !== "undefined" && "connection" in navigator
        ? ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData ?? null)
        : null,
  };
}

/** Live device context, updated on resize and on preference changes. */
export function useDeviceContext(): ContextSnapshot {
  const [context, setContext] = useState<ContextSnapshot>(SSR_CONTEXT);

  useEffect(() => {
    const update = () => setContext((prev) => readContext(prev));
    update();

    const queries = ["(pointer: coarse)", "(prefers-reduced-motion: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"]
      .map((q) => window.matchMedia(q));
    for (const q of queries) q.addEventListener("change", update);
    window.addEventListener("resize", update);

    // Keyboard-only is inferred from behaviour: tabbing with no pointer use.
    let pointerUsed = false;
    const onPointer = () => {
      pointerUsed = true;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab" && !pointerUsed) setContext((prev) => (prev.keyboardOnly ? prev : { ...prev, keyboardOnly: true }));
    };
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("keydown", onKey);

    return () => {
      for (const q of queries) q.removeEventListener("change", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return context;
}
