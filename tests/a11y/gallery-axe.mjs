/**
 * Real-browser accessibility scan of the component gallery.
 *
 * Runs axe-core against every density, plus raised contrast and dark mode, and
 * fails on any violation. Colour-contrast rules only produce meaningful results
 * in a real browser, so this is deliberately not a jsdom test.
 *
 * Usage: npm run build && npm run start -- -p 3123, then
 *        node tests/a11y/gallery-axe.mjs http://localhost:3123
 */
import { createRequire } from "node:module";

// Resolved through require so a globally installed Playwright also works.
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE_PATH = require.resolve("axe-core/axe.min.js");
const BASE = process.argv[2] ?? "http://localhost:3123";

/** Header tools fold into "More tools" on a phone; open it first when it is there. */
async function openTool(page, name) {
  const more = page.getByRole("button", { name: "More tools" });
  if (await more.isVisible().catch(() => false)) await more.click();
  await page.getByRole("button", { name }).click();
}

/** Console states worth scanning: each is a structurally different layout. */
const CONSOLE_CASES = [
  { name: "console · overview (dashboard)", chip: "Show me everything", viewport: { width: 1440, height: 900 }, dark: false },
  { name: "console · investigate (split)", chip: "Investigate today's failed transactions", viewport: { width: 1440, height: 900 }, dark: false },
  { name: "console · investigate (dark)", chip: "Investigate today's failed transactions", viewport: { width: 1440, height: 900 }, dark: true },
  { name: "console · phone (focus flow)", chip: "Investigate today's failed transactions", viewport: { width: 390, height: 844 }, dark: false },
  { name: "console · dispute", chip: "Respond to a dispute", viewport: { width: 1280, height: 900 }, dark: false },
  // Simulate panel open + a pending layout suggestion (T10), light and dark.
  { name: "console · simulate + suggestion", chip: "Investigate today's failed transactions", viewport: { width: 1440, height: 900 }, dark: false, simulateWidth: "390" },
  // 60-second tour open (T16).
  { name: "console · tour", chip: "Investigate today's failed transactions", viewport: { width: 1440, height: 900 }, dark: false, openTour: true },
  { name: "console · tour (dark, phone)", chip: "Investigate today's failed transactions", viewport: { width: 390, height: 844 }, dark: true, openTour: true },
  // Why panel (T13) and drawer reasons with "Show it" buttons (U2) open.
  { name: "console · why panel + drawer", chip: "Investigate today's failed transactions", viewport: { width: 1440, height: 900 }, dark: false, openWhy: true },
  { name: "console · why panel + drawer (dark)", chip: "Investigate today's failed transactions", viewport: { width: 1440, height: 900 }, dark: true, openWhy: true },
  { name: "console · simulate + suggestion (dark)", chip: "Investigate today's failed transactions", viewport: { width: 1440, height: 900 }, dark: true, simulateWidth: "390" },
  // Second domain (claims intake), same console.
  { name: "claims · overview (dashboard)", path: "/claims", chip: "Show me the claims queue", viewport: { width: 1440, height: 900 }, dark: false },
  { name: "claims · triage (split), claim open", path: "/claims", chip: "Triage a new claim", viewport: { width: 1440, height: 900 }, dark: false, openRow: true },
  { name: "claims · triage (dark), claim open", path: "/claims", chip: "Triage a new claim", viewport: { width: 1440, height: 900 }, dark: true, openRow: true },
  { name: "claims · phone (focus flow)", path: "/claims", chip: "Triage a new claim", viewport: { width: 390, height: 844 }, dark: false },
  { name: "claims · why panel + drawer", path: "/claims", chip: "Triage a new claim", viewport: { width: 1440, height: 900 }, dark: false, openWhy: true },
];

const CASES = [
  { name: "compact / light", density: "compact", contrast: false, dark: false },
  { name: "comfortable / light", density: "comfortable", contrast: false, dark: false },
  { name: "spacious / light", density: "spacious", contrast: false, dark: false },
  { name: "comfortable / raised contrast", density: "comfortable", contrast: true, dark: false },
  { name: "comfortable / dark", density: "comfortable", contrast: false, dark: true },
];

const browser = await chromium.launch();
let failures = 0;

for (const testCase of CASES) {
  const context = await browser.newContext({
    colorScheme: testCase.dark ? "dark" : "light",
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/gallery`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-ready="true"]', { timeout: 20_000 });

  // Drive the gallery's own controls rather than forcing attributes, so the
  // scan sees the same DOM a user would.
  await page.getByRole("button", { name: testCase.density, exact: true }).click();
  if (testCase.contrast) await page.getByRole("button", { name: /Raised contrast/ }).click();
  await page.waitForTimeout(200);

  await page.addScriptTag({ path: AXE_PATH });
  const results = await page.evaluate(async () =>
    // @ts-expect-error axe is injected above
    await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
    }),
  );

  const violations = results.violations.filter((v) => v.impact !== "minor" || v.id === "color-contrast");
  if (violations.length === 0) {
    console.log(`PASS  ${testCase.name}  (${results.passes.length} checks passed)`);
  } else {
    failures += violations.length;
    console.log(`FAIL  ${testCase.name}`);
    for (const v of violations) {
      console.log(`      [${v.impact}] ${v.id}: ${v.help}`);
      for (const node of v.nodes.slice(0, 3)) {
        console.log(`        ${node.target.join(" ")}`);
        if (node.failureSummary) console.log(`        ${node.failureSummary.replace(/\n/g, " ")}`);
      }
    }
  }

  await page.screenshot({ path: `tests/a11y/shot-${testCase.density}${testCase.contrast ? "-hc" : ""}${testCase.dark ? "-dark" : ""}.png`, fullPage: false });
  await context.close();
}

// --- Console: the real product surface, one scan per archetype.
// WCAG 1.4.10 Reflow: no page-level horizontal scroll at 320 CSS px. A
// visually-hidden span escaping a table scroller once broke this on every page.
for (const path of ["/", "/claims", "/baseline", "/gallery", "/bench"]) {
  const context = await browser.newContext({ viewport: { width: 320, height: 720 } });
  const page = await context.newPage();
  await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) {
    failures += 1;
    console.log(`FAIL  reflow 320px ${path}  (${overflow}px horizontal scroll)`);
  } else {
    console.log(`PASS  reflow 320px ${path}  (no horizontal scroll)`);
  }
  await context.close();
}

// Static pages: the benchmark report and the baseline it compares against.
for (const [path, dark] of [["/bench", false], ["/bench", true], ["/baseline", false]]) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: dark ? "dark" : "light" });
  const page = await context.newPage();
  await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  await page.addScriptTag({ path: AXE_PATH });
  const results = await page.evaluate(async () =>
    // @ts-expect-error axe is injected above
    await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] } }),
  );
  const violations = results.violations.filter((v) => v.impact !== "minor" || v.id === "color-contrast");
  const name = `page ${path}${dark ? " (dark)" : ""}`;
  if (violations.length === 0) console.log(`PASS  ${name}  (${results.passes.length} checks passed)`);
  else {
    failures += violations.length;
    console.log(`FAIL  ${name}`);
    for (const v of violations) console.log(`      [${v.impact}] ${v.id}: ${v.help}
        ${v.nodes[0]?.target.join(" ")}`);
  }
  await context.close();
}

for (const testCase of CONSOLE_CASES) {
  const context = await browser.newContext({
    colorScheme: testCase.dark ? "dark" : "light",
    viewport: testCase.viewport,
  });
  const page = await context.newPage();
  await page.goto(BASE + (testCase.path ?? ""), { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
  await page.waitForTimeout(1200);
  // Narrow layouts fold the scenario chips behind a disclosure.
  const more = page.getByText(/^Or start from a common task/);
  if (await more.isVisible().catch(() => false)) await more.click();
  await page.getByRole("button", { name: testCase.chip, exact: true }).click();
  await page.waitForTimeout(700);
  if (testCase.openRow) {
    // Open the oldest claim, then scan the step that shows its decision.
    await page.locator("#morph-main tbody button").first().click();
    await page.getByRole("tab").last().click();
    await page.waitForTimeout(300);
  }
  if (testCase.openTour) {
    await openTool(page, "60-second tour");
    await page.waitForSelector("#tour-panel");
  }
  if (testCase.openWhy) {
    await openTool(page, "Why this layout?");
    await page.getByRole("button", { name: "Why not?" }).click();
    await page.locator("#why-panel details summary").click();
    await page.waitForSelector("#why-panel pre");
  }
  if (testCase.simulateWidth) {
    await openTool(page, "Simulate device");
    await page.selectOption("#sim-width", testCase.simulateWidth);
    await page.waitForSelector("[data-proposal]", { timeout: 5_000 });
  }

  await page.addScriptTag({ path: AXE_PATH });
  const results = await page.evaluate(async () =>
    // @ts-expect-error axe is injected above
    await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
    }),
  );
  const violations = results.violations.filter((v) => v.impact !== "minor" || v.id === "color-contrast");
  const archetype = await page.getAttribute("[data-archetype]", "data-archetype");
  if (violations.length === 0) {
    console.log(`PASS  ${testCase.name}  [${archetype}]  (${results.passes.length} checks passed)`);
  } else {
    failures += violations.length;
    console.log(`FAIL  ${testCase.name}  [${archetype}]`);
    for (const v of violations) {
      console.log(`      [${v.impact}] ${v.id}: ${v.help}`);
      for (const node of v.nodes.slice(0, 3)) {
        console.log(`        ${node.target.join(" ")}`);
        if (node.failureSummary) console.log(`        ${node.failureSummary.replace(/\n/g, " ")}`);
      }
    }
  }
  await context.close();
}

await browser.close();
console.log(failures === 0 ? "\nAll accessibility scans passed." : `\n${failures} violation group(s).`);
process.exit(failures === 0 ? 0 : 1);
