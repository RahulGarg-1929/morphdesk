/**
 * The MorphDesk mark: three tiles of a layout, one in the signal colour.
 * Keyed by plan id where it is used, so each new plan rearranges the tiles once
 * (globals.css); the reduced-motion rules switch that off. Purely decorative.
 */
export function LogoMark({ size = 28, animate = false }: { size?: number; animate?: boolean }) {
  return (
    <svg
      className="mdk-logo shrink-0"
      data-animate={animate || undefined}
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2" y="2" width="14" height="14" rx="3.5" fill="var(--accent-solid)" />
      <rect x="18" y="2" width="8" height="8" rx="2.5" fill="var(--text-primary)" opacity="0.85" />
      <rect x="18" y="12" width="8" height="14" rx="2.5" fill="var(--text-primary)" opacity="0.45" />
    </svg>
  );
}
