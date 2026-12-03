import type { ContextSnapshot } from "@/lib/schema";

export const desktop: ContextSnapshot = {
  viewport: { w: 1440, h: 900 },
  zoom: 1,
  pointer: "fine",
  keyboardOnly: false,
  reducedMotion: false,
  prefersContrast: "no-preference",
  forcedColors: false,
  saveData: null,
  behavior: { rageClicks: 0, misTaps: 0, dwellMsOnStep: 0, backtracks: 0 },
};

export const ctx = (over: Partial<ContextSnapshot> = {}): ContextSnapshot => ({
  ...desktop,
  ...over,
  behavior: { ...desktop.behavior, ...(over.behavior ?? {}) },
});

export const phone = ctx({ viewport: { w: 390, h: 844 }, pointer: "coarse" });
