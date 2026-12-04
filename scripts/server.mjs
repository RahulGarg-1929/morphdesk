/**
 * Start and stop a production server on a free port. Shared by verify and
 * bench so neither can ever talk to a stale server left over from earlier.
 */
import { spawn } from "node:child_process";
import net from "node:net";

const isWindows = process.platform === "win32";

export async function freePort() {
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

export function stop(child) {
  if (!child || child.killed) return;
  // next start spawns a worker; killing only the parent leaves the port held.
  if (isWindows) spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
  else try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); }
}

export async function waitForServer(port, timeoutMs = 60_000) {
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

/** Starts `next start` on a free port; always stopped when this process exits. */
export async function startServer() {
  const port = await freePort();
  const child = spawn(`npx next start -p ${port}`, { shell: true, stdio: "ignore", detached: !isWindows });
  process.on("exit", () => stop(child));
  process.on("SIGINT", () => { stop(child); process.exit(130); });
  const up = await waitForServer(port);
  return { port, child, up, url: `http://127.0.0.1:${port}`, stop: () => stop(child) };
}
