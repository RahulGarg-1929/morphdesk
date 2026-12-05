"use client";

/**
 * The one place the page speaks to a screen reader.
 *
 * Found by an NVDA pass: a region that lived inside the morphing shell and
 * changed text in the same commit as the new layout was never read. Screen
 * readers only announce a change to a live region they already know about,
 * and the focus move that follows a morph makes NVDA drop speech queued in the
 * same moment. So:
 *   - the region is rendered once, in the root layout, outside anything a
 *     morph replaces, and React never renders text into it (no children), so
 *     it is the same DOM node for the life of the page;
 *   - `announce` clears it at once and sets the new text in a later task,
 *     after the morph has finished (view transition included) and focus has
 *     moved;
 *   - announcements that arrive before the first is spoken are joined into
 *     one, so a quick second change cannot silently replace the first.
 * tests/a11y/screen-reader.mjs checks all of this in a real browser.
 */
export const LIVE_REGION_ID = "mdk-live-region";

/** A short pause after the morph has settled, so the text lands after the focus move too. */
const SET_DELAY_MS = 250;

export function LiveRegion() {
  return <p id={LIVE_REGION_ID} role="status" aria-live="polite" aria-atomic="true" className="mdk-visually-hidden" />;
}

let queued: string[] = [];
let generation = 0;

export function announce(text: string, after: Promise<void> = Promise.resolve()) {
  const region = typeof document === "undefined" ? null : document.getElementById(LIVE_REGION_ID);
  if (!region) return;
  if (queued.at(-1) !== text) queued.push(text);
  const mine = ++generation;
  // Clear first, so the same sentence twice in a row is still a change.
  region.textContent = "";
  void after.then(() =>
    setTimeout(() => {
      if (mine !== generation) return; // a later call will speak, including this text
      region.textContent = queued.join(" ");
      queued = [];
    }, SET_DELAY_MS),
  );
}
