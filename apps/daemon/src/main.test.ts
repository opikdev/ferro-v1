import { fork, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { DaemonMessage } from "@ferro/protocol/control";
import { PROTOCOL_VERSION } from "@ferro/protocol/version";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { connect, TEST_ORIGIN } from "./testing/client.ts";

const ENTRY = fileURLToPath(new URL("main.ts", import.meta.url));
const TOKEN = "k".repeat(43);

let child: ChildProcess | undefined;
let home: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "ferro-daemon-"));
});

function spawnDaemon() {
  child = fork(ENTRY, { stdio: ["ignore", "ignore", "pipe", "ipc"] });
  return child;
}

async function startDaemon() {
  const daemon = spawnDaemon();
  daemon.send({
    type: "start",
    token: TOKEN,
    home,
    allowedOrigins: [TEST_ORIGIN],
    version: "0.0.0-test",
  });
  const [raw] = await once(daemon, "message");
  const message = DaemonMessage.parse(raw);
  if (message.type !== "listening") throw new Error(message.message);
  return { daemon, port: message.port };
}

afterEach(async () => {
  child?.kill("SIGKILL");
  child = undefined;
  await rm(home, { recursive: true, force: true });
});

describe("daemon process", () => {
  it("starts from its parent, serves health and exits cleanly on shutdown", async () => {
    const { daemon, port } = await startDaemon();
    const socket = await connect(port);
    socket.send({ type: "hello", protocolVersion: PROTOCOL_VERSION, token: TOKEN });
    expect(await socket.next()).toMatchObject({
      type: "welcome",
      health: { pid: daemon.pid, daemonVersion: "0.0.0-test" },
    });

    daemon.send({ type: "shutdown" });
    expect(await socket.nextEvent("daemon.stopping")).toEqual({
      type: "daemon.stopping",
      reason: "shutdown",
    });
    expect((await socket.closed).code).toBe(1001);
    expect(await once(daemon, "exit")).toEqual([0, null]);
  });

  it("announces when the terminal probe has run", async () => {
    const { port } = await startDaemon();
    const socket = await connect(port);
    socket.send({ type: "hello", protocolVersion: PROTOCOL_VERSION, token: TOKEN });
    const welcome = await socket.next();
    // The probe usually outlasts the connect; when it doesn't, the welcome already has the result.
    const health =
      welcome.type === "welcome" && welcome.health.terminals !== "checking"
        ? welcome.health
        : (await socket.nextEvent("daemon.health")).health;
    expect(health.terminals).toBe("ready");
    socket.close();
    await socket.closed;
  });

  it("keeps a private state folder with a lock and a json log", async () => {
    const { daemon } = await startDaemon();
    expect((await stat(home)).mode & 0o777).toBe(0o700);
    expect(await readFile(join(home, "daemon.lock"), "utf8")).toBe(String(daemon.pid));
    daemon.send({ type: "shutdown" });
    await once(daemon, "exit");
    const lines = (await readFile(join(home, "logs", "daemon.log"), "utf8")).trim().split("\n");
    expect(lines.map((line) => JSON.parse(line).message)).toContain("started");
    await expect(stat(join(home, "daemon.lock"))).rejects.toThrow();
  });

  it("exits when its parent goes away", async () => {
    const { daemon } = await startDaemon();
    daemon.disconnect();
    expect(await once(daemon, "exit")).toEqual([0, null]);
  });

  it("refuses to run without a parent", async () => {
    child = spawn(process.execPath, [ENTRY], { stdio: "ignore" });
    expect(await once(child, "exit")).toEqual([2, null]);
  });
});
