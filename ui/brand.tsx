/**
 * The MorphDesk mark: three tiles of a layout. Keyed by plan id where it is
 * used, so each new plan restarts a short rearrange animation (globals.css),
 * which the reduced-motion rules switch off. Purely decorative.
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
      <defs>
        <linearGradient id="mdk-logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#818cf8" />
          <stop offset="0.55" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#34d399" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="14" height="14" rx="4" fill="url(#mdk-logo-g)" />
      <rect x="18" y="2" width="8" height="8" rx="2.5" fill="url(#mdk-logo-g)" opacity="0.75" />
      <rect x="18" y="12" width="8" height="14" rx="2.5" fill="url(#mdk-logo-g)" opacity="0.55" />
    </svg>
  );
}
