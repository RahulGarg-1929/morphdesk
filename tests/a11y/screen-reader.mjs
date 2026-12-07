/**
 * Screen-reader regressions, in a real browser, against Chrome's own
 * accessibility tree (read over CDP, the tree NVDA and JAWS consume), not
 * Playwright's re-implementation of it. Each check exists because an NVDA pass
 * on the live site found the defect:
 *
 *  1. Live region: after a morph NVDA said nothing. The region must be one DOM
 *     node that survives every morph, and its text must change in a later task
 *     than the morph's DOM update, after focus has moved (a focus change makes
 *     NVDA drop speech already queued).
 *  2. Separated text: KPI tiles and alert rows were read as "Transactions5001
 *     pending" and "BIN 52489125 min ago". Each label, value and note must be
 *     its own unit when Chrome flattens the content into one string.
 *  3. Row action names: "Investigatetx_02158". Must be "Investigate tx_02158".
 *  4. Gateway filter read as "Gateway Gateway combo box": the visible label
 *     text must not be exposed a second time beside the named control.
 *  5. The same class as 2, page-wide: in every console state and on /bench,
 *     no two text runs meet letter-to-letter or digit-to-digit with nothing
 *     between them. This found three more (chart legend, why-panel markers,
 *     benchmark hints) after the reported ones were fixed.
 *
 * Usage: node tests/a11y/screen-reader.mjs http://127.0.0.1:3123
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:3123";
const LIVE = "#mdk-live-region";

const browser = await chromium.launch();
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${ok ? "(" + detail + ")" : ""}` : ""}`);
  if (!ok) {
    failures++;
    if (detail) console.log(`      ${detail}`);
  }
};

async function open(viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, reducedMotion: "no-preference" });
  // Record when each view transition finishes, to check announcements wait for it.
  await context.addInitScript(() => {
    window.__vtDone = [];
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = (cb) => {
      const t = start(cb);
      const done = () => window.__vtDone.push(performance.now());
      t.finished.then(done, done);
      return t;
    };
  });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
  await page.waitForSelector("[data-testid=kpi-grid]", { timeout: 20_000 });
  await page.waitForTimeout(800);
  const cdp = await context.newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("Accessibility.enable");
  return { context, page, cdp };
}

/** Chrome's computed accessible node for each element matching `selector`. */
async function axNodes(cdp, selector) {
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
  const out = [];
  for (const nodeId of nodeIds) {
    const { nodes } = await cdp.send("Accessibility.getPartialAXTree", { nodeId, fetchRelatives: false });
    out.push(nodes[0]);
  }
  return out;
}

/**
 * The text a screen reader's browse mode builds from an element: Chrome's
 * text runs joined as they come, with a break only at an element that is in
 * the accessibility tree (paragraph, list item, button…). Ignored wrappers such
 * as plain spans and divs add nothing, which is how "Transactions" + "500" +
 * "1 pending" became "Transactions5001 pending". Checked against the NVDA
 * captures before the fix: this reproduces them exactly.
 */
async function browseText(cdp, selector) {
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const byBackend = new Map(nodes.map((n) => [n.backendDOMNodeId, n]));
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
  const out = [];
  for (const nodeId of nodeIds) {
    const { node } = await cdp.send("DOM.describeNode", { nodeId });
    const walk = (n, top) => {
      if (!n) return "";
      const role = n.role?.value;
      if (role === "StaticText") return n.name?.value ?? "";
      if (role === "InlineTextBox") return "";
      const inner = (n.childIds ?? []).map((c) => walk(byId.get(c), false)).join("");
      return !top && !n.ignored && role !== "generic" ? `\n${inner}\n` : inner;
    };
    out.push(walk(byBackend.get(node.backendNodeId), true).split("\n").map((s) => s.trim()).filter(Boolean).join(" | "));
  }
  return out;
}


// ---------------------------------------------------------------- 1. live region
{
  const { context, page } = await open();
  await page.evaluate((sel) => {
    const region = document.querySelector(sel);
    const main = () => document.getElementById("morph-main");
    window.__region = region;
    window.__log = [];
    let batch = 0;
    new MutationObserver((records) => {
      batch++;
      for (const r of records) {
        const target = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        if (region && region.contains(target)) {
          window.__log.push({
            kind: "live",
            batch,
            t: performance.now(),
            text: region.textContent,
            focusOnHeading: !!document.activeElement?.matches?.("[data-stage-heading]"),
          });
        } else if (main()?.contains(target) || (r.type === "childList" && [...r.removedNodes].some((n) => n.id === "morph-main"))) {
          window.__log.push({ kind: "main", batch });
        }
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  }, LIVE);

  const before = await page.evaluate((sel) => {
    const r = document.querySelector(sel);
    return r ? { text: r.textContent, live: r.getAttribute("aria-live"), role: r.getAttribute("role") } : null;
  }, LIVE);
  check("live region is mounted before any morph", !!before && before.live === "polite" && before.role === "status",
    before ? `role=${before.role}, aria-live=${before.live}` : `no element matches ${LIVE}`);

  // The NVDA steps: type the task in the field and press Enter.
  await page.fill("#intent-input", "Investigate today's failed transactions");
  await page.press("#intent-input", "Enter");
  await page.waitForFunction(() => document.querySelector("[data-archetype]")?.getAttribute("data-archetype") !== "dashboard");
  await page.waitForTimeout(1500);

  const after = await page.evaluate((sel) => {
    const log = window.__log;
    const mainBatches = log.filter((l) => l.kind === "main").map((l) => l.batch);
    const live = log.filter((l) => l.kind === "live");
    const last = live.at(-1);
    return {
      same: window.__region === document.querySelector(sel) && !!window.__region?.isConnected,
      text: document.querySelector(sel)?.textContent ?? "",
      morphed: mainBatches.length > 0,
      firstMain: Math.min(...mainBatches),
      setBatch: last?.batch ?? -1,
      setBatchHasMain: mainBatches.includes(last?.batch),
      clearedFirst: live.some((l, i) => l.text === "" && i < live.length - 1),
      focusOnHeading: !!last?.focusOnHeading,
      spoken: live.filter((l) => l.text.trim()).length,
      afterTransition: window.__vtDone.length > 0 && (last?.t ?? 0) >= Math.max(...window.__vtDone),
    };
  }, LIVE);
  check("live region is the same DOM node after a morph", after.same);
  check("announcement text is set after the morph", after.morphed && after.text.trim().length > 0 && after.text !== before?.text,
    `"${after.text}"`);
  check(
    "announcement is set in a later tick than the morph's DOM update",
    after.setBatch > after.firstMain && !after.setBatchHasMain,
    `morph in observer batch ${after.firstMain}, text set in batch ${after.setBatch}${after.setBatchHasMain ? " together with the morph" : ""}`,
  );
  check("region is cleared before the new text is set", after.clearedFirst);
  check("text is set after focus has moved to the new step heading", after.focusOnHeading);
  check("text is set after the view transition has finished", after.afterTransition);
  // NVDA heard one change three times: one action must produce one announcement.
  check("one action, one announcement", after.spoken === 1, `${after.spoken} non-empty updates`);

  // Undo is a morph too, and it repeats nothing the viewer has heard: it must be announced the same way.
  await page.evaluate(() => (window.__log = []));
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.waitForTimeout(1500);
  const undo = await page.evaluate((sel) => ({
    same: window.__region === document.querySelector(sel),
    text: document.querySelector(sel)?.textContent ?? "",
  }), LIVE);
  check("undo is announced through the same node", undo.same && /restored/i.test(undo.text), `"${undo.text}"`);
  await context.close();
}

// The NVDA case: choose the task with its button, then press Enter on the
// words it put in the field. Nothing changes, so nothing may be announced as
// a change, and Undo must not gain a step that restores an identical screen.
{
  const { context, page } = await open();
  await page.getByRole("button", { name: "Investigate today's failed transactions", exact: true }).click();
  await page.waitForTimeout(1500);
  await page.evaluate((sel) => {
    const region = document.querySelector(sel);
    window.__texts = [];
    new MutationObserver(() => region.textContent.trim() && window.__texts.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
  }, LIVE);
  await page.press("#intent-input", "Enter");
  await page.waitForTimeout(1500);
  const texts = await page.evaluate(() => window.__texts);
  check("asking again for the current task is not announced as a change", texts.length === 1 && /^Already showing that/.test(texts[0]),
    texts.map((t) => `"${t}"`).join(", ") || "nothing announced");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.waitForTimeout(1200);
  const arch = await page.getAttribute("[data-archetype]", "data-archetype");
  check("…and one Undo still returns to the previous layout", arch === "dashboard", `now ${arch}`);
  await context.close();
}

// ---------------------------------------------------------------- 2. separated text
{
  const { context, page, cdp } = await open();
  // Expected units come from the DOM, so the test does not hard-code data.
  const tileUnits = await page.$$eval("[data-testid=kpi-grid] > *", (els) =>
    els.map((el) =>
      [...el.querySelectorAll("p")].map((p) => {
        const c = p.cloneNode(true);
        c.querySelectorAll("[aria-hidden=true]").forEach((h) => h.remove());
        return c.textContent.trim();
      }),
    ),
  );
  const tiles = await browseText(cdp, "[data-testid=kpi-grid] > *");
  const tileBad = tiles.filter((t, i) => t !== tileUnits[i]?.join(" | ") || tileUnits[i].length < 3);
  check(
    `KPI tiles read as separate label | value | note (${tiles.length} tiles)`,
    tiles.length === 4 && tileBad.length === 0,
    tileBad.length ? `read as: ${tileBad.map((n) => JSON.stringify(n)).join(", ")}` : tiles.join(" ; "),
  );

  const alerts = await browseText(cdp, "[data-morph-host=alerts-feed] li");
  const times = await page.$$eval("[data-morph-host=alerts-feed] li", (els) => els.map((el) => el.lastElementChild?.textContent.trim() ?? ""));
  // Severity then a space, and the time as its own unit, never glued to the title ("52489125 min ago").
  const alertBad = alerts.filter((t, i) => !/^(critical|warning|info) \S/.test(t) || !t.endsWith(` | ${times[i]}`));
  check(
    `alert rows read as "severity title | time" (${alerts.length} rows)`,
    alerts.length > 0 && alertBad.length === 0,
    alertBad.length ? `read as: ${alertBad.slice(0, 3).map((n) => JSON.stringify(n)).join(", ")}` : alerts[0],
  );
  await context.close();
}

// ---------------------------------------------------------------- 3 and 4. names
{
  const { context, page, cdp } = await open();
  await page.getByRole("button", { name: "Investigate today's failed transactions", exact: true }).click();
  await page.waitForTimeout(1200);

  const rowNodes = await axNodes(cdp, "[data-morph-host=failed-tx-table] tbody button");
  const rowNames = rowNodes.map((n) => n.name?.value ?? "");
  const rowBad = rowNames.filter((n) => !/^Investigate tx_\w+$/.test(n));
  check(`row actions are named "Investigate tx_…" (${rowNames.length} rows)`, rowNames.length > 0 && rowBad.length === 0,
    rowBad.length ? `got ${rowBad.slice(0, 3).map((n) => JSON.stringify(n)).join(", ")}` : rowNames[0]);
  const toggles = rowNodes.filter((n) => n.role?.value !== "button" || n.properties?.some((p) => p.name === "pressed"));
  check("row actions are plain buttons, not toggle buttons", toggles.length === 0, toggles.length ? `${toggles.length} expose a pressed state` : "");
  await page.locator("[data-morph-host=failed-tx-table] tbody button").first().click();
  await page.waitForTimeout(300);
  const current = (await axNodes(cdp, "[data-morph-host=failed-tx-table] tbody button[aria-current=true]")).length;
  check("the open row, and only it, is marked current", current === 1, `${current} marked`);

  const [select] = await axNodes(cdp, "#failed-gateway");
  const [label] = await axNodes(cdp, "label[for=failed-gateway]");
  check("gateway filter is named once", select?.name?.value === "Gateway" && !!label?.ignored,
    `select "${select?.name?.value}", visible label ${label?.ignored ? "hidden from the tree" : "also exposed as text"}`);

  await page.getByRole("button", { name: "Respond to a dispute", exact: true }).click().catch(async () => {
    await page.fill("#intent-input", "Respond to a dispute");
    await page.press("#intent-input", "Enter");
  });
  await page.waitForTimeout(1200);
  const disputeNames = (await axNodes(cdp, "[data-morph-host=disputes-queue] tbody button, [data-morph-host] tbody button"))
    .map((n) => n.name?.value ?? "")
    .filter((n) => n.startsWith("Respond"));
  const disputeBad = disputeNames.filter((n) => !/^Respond to dp_\w+$/.test(n));
  check(`dispute row actions are named "Respond to dp_…" (${disputeNames.length} rows)`, disputeNames.length > 0 && disputeBad.length === 0,
    disputeBad.length ? `got ${disputeBad.slice(0, 3).map((n) => JSON.stringify(n)).join(", ")}` : disputeNames[0]);
  await context.close();
}

// ---------------------------------------------------------------- 5. page-wide glued runs
{
  const chip = (name) => async (page) => {
    const more = page.getByText(/^Or start from a common task/);
    if (await more.isVisible().catch(() => false)) await more.click();
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(1000);
  };
  // `steps`: open the first row (so detail panels have content), then scan
  // every step of the task, because only the open step is on screen.
  const STATES = [
    { name: "dashboard" },
    { name: "investigate, every step", steps: true, act: chip("Investigate today's failed transactions") },
    { name: "dispute, every step", steps: true, act: chip("Respond to a dispute") },
    { name: "reconcile, every step", steps: true, act: chip("Reconcile settlements") },
    { name: "triage, every step", steps: true, act: chip("What is on fire?") },
    {
      name: "why + simulate panels",
      act: async (page) => {
        await chip("Investigate today's failed transactions")(page);
        await page.getByRole("button", { name: "Why this layout?" }).click();
        await page.getByRole("button", { name: /^Simulat/ }).click();
      },
    },
    { name: "tour", act: async (page) => page.getByRole("button", { name: "60-second tour" }).click() },
    { name: "phone", viewport: { width: 390, height: 844 }, act: chip("Investigate today's failed transactions") },
    { name: "claims overview", path: "/claims" },
    { name: "claims triage, every step", path: "/claims", steps: true, act: chip("Triage a new claim") },
    { name: "claims triage, phone", path: "/claims", viewport: { width: 390, height: 844 }, act: chip("Triage a new claim") },
    { name: "/bench", path: "/bench" },
    { name: "/baseline", path: "/baseline" },
  ];

  async function gluedRuns(cdp) {
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    const byId = new Map(nodes.map((n) => [n.nodeId, n]));
    const runs = [];
    const walk = (n) => {
      if (!n) return;
      const role = n.role?.value;
      if (role === "StaticText") return void runs.push(n.name?.value ?? "");
      // An image is read by its label alone (chart axis ticks are inside one).
      if (role === "InlineTextBox" || role === "image") return;
      const boundary = !n.ignored && role !== "generic";
      if (boundary) runs.push(null);
      for (const c of n.childIds ?? []) walk(byId.get(c));
      if (boundary) runs.push(null);
    };
    walk(nodes[0]);
    const bad = [];
    for (let i = 1; i < runs.length; i++) {
      const [a, b] = [runs[i - 1], runs[i]];
      if (a && b && /[\p{L}\p{N}%₹)]$/u.test(a) && /^[\p{L}\p{N}₹(]/u.test(b)) bad.push(`${JSON.stringify(a.slice(-25))} + ${JSON.stringify(b.slice(0, 25))}`);
    }
    return { bad, runs: runs.filter(Boolean).length };
  }

  for (const s of STATES) {
    const context = await browser.newContext({ viewport: s.viewport ?? { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(BASE + (s.path ?? "/"), { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    if (s.act) await s.act(page);
    await page.waitForTimeout(500);
    const cdp = await context.newCDPSession(page);
    await cdp.send("Accessibility.enable");
    const bad = new Set();
    let runs = 0;
    let views = 1;
    if (s.steps) {
      const row = page.locator("#morph-main tbody button").first();
      if (await row.count()) await row.click();
      const tabs = await page.getByRole("tab").all();
      views = Math.max(1, tabs.length);
      for (let i = 0; i < views; i++) {
        if (tabs[i]) await tabs[i].click();
        await page.waitForTimeout(300);
        const r = await gluedRuns(cdp);
        r.bad.forEach((x) => bad.add(x));
        runs += r.runs;
      }
    } else {
      const r = await gluedRuns(cdp);
      r.bad.forEach((x) => bad.add(x));
      runs = r.runs;
    }
    check(`no glued text runs: ${s.name}`, bad.size === 0, bad.size ? [...bad].slice(0, 4).join("; ") : `${views} view${views > 1 ? "s" : ""}, ${runs} runs`);
    await context.close();
  }
}

await browser.close();
console.log(failures === 0 ? "PASS  screen-reader regressions" : `FAIL  screen-reader regressions (${failures})`);
process.exit(failures === 0 ? 0 : 1);
