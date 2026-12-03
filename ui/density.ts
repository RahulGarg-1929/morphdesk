import type { Density } from "@/lib/schema";

/**
 * How many table rows each density shows before the "show more" control.
 * Fewer rows at spacious keeps a stage within its cognitive load budget.
 */
export const ROWS_PER_DENSITY: Record<Density, number> = {
  compact: 12,
  comfortable: 8,
  spacious: 5,
};

/**
 * Minimum interactive target size per density, in CSS pixels.
 * 24px is the WCAG 2.2 SC 2.5.8 (AA) minimum; 48px clears SC 2.5.5 (AAA, 44px).
 * Mirrors the --target custom property in globals.css; the planner asserts
 * invariant I4 against these numbers.
 */
export const TARGET_PX: Record<Density, number> = {
  compact: 24,
  comfortable: 32,
  spacious: 48,
};
