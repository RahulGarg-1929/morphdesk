import type { Density } from "@/lib/schema";

/**
 * Interactive controls allowed per stage, by cognitive need level.
 * Lower budget means more stages, each with less on it.
 */
export const LOAD_BUDGET: Record<0 | 1 | 2, number> = { 0: 12, 1: 8, 2: 5 };

/** Below this effective width (CSS px ÷ zoom) a layout counts as narrow. */
export const NARROW_PX = 768;

/**
 * Minimum interactive target the plan must offer, by motor need.
 * 24px is WCAG 2.2 SC 2.5.8 (AA); 44px is SC 2.5.5 (AAA).
 */
export const MIN_TARGET_BY_MOTOR: Record<0 | 1 | 2, number> = { 0: 24, 1: 44, 2: 48 };

/** Mirrors the --target custom property per density in globals.css. */
export const TARGET_BY_DENSITY: Record<Density, number> = {
  compact: 24,
  comfortable: 32,
  spacious: 48,
};

export const SCORE_WEIGHTS = { relevance: 0.6, preference: 0.25, cost: 0.15 };

/** Zoom at or above this is treated as a vision need. */
export const ZOOM_VISION_1 = 1.5;
export const ZOOM_VISION_2 = 3;
