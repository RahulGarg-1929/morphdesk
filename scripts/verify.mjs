/**
 * One command that decides whether a task is done (AGENTS.md D-10).
 *
 *   npm run verify          clean typecheck, lint, unit tests, build, real-browser axe scan, keyboard walkthrough,
 *                           screen-reader regressions
 *   npm run verify -- quick everything except the build and the browser scan
 *
 * Runs from a clean state because CI uses a fresh checkout: a stale .next once
 * hid a real type error. Starts its own server on a free port and always stops
 * it, so a leftover server can never serve a stale build into the next run.
 */
import { spawn } from "node:child_process";
import { startServer } from "./server.mjs";
import { createRequire } from "node:module";
import { rmSync } from "node:fs";

const require = createRequire(import.meta.url);
const quick = process.argv.slice(2).includes("quick");
const started = Date.now();
const results = [];

function run(label, command, { env } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.on("close", (code) => resolve({ label, ok: code === 0, output: output.trim() }));
  });
}

function report(step) {
  results.push(step);
  console.log(`${step.ok ? "PASS" : "FAIL"}  ${step.label}`);
  if (!step.ok && step.output) console.log(step.output.split("\n").slice(-30).join("\n"));
  return step.ok;
}

// A stale build is the thing that hid a real error once; always start clean.
for (const path of [".next", "next-env.d.ts"]) rmSync(path, { recursive: true, force: true });

for (const [label, command] of [
  ["typecheck", "npm run typecheck"],
  ["lint", "npm run lint"],
  ["unit tests", "node scripts/vitest.mjs run --silent=false"],
]) {
  const step = await run(label, command);
  // The fuzz count is a measured number we quote; surface it on success too.
  for (const line of step.output.split("\n")) if (line.includes("fuzz:") || line.includes("bring-back:")) console.log(`      ${line.trim()}`);
  if (!report(step)) {
    console.log("\nStopped: fix this before continuing.");
    process.exit(1);
  }
}

if (quick) {
  console.log(`\nQuick verify passed in ${((Date.now() - started) / 1000).toFixed(0)}s. Run the full "npm run verify" before ticking a task.`);
  process.exit(0);
}

if (!report(await run("production build", "npm run build"))) process.exit(1);

try {
  require.resolve("playwright");
} catch {
  console.log('FAIL  accessibility scan\nPlaywright is not installed. Run:\n  npm i -D playwright\n  npx playwright install chromium');
  process.exit(1);
}

const server = await startServer();
let ok = false;
try {
  if (!server.up) {
    report({ label: "accessibility scan", ok: false, output: `Server did not start on port ${server.port}.` });
  } else {
    const step = await run("accessibility scan", `node tests/a11y/gallery-axe.mjs ${server.url}`);
    console.log(step.output.split("\n").filter((l) => /^(PASS|FAIL|\s{6})/.test(l)).join("\n"));
    const axeOk = report({ ...step, output: "" });
    // Keyboard walkthrough of every archetype: focus ring, name, not obscured, no trap.
    const keys = await run("keyboard walkthrough", `node tests/a11y/keyboard.mjs ${server.url}`);
    console.log(keys.output.split("\n").filter((l) => /^(PASS|FAIL|\s{6})/.test(l)).join("\n"));
    const keysOk = report({ ...keys, output: "" });
    // What a screen reader receives: live region timing, separated text, names (NVDA findings).
    const sr = await run("screen-reader regressions", `node tests/a11y/screen-reader.mjs ${server.url}`);
    console.log(sr.output.split("\n").filter((l) => /^(PASS|FAIL|\s{6})/.test(l) && !/^PASS  screen-reader regressions/.test(l)).join("\n"));
    const srOk = report({ ...sr, output: "" });
    // Glass is translucent, where axe reports contrast as "incomplete": measure the real pixels instead.
    const glass = await run("glass contrast", `node tests/a11y/glass-contrast.mjs ${server.url}`);
    console.log(glass.output.split("\n").filter((l) => /^(PASS|FAIL|\s{6})/.test(l) && !/^PASS  glass contrast$/.test(l)).join("\n"));
    ok = report({ ...glass, output: "" }) && srOk && keysOk && axeOk;
  }
} finally {
  server.stop();
}

const seconds = ((Date.now() - started) / 1000).toFixed(0);
console.log(ok ? `\nAll checks passed in ${seconds}s. This task meets the definition of done.` : `\nVerify failed after ${seconds}s.`);
process.exit(ok ? 0 : 1);
