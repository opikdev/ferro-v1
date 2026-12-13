// Launches the packaged app with a throwaway home and proves it works end to end: the renderer
// connects, terminals are ready, and quitting stops the daemon and frees the state lock.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { z } from "zod";

const APP = join(import.meta.dirname, "..", "release", "mac-universal", "Ferro.app");
const BINARY = join(APP, "Contents", "MacOS", "Ferro");
// Right after a build, macOS assesses the new unsigned binaries before the renderer can start:
// seconds usually, minutes at worst. Later launches connect in well under a second.
const READY_TIMEOUT_MS = 90_000;
const EXIT_TIMEOUT_MS = 5_000;
const POLL_MS = 100;

const LogLine = z.object({
  message: z.string(),
  pid: z.number(),
  terminals: z.string().optional(),
});
type LogLine = z.infer<typeof LogLine>;

const readLog = (path: string): LogLine[] =>
  existsSync(path)
    ? readFileSync(path, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => LogLine.parse(JSON.parse(line)))
    : [];

const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function until<T>(what: string, timeoutMs: number, probe: () => T | undefined): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = probe();
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    // oxlint-disable-next-line no-await-in-loop -- polling is sequential by nature
    await sleep(POLL_MS);
  }
}

if (!existsSync(BINARY)) throw new Error(`no packaged app at ${APP}; run pnpm package first`);
const home = mkdtempSync(join(tmpdir(), "ferro-package-"));
const daemonLog = join(home, "logs", "daemon.log");
const app = spawn(BINARY, [], { env: { ...process.env, FERRO_HOME: home }, stdio: "ignore" });

try {
  const terminals = await until("the terminal probe", READY_TIMEOUT_MS, () =>
    readLog(daemonLog).find((line) => line.message === "terminals checked"),
  );
  if (terminals.terminals !== "ready") throw new Error(`terminals ${terminals.terminals}`);
  await until("the renderer to connect", READY_TIMEOUT_MS, () =>
    readLog(daemonLog).find((line) => line.message === "client connected"),
  );

  app.kill("SIGTERM");
  await until("the daemon to exit", EXIT_TIMEOUT_MS, () =>
    isRunning(terminals.pid) ? undefined : true,
  );
  if (existsSync(join(home, "daemon.lock"))) throw new Error("daemon left its lock behind");
  console.log("packaged app: connected, terminals ready, clean quit");
} finally {
  if (app.exitCode === null) app.kill("SIGKILL");
  rmSync(home, { recursive: true, force: true });
}
