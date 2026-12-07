/**
 * Text contrast on the Glass look, measured against the real pixels behind it.
 *
 * axe cannot judge contrast over translucent, blurred surfaces (it reports
 * those as "incomplete", not as passes), so this check does what a person with
 * a colour picker would: render the page, hide all text, screenshot, and for
 * every visible run of text compare its colour with the lightest and darkest
 * background pixel behind it. The worse of the two must meet WCAG 1.4.3 AA
 * (4.5:1, or 3:1 for large text). Text covered by another element (a sticky
 * bar) or inside a closed disclosure is skipped: it is not what is seen.
 *
 * Usage: node tests/a11y/glass-contrast.mjs <base url>
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const sharp = require("sharp");
const BASE = process.argv[2] ?? "http://localhost:3123";

const lum = ([r, g, b]) => {
  const f = (c) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// Light, dark chosen in the app, and dark from the OS (no choice stored).
const THEMES = [
  { name: "light", theme: "light", scheme: "light" },
  { name: "dark", theme: "dark", scheme: "dark" },
  { name: "OS dark", theme: null, scheme: "dark" },
];
const DEVICES = [
  ["desktop", { viewport: { width: 1440, height: 900 } }],
  ["phone", { ...devices["Pixel 7"] }],
];
const TASKS = ["dashboard", "investigate"];

const browser = await chromium.launch();
let failures = 0;
for (const t of THEMES) {
  for (const [deviceName, opts] of DEVICES) {
    for (const task of TASKS) {
      const context = await browser.newContext({ ...opts, deviceScaleFactor: 1, colorScheme: t.scheme, reducedMotion: "reduce" });
      await context.addInitScript(
        `try{localStorage.removeItem('morphdesk-look');${t.theme ? `localStorage.setItem('morphdesk-theme','${t.theme}');` : ""}}catch(e){}`,
      );
      const page = await context.newPage();
      await page.goto(BASE, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
      await page.waitForTimeout(800);
      const look = await page.evaluate(() => document.documentElement.dataset.look);
      if (look !== "glass") {
        failures += 1;
        console.log(`FAIL  glass contrast · ${t.name} ${deviceName}: page is not in the Glass look (data-look=${look})`);
        await context.close();
        continue;
      }
      if (task === "investigate") {
        await page.locator("#intent-input").fill("Investigate today's failed transactions");
        await page.keyboard.press("Enter");
        await page.waitForTimeout(1200);
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      const runs = await page.evaluate(() => {
        const out = [];
        const seen = new Set();
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          const el = node.parentElement;
          if (!el || !node.textContent.trim() || seen.has(el)) continue;
          seen.add(el);
          if (el.closest('svg,[aria-hidden="true"],.mdk-visually-hidden,.mdk-vh-narrow')) continue;
          const cs = getComputedStyle(el);
          if (cs.visibility === "hidden") continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const r = range.getBoundingClientRect();
          if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right > innerWidth) continue;
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (!top || !(el === top || el.contains(top) || top.contains(el))) continue;
          const c = cs.color.match(/[\d.]+/g).map(Number);
          if ((c[3] ?? 1) < 1) continue;
          out.push({ text: node.textContent.trim().slice(0, 40), color: c.slice(0, 3), size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight), x: r.left, y: r.top, w: r.width, h: r.height });
        }
        return out;
      });
      await page.addStyleTag({ content: "*{color:transparent!important;text-shadow:none!important;caret-color:transparent!important}" });
      await page.waitForTimeout(150);
      const { data, info } = await sharp(await page.screenshot()).raw().toBuffer({ resolveWithObject: true });
      const low = [];
      for (const run of runs) {
        let darkest = null;
        let lightest = null;
        let dl = 2;
        let ll = -1;
        for (let y = Math.max(0, Math.floor(run.y)); y < Math.min(info.height, run.y + run.h); y += 2) {
          for (let x = Math.max(0, Math.floor(run.x)); x < Math.min(info.width, run.x + run.w); x += 2) {
            const i = (y * info.width + x) * info.channels;
            const px = [data[i], data[i + 1], data[i + 2]];
            const l = lum(px);
            if (l < dl) [dl, darkest] = [l, px];
            if (l > ll) [ll, lightest] = [l, px];
          }
        }
        if (!darkest) continue;
        const worst = Math.min(ratio(run.color, darkest), ratio(run.color, lightest));
        const large = run.size >= 24 || (run.size >= 18.66 && run.weight >= 700);
        if (worst < (large ? 3 : 4.5)) low.push(`${worst.toFixed(2)}:1 "${run.text}"`);
      }
      const ok = low.length === 0;
      if (!ok) failures += 1;
      console.log(`${ok ? "PASS" : "FAIL"}  glass contrast · ${t.name} · ${deviceName} · ${task}  (${runs.length} text runs)`);
      for (const line of low.slice(0, 6)) console.log(`      ${line}`);
      await context.close();
    }
  }
}

// Header pop-overs must sit on top of the content and on screen. Glass panels
// blur what is behind them, which makes each one its own layer; the safety
// checks panel was once painted over by the step below the header, and on a
// phone it hung off the left edge.
for (const lookName of ["glass", "ledger"]) {
  for (const [deviceName, opts] of DEVICES) {
    const context = await browser.newContext({ ...opts, deviceScaleFactor: 1, reducedMotion: "reduce" });
    await context.addInitScript(
      `try{localStorage.removeItem('morphdesk-theme');${lookName === "ledger" ? "localStorage.setItem('morphdesk-look','ledger');" : "localStorage.removeItem('morphdesk-look');"}}catch(e){}`,
    );
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-archetype]", { timeout: 20_000 });
    await page.waitForTimeout(800);
    await page.locator("#intent-input").fill("Investigate today's failed transactions");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.scrollTo(0, 0));
    const popovers = [["safety checks", "button[aria-controls='contract-panel']", "contract-panel"]];
    if (deviceName === "phone") popovers.push(["More tools", "button[aria-controls='more-tools']", "more-tools"]);
    for (const [label, trigger, id] of popovers) {
      await page.locator(trigger).click();
      await page.waitForTimeout(400);
      const r = await page.evaluate((panelId) => {
        const pop = document.getElementById(panelId);
        const bb = pop.getBoundingClientRect();
        let covered = 0;
        let total = 0;
        for (let y = bb.top + 6; y < Math.min(bb.bottom, innerHeight) - 4; y += 12)
          for (let x = bb.left + 8; x < bb.right - 4; x += 24) {
            total += 1;
            if (!pop.contains(document.elementFromPoint(x, y))) covered += 1;
          }
        return { covered, total, left: bb.left, right: bb.right, width: innerWidth };
      }, id);
      const onScreen = r.left >= 0 && r.right <= r.width;
      const ok = r.total > 0 && r.covered === 0 && onScreen;
      if (!ok) failures += 1;
      console.log(
        `${ok ? "PASS" : "FAIL"}  header pop-over on top · ${lookName} · ${deviceName} · ${label}  (${r.total - r.covered}/${r.total} points visible${onScreen ? "" : `, off screen: ${Math.round(r.left)}-${Math.round(r.right)} of ${r.width}`})`,
      );
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
    }
    await context.close();
  }
}

await browser.close();
console.log(failures === 0 ? "PASS  glass contrast" : `FAIL  glass contrast (${failures} views)`);
process.exit(failures === 0 ? 0 : 1);
