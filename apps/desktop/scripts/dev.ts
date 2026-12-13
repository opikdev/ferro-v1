// Development loop: the renderer runs on Vite with HMR, `vp pack --watch` rebuilds main, preload
// and daemon. Electron restarts when main or the preload changes; main restarts only the daemon
// when its bundle changes. Ctrl+C or quitting the app stops everything this script started.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, watch } from "node:fs";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const DEV_PORT = 5733;
const DEV_URL = `http://localhost:${DEV_PORT}`;
const OUT = join(import.meta.dirname, "..", "dist-electron");
const BUNDLES = ["main.mjs", "preload.cjs", "daemon.mjs"];
const RESTART_ON = new Set(["main.mjs", "preload.cjs"]);
const POLL_MS = 100;
const RESTART_DEBOUNCE_MS = 150;
const QUIT_TIMEOUT_MS = 5_000;

const cwd = join(import.meta.dirname, "..");
const resolvedElectron: unknown = createRequire(import.meta.url)("electron");
if (typeof resolvedElectron !== "string") throw new Error("electron did not resolve to a binary");
const electronPath = resolvedElectron;

const tools: ChildProcess[] = [];
const runTool = (args: string[]) => {
  // Own process group: vp runs its tools as grandchildren, which a plain kill would orphan.
  const child = spawn("vp", args, {
    cwd,
    stdio: "inherit",
    detached: true,
  });
  tools.push(child);
  return child;
};

const portOpen = () =>
  new Promise<boolean>((resolve) => {
    const socket = connect(DEV_PORT, "localhost");
    socket.once("connect", () => resolve(true) ?? socket.end());
    socket.once("error", () => resolve(false));
  });

async function waitUntilReady() {
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- polling, one check at a time
    if (BUNDLES.every((file) => existsSync(join(OUT, file))) && (await portOpen())) return;
    // oxlint-disable-next-line no-await-in-loop -- polling, one check at a time
    await sleep(POLL_MS);
  }
}

let app: ChildProcess | undefined;
let shuttingDown = false;
const expectedExits = new WeakSet<ChildProcess>();

function startApp() {
  const extra = process.env["FERRO_REMOTE_DEBUGGING_PORT"];
  const args = [...(extra ? [`--remote-debugging-port=${extra}`] : []), "."];
  const child = spawn(electronPath, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, FERRO_DEV_SERVER_URL: DEV_URL, ELECTRON_RUN_AS_NODE: undefined },
  });
  app = child;
  child.once("exit", () => {
    if (app === child) app = undefined;
    if (!expectedExits.has(child)) void shutdown();
  });
}

async function stopApp() {
  const child = app;
  if (!child || child.exitCode !== null) return;
  expectedExits.add(child);
  const exited = new Promise((resolve) => child.once("exit", resolve));
  child.kill("SIGTERM");
  const timer = setTimeout(() => child.kill("SIGKILL"), QUIT_TIMEOUT_MS);
  await exited;
  clearTimeout(timer);
}

let restartTimer: NodeJS.Timeout | undefined;
function watchBundles() {
  watch(OUT, (_event, file) => {
    if (!file || !RESTART_ON.has(file) || shuttingDown) return;
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      console.log(`[dev] ${file} changed, restarting the app`);
      void stopApp().then(startApp);
    }, RESTART_DEBOUNCE_MS);
  });
}

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  await stopApp();
  for (const tool of tools) {
    if (tool.pid) process.kill(-tool.pid, "SIGTERM");
  }
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

runTool(["dev", "--port", String(DEV_PORT), "--strictPort"]);
runTool(["pack", "--watch"]);
await waitUntilReady();
watchBundles();
startApp();
