/**
 * Benchmark: baseline (fixed dashboard) vs MorphDesk, one task, three device
 * profiles, keyboard and pointer. Writes bench/results.json, shown at /bench.
 *
 *   npm run bench              build, start a clean server, run, write results
 *   node bench/run.mjs <url>   run against a server that is already up
 *
 * These are SIMULATED PROXY METRICS from a scripted browser, not a user study.
 * They measure how much interface stands between a person and one action; they
 * do not measure whether real people are faster or happier.
 *
 * Task: "retry one failed transaction" — select a failed transaction, then
 * press "Retry payment". MorphDesk is charged for stating the intent (one
 * scenario chip) and for moving to the Resolution step; nothing is free.
 */
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { startServer } from "../scripts/server.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE_PATH = require.resolve("axe-core/axe.min.js");

export const PROFILES = [
  { id: "desktop", label: "Desktop, 1440×900", viewport: { width: 1440, height: 900 }, touch: false },
  { id: "phone", label: "Phone, 390×844, touch", viewport: { width: 390, height: 844 }, touch: true },
  {
    id: "reflow",
    label: "320 CSS px wide (same layout width as 400% zoom at 1280 px, WCAG 1.4.10)",
    viewport: { width: 320, height: 720 },
    touch: false,
  },
];

const INTERACTIVE = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/** Each step names what to activate. `alt` is tried when the first is absent. */
const VARIANTS = {
  baseline: {
    label: "Baseline: fixed dashboard",
    path: "/baseline",
    steps: [
      { what: "select a failed transaction", find: (p) => p.locator('[data-morph-host="failed-tx-table"]').getByRole("button", { name: /^Investigate/ }).first() },
      { what: "retry", find: (p) => p.getByRole("button", { name: "Retry payment" }), decision: true },
    ],
  },
  morphdesk: {
    label: "MorphDesk",
    path: "/",
    steps: [
      // On narrow screens the scenario chips are folded away; opening them is a counted step.
      { what: "open common tasks", find: (p) => p.getByText(/^Or start from a common task/), optional: true },
      { what: "state the intent", find: (p) => p.getByRole("button", { name: "Investigate today's failed transactions", exact: true }) },
      { what: "select a failed transaction", find: (p) => p.locator('[data-morph-host="failed-tx-table"]').getByRole("button", { name: /^Investigate/ }).first() },
      {
        what: "go to the Resolution step",
        find: (p) => p.getByRole("navigation", { name: "Task steps" }).getByRole(/** tabs or buttons */ "tab", { name: /Resolution$/ }),
        alt: (p) => p.getByRole("navigation", { name: "Task steps" }).getByRole("button", { name: /Resolution$/ }),
        repeat: (p) => p.getByRole("navigation", { name: "Task steps" }).getByRole("button", { name: "Next" }),
        until: (p) => p.getByRole("button", { name: "Retry payment" }),
        optional: true,
      },
      { what: "retry", find: (p) => p.getByRole("button", { name: "Retry payment" }), decision: true },
    ],
  },
};

const settle = (page) => page.waitForTimeout(450);

/** Page-level horizontal scroll right now, in CSS px (WCAG 1.4.10 wants 0 at 320 px). */
const overflowNow = (page) =>
  page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));

async function visible(locator) {
  return (await locator.count()) > 0 && (await locator.first().isVisible());
}

/**
 * Fewest focus moves to reach `locator`: Tab forward or Shift+Tab back,
 * whichever is shorter, as a keyboard user would choose. Both directions are
 * tried from the same starting point, then the shorter one is replayed.
 */
async function tabTo(page, locator) {
  const handle = await locator.first().elementHandle();
  const hasFocus = () => handle.evaluate((el) => el === document.activeElement || el.contains(document.activeElement));
  if (await hasFocus()) return 0;
  const count = async (key) => {
    for (let n = 1; n <= 400; n++) {
      await page.keyboard.press(key);
      // The first key press of a visit tells MorphDesk a keyboard is in use, and
      // the layout it then applies (larger targets, Undo enabled) lands a moment
      // later. Let it land before counting on, or the count races the page.
      if (n === 1) await settle(page);
      if (await hasFocus()) return n;
    }
    return Infinity;
  };
  const undo = async (key, n) => {
    for (let k = 0; k < n; k++) await page.keyboard.press(key);
  };
  const forward = await count("Tab");
  if (forward === Infinity) throw new Error("target never received focus");
  await undo("Shift+Tab", forward);
  const backward = forward > 1 ? await count("Shift+Tab") : Infinity;
  if (backward < forward) return backward; // focus is already on the target
  if (backward !== Infinity) await undo("Tab", backward);
  await undo("Tab", forward);
  return forward;
}

async function activate(page, locator, mode) {
  if (mode === "keyboard") {
    const tabs = await tabTo(page, locator);
    await page.keyboard.press("Enter");
    await settle(page);
    return tabs;
  }
  await locator.first().click();
  await settle(page);
  return 0;
}

/**
 * What a screen reader user meets before the action, read from Chrome's own
 * accessibility tree over CDP (the tree NVDA and JAWS consume), at the moment
 * of acting, starting from the top of the page.
 *
 *  - readingStops: browse-mode lines before Retry, i.e. Down-arrow presses
 *    when reading the page from the top. Lines are built exactly as in
 *    tests/a11y/screen-reader.mjs (checked there against real NVDA captures):
 *    text runs join until an element that is in the tree (paragraph, cell,
 *    button…) starts a new one. Generic wrappers add nothing.
 *  - headingsBefore: headings before Retry, i.e. H presses for a user who
 *    skims by heading, which is how many screen-reader users read a page.
 *
 * MorphDesk is charged for its whole header and task controls: counting starts
 * at the top of the page, not at the step heading where focus actually lands.
 */
async function measureScreenReaderPath(page, target) {
  await target.first().evaluate((el) => el.setAttribute("data-bench-target", ""));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("Accessibility.enable");
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: "[data-bench-target]" });
  const { node } = await cdp.send("DOM.describeNode", { nodeId });
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  await cdp.detach();
  await target.first().evaluate((el) => el.removeAttribute("data-bench-target"));

  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const TARGET = "\u0000";
  let headingsBefore = 0;
  let reached = false;
  const walk = (n) => {
    if (!n || reached) return "";
    if (n.backendDOMNodeId === node.backendNodeId) {
      reached = true;
      return `\n${TARGET}\n`;
    }
    const role = n.role?.value;
    if (role === "StaticText") return n.ignored ? "" : (n.name?.value ?? "");
    if (role === "InlineTextBox") return "";
    // An image is read by its label alone (the chart's axis ticks are inside one).
    if (role === "image") return n.ignored ? "" : `\n${n.name?.value ?? ""}\n`;
    if (role === "heading" && !n.ignored) headingsBefore++;
    const inner = (n.childIds ?? []).map((c) => walk(byId.get(c))).join("");
    return !n.ignored && role !== "generic" && role !== "RootWebArea" ? `\n${inner}\n` : inner;
  };
  const text = walk(nodes.find((n) => !n.parentId));
  if (!reached) throw new Error("Retry not found in the accessibility tree");
  const lines = text.split("\n").map((s) => s.trim()).filter(Boolean);
  return { readingStops: lines.indexOf(TARGET), headingsBefore };
}

async function measureDecisionPoint(page, target) {
  const dom = await page.evaluate((selector) => {
    const els = [...document.querySelectorAll(selector)].filter((el) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && !el.closest("[hidden], .mdk-visually-hidden");
    });
    const sizes = els
      .filter((el) => !el.classList.contains("mdk-skip-link"))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return Math.min(r.width, r.height);
      });
    return {
      interactive: els.length,
      smallestTargetPx: sizes.length ? Math.round(Math.min(...sizes)) : null,
      targetsUnder24: sizes.filter((s) => s < 24).length,
      horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
    };
  }, INTERACTIVE);
  const sr = await measureScreenReaderPath(page, target);
  const box = await target.first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top + window.scrollY) };
  });
  await page.addScriptTag({ path: AXE_PATH });
  const axe = await page.evaluate(async () =>
    // @ts-expect-error injected
    (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } })).violations.filter((v) => v.impact !== "minor"),
  );
  return { ...dom, ...sr, actionTopPx: box.top, axeViolations: axe.length, axeRules: axe.map((v) => v.id) };
}

async function runOne(browser, base, profile, variantId, mode) {
  const variant = VARIANTS[variantId];
  const context = await browser.newContext({ viewport: profile.viewport, hasTouch: profile.touch, isMobile: profile.touch });
  const page = await context.newPage();
  await page.goto(base + variant.path);
  await page.locator('[data-morph-host="failed-tx-table"]').getByRole("button", { name: /^Investigate/ }).first().waitFor({ timeout: 20_000 })
    .catch(async () => {
      // MorphDesk's overview might not show the table until the intent is stated; that is fine.
    });
  await page.waitForTimeout(800);

  let tabs = 0;
  let activations = 0;
  // Worst horizontal scroll seen anywhere on the path, not only at the end.
  let maxOverflow = await overflowNow(page);
  let decision = null;
  const trail = [];
  for (const step of variant.steps) {
    let target = step.find(page);
    if (step.alt && !(await visible(target))) target = step.alt(page);
    if (step.repeat && !(await visible(target))) {
      // Guided flow: press Next until the action appears.
      for (let i = 0; i < 8 && !(await visible(step.until(page))); i++) {
        const t = await activate(page, step.repeat(page), mode);
        maxOverflow = Math.max(maxOverflow, await overflowNow(page));
        tabs += t;
        activations++;
        trail.push(mode === "keyboard" ? `Next (${t})` : "Next");
      }
      continue;
    }
    if (!(await visible(target))) {
      if (step.optional) continue;
      // Not on screen: scroll it into view is allowed for pointer users only.
      if ((await target.count()) === 0) throw new Error(`${variantId}/${profile.id}: "${step.what}" not found`);
    }
    if (step.decision) decision = await measureDecisionPoint(page, target);
    const t = await activate(page, target, mode);
    maxOverflow = Math.max(maxOverflow, await overflowNow(page));
    tabs += t;
    activations++;
    trail.push(mode === "keyboard" ? `${step.what} (${t})` : step.what);
  }
  const done = (await page.getByText("Retried payment").count()) > 0;
  await context.close();
  return { profile: profile.id, variant: variantId, mode, tabs: mode === "keyboard" ? tabs : null, activations, completed: done, trail, ...decision, horizontalOverflowPx: maxOverflow };
}

async function main() {
  let base = process.argv[2];
  let server = null;
  if (!base) {
    console.log("Building…");
    execSync("npm run build", { stdio: "ignore" });
    server = await startServer();
    if (!server.up) throw new Error("server did not start");
    base = server.url;
  }
  const browser = await chromium.launch();
  const results = [];
  try {
    for (const profile of PROFILES) {
      for (const mode of ["keyboard", "pointer"]) {
        for (const variant of Object.keys(VARIANTS)) {
          const r = await runOne(browser, base, profile, variant, mode);
          results.push(r);
          console.log(
            `${profile.id.padEnd(8)} ${mode.padEnd(8)} ${variant.padEnd(10)} ` +
              `${r.completed ? "done" : "FAILED"}  moves=${r.tabs ?? "-"} acts=${r.activations} interactive=${r.interactive} ` +
              `minTarget=${r.smallestTargetPx}px <24px=${r.targetsUnder24} hScroll=${r.horizontalOverflowPx}px actionAt=${r.actionTopPx}px srLines=${r.readingStops} srHeadings=${r.headingsBefore} axe=${r.axeViolations}` +
              (mode === "keyboard" ? `
         ${r.trail.join(" → ")}` : ""),
          );
        }
      }
    }
  } finally {
    await browser.close();
    server?.stop();
  }

  let commit = "unknown";
  try {
    commit = execSync("git rev-parse --short HEAD").toString().trim();
  } catch {}
  const out = {
    generatedAt: new Date().toISOString(),
    commit,
    task: "Retry one failed transaction",
    disclaimer: "Simulated proxy metrics from a scripted Chromium session. Not a user study.",
    profiles: PROFILES.map(({ id, label }) => ({ id, label })),
    variants: Object.fromEntries(Object.entries(VARIANTS).map(([id, v]) => [id, { label: v.label, path: v.path }])),
    results,
  };
  writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
  console.log(`\nWrote bench/results.json (${results.length} runs, commit ${commit}).`);
  if (results.some((r) => !r.completed)) process.exitCode = 1;
}

await main();
