/**
 * Light / dark choice. "system" follows the OS (prefers-color-scheme); a choice
 * sets data-theme on <html>, which globals.css reads. Kept in localStorage,
 * on this device only. THEME_SCRIPT runs before first paint so a chosen theme
 * never flashes the other one.
 */
export type ThemeChoice = "system" | "light" | "dark";

const KEY = "morphdesk-theme";

export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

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
