/**
 * Keyboard walkthrough of every archetype (T15), in a real browser.
 *
 * Tabs through the whole page until focus comes back to where it started and
 * checks, at every stop:
 *   - a focus indicator is actually drawn (outline or box-shadow), WCAG 2.4.7
 *   - the focused element is not hidden behind anything or off screen, WCAG 2.4.11
 *   - it has an accessible name (text, aria-label or labelledby)
 * and that the cycle closes (no keyboard trap, WCAG 2.1.2).
 *
 * Widths stand in for browser zoom: 640 px and 427 px are what a 1280 px
 * window lays out at 200% and 300% zoom.
 *
 * Usage: node tests/a11y/keyboard.mjs http://127.0.0.1:3123
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:3123";

const CASES = [
  { name: "dashboard, desktop", chip: "Show me everything", viewport: { width: 1440, height: 900 }, expect: "dashboard" },
  { name: "split detail, desktop", chip: "Investigate today's failed transactions", viewport: { width: 1440, height: 900 }, expect: "split-detail" },
  { name: "focus flow, phone", chip: "Investigate today's failed transactions", viewport: { width: 390, height: 844 }, touch: true, expect: "focus-flow" },
  { name: "linear compact, phone", chip: "Show me everything", viewport: { width: 390, height: 844 }, touch: true, expect: "linear-compact" },
  { name: "dispute, 200% zoom (640 px)", chip: "Respond to a dispute", viewport: { width: 640, height: 450 } },
  { name: "focus flow, 300% zoom (427 px)", chip: "Investigate today's failed transactions", viewport: { width: 427, height: 300 } },
  { name: "split detail, forced colours", chip: "Investigate today's failed transactions", viewport: { width: 1280, height: 900 }, forcedColors: "active" },
  // Second domain, same console.
  { name: "claims overview, desktop", path: "/claims", chip: "Show me the claims queue", viewport: { width: 1440, height: 900 }, expect: "dashboard" },
  { name: "claims triage, desktop", path: "/claims", chip: "Triage a new claim", viewport: { width: 1440, height: 900 }, expect: "split-detail" },
  { name: "claims triage, phone", path: "/claims", chip: "Triage a new claim", viewport: { width: 390, height: 844 }, touch: true, expect: "focus-flow" },
];

const browser = await chromium.launch();
let failures = 0;

for (const c of CASES) {
  const context = await browser.newContext({
    viewport: c.viewport,
    hasTouch: !!c.touch,
    isMobile: !!c.touch,
    forcedColors: c.forcedColors ?? "none",
  });
  const page = await context.newPage();
  await page.goto(BASE + (c.path ?? ""), { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
  await page.waitForTimeout(1000);
  // Narrow layouts fold the scenario chips behind a disclosure.
  const more = page.getByText(/^Or start from a common task/);
  if (await more.isVisible().catch(() => false)) await more.click();
  await page.getByRole("button", { name: c.chip, exact: true }).click();
  await page.waitForTimeout(800);
  // Start from the top of the document, as a keyboard user arriving would.
  await page.evaluate(() => {
    (document.activeElement)?.blur?.();
    window.scrollTo(0, 0);
  });
  const archetype = await page.getAttribute("[data-archetype]", "data-archetype");

  const problems = [];
  const seen = [];
  let closed = false;
  for (let i = 0; i < 400; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== "none");
      const r = el.getBoundingClientRect();
      const cx = Math.min(window.innerWidth - 1, Math.max(0, r.left + r.width / 2));
      const cy = Math.min(window.innerHeight - 1, Math.max(0, r.top + Math.min(r.height / 2, 10)));
      const top = document.elementFromPoint(cx, cy);
      const onScreen = r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
      const covered = onScreen && top && !(el === top || el.contains(top) || top.contains(el));
      const labelled = el.getAttribute("aria-labelledby")?.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
      const label = el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent : "";
      const name = (el.getAttribute("aria-label") || labelled || label || el.textContent || el.getAttribute("title") || "").trim();
      const key = `${el.tagName}#${el.id}|${name.slice(0, 40)}|${Math.round(r.top + window.scrollY)}|${Math.round(r.left)}`;
      return { key, tag: el.tagName, name: name.slice(0, 50), ring, onScreen, covered: !!covered, coveredBy: covered ? `${top.tagName}.${(top.getAttribute("class") || "").slice(0, 40)}` : "" };
    });
    if (!stop) continue;
    if (seen.length > 0 && stop.key === seen[0]) {
      closed = true;
      break;
    }
    seen.push(stop.key);
    const where = `stop ${seen.length} ${stop.tag} "${stop.name}"`;
    if (!stop.ring) problems.push(`${where}: no visible focus indicator`);
    if (!stop.onScreen) problems.push(`${where}: focused but off screen`);
    if (stop.covered) problems.push(`${where}: hidden behind ${stop.coveredBy}`);
    if (!stop.name) problems.push(`${where}: no accessible name`);
  }
  if (!closed) problems.push(`focus did not cycle back within ${seen.length} stops (possible trap)`);
  if (c.expect && archetype !== c.expect) problems.push(`expected archetype ${c.expect}, got ${archetype}`);

  if (problems.length === 0) {
    console.log(`PASS  keyboard · ${c.name}  [${archetype}]  (${seen.length} stops, all with focus ring, name, on screen)`);
  } else {
    failures += problems.length;
    console.log(`FAIL  keyboard · ${c.name}  [${archetype}]  (${seen.length} stops)`);
    for (const p of problems.slice(0, 8)) console.log(`      ${p}`);
    if (problems.length > 8) console.log(`      …and ${problems.length - 8} more`);
  }
  await context.close();
}

// A confirm step replaces the button that was pressed. Focus must move to the
// confirm button and come back afterwards, not fall to the page body (found by
// a keyboard run of the claims decision step).
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/claims`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Triage a new claim", exact: true }).click();
  await page.waitForTimeout(800);
  await page.locator("#morph-main tbody button").first().click();
  await page.getByRole("tab").last().click();
  const focusedText = () => page.evaluate(() => (document.activeElement === document.body ? "<body>" : document.activeElement?.textContent ?? "").trim());
  await page.getByRole("button", { name: "Assign to an adjuster…" }).focus();
  await page.keyboard.press("Enter");
  const onConfirm = await focusedText();
  await page.keyboard.press("Enter");
  const after = await focusedText();
  const ok = onConfirm.startsWith("Confirm:") && after === "Assign to an adjuster…";
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  keyboard · claims decision confirm step keeps focus  (on confirm: "${onConfirm}", after: "${after}")`);
  await context.close();
}

// Same check on the payments Resolution step: focus must survive the
// "Mark resolved" confirm step (found by
// a keyboard run of the Resolution step, Dec 7). Enter, Enter must resolve.
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Investigate today's failed transactions", exact: true }).click();
  await page.waitForTimeout(800);
  await page.locator("#morph-main tbody button").first().click();
  await page.getByRole("tab").last().click();
  await page.waitForTimeout(300);
  const focusedText = () => page.evaluate(() => (document.activeElement === document.body ? "<body>" : document.activeElement?.textContent ?? "").trim());
  const results = [];
  for (const [answer, expectStatus] of [["Cancel", "No action taken yet."], ["Confirm: mark resolved", "Marked resolved for"]]) {
    await page.getByRole("button", { name: "Mark resolved…" }).focus();
    await page.keyboard.press("Enter");
    const onConfirm = await focusedText();
    if (answer === "Cancel") await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    const after = await focusedText();
    const status = (await page.locator('[data-morph-key="resolution-actions"] [aria-live]').textContent()) ?? "";
    results.push({ answer, ok: onConfirm === "Confirm: mark resolved" && after === "Mark resolved…" && status.startsWith(expectStatus), onConfirm, after });
  }
  const ok = results.every((r) => r.ok);
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  keyboard · "Mark resolved" confirm step keeps focus  (${results.map((r) => `${r.answer}: on confirm "${r.onConfirm}", after "${r.after}"`).join("; ")})`);
  await context.close();
}

// Asking to investigate opens the newest failure of the main pattern, so the
// later steps are filled the moment they are opened (Dec 8; before, three of
// four steps said "No transaction selected" until a row was chosen). Where a
// panel is still empty (here: brought back from the drawer on the overview),
// its "Open the latest …" button fills it, and focus moves to the panel
// heading instead of falling to <body> (the pressed button disappears).
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Investigate today's failed transactions", exact: true }).click();
  await page.waitForTimeout(800);
  const headingFocused = await page.evaluate(() => document.activeElement?.hasAttribute("data-stage-heading") ?? false);
  await page.getByRole("tab", { name: /Related events/ }).click();
  await page.waitForTimeout(500);
  const rowsOnArrival = await page.locator('[data-morph-key="related-events"] tbody tr').count();
  await page.getByRole("tab", { name: /Resolution/ }).click();
  await page.waitForTimeout(500);
  const retryOnArrival = await page.getByRole("button", { name: "Retry payment" }).count();

  await page.getByRole("button", { name: "Home" }).first().click();
  await page.waitForTimeout(800);
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Why not?" }).last().click();
  await page.getByRole("button", { name: /^Show Transaction detail/ }).click();
  await page.waitForTimeout(1000);
  await page.locator('[data-morph-key="tx-detail"]').getByRole("button", { name: /^Open the latest / }).focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  const focused = await page.evaluate(() => document.activeElement?.id ?? "");
  const ok = headingFocused && rowsOnArrival > 0 && retryOnArrival === 1 && focused === "tx-detail-title";
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  keyboard · investigation opens on the main pattern; an empty panel offers a way in and keeps focus  (focus on step heading: ${headingFocused}; ${rowsOnArrival} related rows and ${retryOnArrival} Retry on arrival; after "Open the latest", focus on "${focused}")`);
  await context.close();
}

// Phone header: "More tools" and the contract badge are disclosures. Escape
// closes each and puts focus back on the button that opened it.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
  await page.waitForTimeout(1000);
  const results = [];
  for (const [name, panel] of [["More tools", "#more-tools"], [/safety checks/, "#contract-panel"]]) {
    const button = page.getByRole("button", { name });
    await button.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    const opened = (await button.getAttribute("aria-expanded")) === "true" && (await page.locator(panel).isVisible());
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    const closed = (await button.getAttribute("aria-expanded")) === "false";
    const back = await button.evaluate((el) => el === document.activeElement);
    results.push({ name: String(name), ok: opened && closed && back });
  }
  const headerHeight = await page.evaluate(() => document.querySelector("header")?.getBoundingClientRect().height ?? 0);
  const ok = results.every((r) => r.ok) && headerHeight < 844 / 2;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  keyboard · phone header disclosures close on Escape and return focus  (${results.map((r) => `${r.name}: ${r.ok ? "ok" : "broken"}`).join("; ")}; header ${Math.round(headerHeight)} px of 844)`);
  await context.close();
}

await browser.close();
process.exit(failures === 0 ? 0 : 1);
