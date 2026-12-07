/**
 * Light / dark choice. "system" follows the OS (prefers-color-scheme); a choice
 * sets data-theme on <html>, which globals.css reads. Kept in localStorage,
 * on this device only. THEME_SCRIPT runs before first paint so a chosen theme
 * never flashes the other one.
 */
export type ThemeChoice = "system" | "light" | "dark";

const KEY = "morphdesk-theme";

const LOOK_KEY = "morphdesk-look";

export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;if(localStorage.getItem("${LOOK_KEY}")==="glass")document.documentElement.dataset.look="glass"}catch(e){}`;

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
 * Visual style, independent of light/dark: "ledger" (the default paper and
 * graphite) or "glass" (frosted cards over a soft colour field). Colours and
 * surfaces only; the planner never sees it.
 */
export type LookChoice = "ledger" | "glass";

export function readLook(): LookChoice {
  if (typeof document === "undefined") return "ledger";
  return document.documentElement.dataset.look === "glass" ? "glass" : "ledger";
}

export function writeLook(choice: LookChoice) {
  const root = document.documentElement;
  if (choice === "glass") root.dataset.look = "glass";
  else delete root.dataset.look;
  try {
    if (choice === "glass") localStorage.setItem(LOOK_KEY, "glass");
    else localStorage.removeItem(LOOK_KEY);
  } catch {
    // Storage can be blocked; the choice still holds for this page.
  }
}
