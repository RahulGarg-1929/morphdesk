/**
 * Light / dark choice. "system" follows the OS (prefers-color-scheme); a choice
 * sets data-theme on <html>, which globals.css reads. Kept in localStorage,
 * on this device only. THEME_SCRIPT runs before first paint so a chosen theme
 * never flashes the other one.
 */
export type ThemeChoice = "system" | "light" | "dark";

const KEY = "morphdesk-theme";

const LOOK_KEY = "morphdesk-look";

export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;if(localStorage.getItem("${LOOK_KEY}")==="ledger")delete document.documentElement.dataset.look}catch(e){}`;

export function readTheme(): ThemeChoice {
  if (typeof document === "undefined") return "system";
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : "system";
}

export function writeTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Storage can be blocked (private mode); the choice still holds for this page.
  }
}

/**
 * Visual style, independent of light/dark: "glass" (the default: frosted cards
 * over a soft colour field) or "ledger" (the earlier paper and graphite).
 * Colours and surfaces only; the planner never sees it. <html> is rendered with
 * data-look="glass"; THEME_SCRIPT removes it before first paint if the viewer
 * chose ledger, so neither look flashes.
 */
export type LookChoice = "ledger" | "glass";

export function readLook(): LookChoice {
  if (typeof document === "undefined") return "glass";
  return document.documentElement.dataset.look === "glass" ? "glass" : "ledger";
}

export function writeLook(choice: LookChoice) {
  const root = document.documentElement;
  if (choice === "glass") root.dataset.look = "glass";
  else delete root.dataset.look;
  try {
    if (choice === "ledger") localStorage.setItem(LOOK_KEY, "ledger");
    else localStorage.removeItem(LOOK_KEY);
  } catch {
    // Storage can be blocked; the choice still holds for this page.
  }
}

/**
 * Runs a colour/style change inside a View Transition, so the page
 * cross-fades instead of snapping. Instant under reduced motion or where the
 * API is missing.
 */
export function withCrossFade(change: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!doc.startViewTransition || reduced) return change();
  doc.startViewTransition(change);
}
