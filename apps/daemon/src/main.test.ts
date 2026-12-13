import { fork, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { DaemonMessage } from "@ferro/protocol/control";
import { PROTOCOL_VERSION } from "@ferro/protocol/version";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { connect, TEST_ORIGIN } from "./testing/client.ts";

const ENTRY = fileURLToPath(new URL("main.ts", import.meta.url));
const TOKEN = "k".repeat(43);

let child: ChildProcess | undefined;

function spawnDaemon() {
  child = fork(ENTRY, { stdio: ["ignore", "ignore", "pipe", "ipc"] });
  return child;
}

async function startDaemon() {
  const daemon = spawnDaemon();
  daemon.send({
    type: "start",
    token: TOKEN,
    home: "/unused",
    allowedOrigins: [TEST_ORIGIN],
    version: "0.0.0-test",
  });
  const [raw] = await once(daemon, "message");
  const message = DaemonMessage.parse(raw);
  if (message.type !== "listening") throw new Error(message.message);
  return { daemon, port: message.port };
}

afterEach(() => {
  child?.kill("SIGKILL");
  child = undefined;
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
    expect(await socket.next()).toMatchObject({ event: { type: "daemon.stopping" } });
    expect((await socket.closed).code).toBe(1001);
    expect(await once(daemon, "exit")).toEqual([0, null]);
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
