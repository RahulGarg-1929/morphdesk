/**
 * One command that decides whether a task is done (AGENTS.md D-10).
 *
 *   npm run verify          clean typecheck, lint, unit tests, build, real-browser axe scan
 *   npm run verify -- quick everything except the build and the browser scan
 *
 * Runs from a clean state because CI uses a fresh checkout: a stale .next once
 * hid a real type error. Starts its own server on a free port and always stops
 * it, so a leftover server can never serve a stale build into the next run.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { rmSync } from "node:fs";
import net from "node:net";

const require = createRequire(import.meta.url);
const quick = process.argv.slice(2).includes("quick");
const isWindows = process.platform === "win32";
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

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function stop(child) {
  if (!child || child.killed) return;
  // next start spawns a worker; killing only the parent leaves the port held.
  if (isWindows) spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
  else try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); }
}

async function waitForServer(port, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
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

const port = await freePort();
const server = spawn(`npx next start -p ${port}`, {
  shell: true,
  stdio: "ignore",
  detached: !isWindows,
});
process.on("exit", () => stop(server));
process.on("SIGINT", () => { stop(server); process.exit(130); });

let ok = false;
try {
  if (!(await waitForServer(port))) {
    report({ label: "accessibility scan", ok: false, output: `Server did not start on port ${port}.` });
  } else {
    const step = await run("accessibility scan", `node tests/a11y/gallery-axe.mjs http://127.0.0.1:${port}`);
    console.log(step.output.split("\n").filter((l) => /^(PASS|FAIL|\s{6})/.test(l)).join("\n"));
    ok = report({ ...step, output: "" });
  }
} finally {
  stop(server);
}

const seconds = ((Date.now() - started) / 1000).toFixed(0);
console.log(ok ? `\nAll checks passed in ${seconds}s. This task meets the definition of done.` : `\nVerify failed after ${seconds}s.`);
process.exit(ok ? 0 : 1);
