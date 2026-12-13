import { randomUUID } from "node:crypto";

import { DaemonInstanceId } from "@ferro/protocol/ids";
import { PROTOCOL_VERSION } from "@ferro/protocol/version";
import { CloseCode } from "@ferro/protocol/wire";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { createRouter } from "../handlers.ts";
import { createLogger } from "../log.ts";
import type { Services } from "../services.ts";
import { connect, TEST_ORIGIN, type TestClient } from "../testing/client.ts";
import { testServices } from "../testing/services.ts";
import { EventLog } from "./event-log.ts";
import { startServer, type RpcServer } from "./server.ts";

const TOKEN = "t".repeat(43);
const instanceId = DaemonInstanceId.parse(randomUUID());
const health = () => ({
  instanceId,
  daemonVersion: "0.0.0-test",
  pid: process.pid,
  startedAt: new Date(0).toISOString(),
  uptimeMs: 1,
  terminals: "ready" as const,
});

let server: RpcServer;
let services: Services;
const clients: TestClient[] = [];

async function start() {
  services = testServices({ health });
  server = await startServer({
    token: TOKEN,
    allowedOrigins: [TEST_ORIGIN],
    instanceId,
    router: createRouter(services),
    events: new EventLog(),
    health,
    log: createLogger(() => {}),
  });
  return server;
}

async function client(origin?: string) {
  const created = await connect(server.port, origin);
  clients.push(created);
  return created;
}

const hello = { type: "hello", protocolVersion: PROTOCOL_VERSION, token: TOKEN } as const;

afterEach(async () => {
  for (const each of clients.splice(0)) each.close();
  await server.close();
  await services.close();
});

describe("rpc server", () => {
  it("welcomes a client with the right token and answers requests", async () => {
    await start();
    const socket = await client();
    socket.send(hello);
    expect(await socket.next()).toMatchObject({ type: "welcome", lastSeq: 0 });
    socket.send({ type: "request", id: 1, method: "daemon.health", params: {} });
    expect(await socket.next()).toMatchObject({ type: "response", id: 1, ok: true });
  });

  it("passes a refusal on in words the window can show", async () => {
    await start();
    const socket = await client();
    socket.send(hello);
    await socket.next();
    socket.send({
      type: "request",
      id: 3,
      method: "terminal.read",
      params: { terminalId: "gone" },
    });
    expect(await socket.next()).toEqual({
      type: "response",
      id: 3,
      ok: false,
      error: { code: "not_found", message: "That terminal has closed." },
    });
  });

  it("rejects bad params without calling the handler", async () => {
    await start();
    const socket = await client();
    socket.send(hello);
    await socket.next();
    socket.send({ type: "request", id: 2, method: "daemon.health", params: { x: 1 } });
    expect(await socket.next()).toMatchObject({
      ok: false,
      error: { code: "invalid_params" },
    });
  });

  it.each([
    ["a wrong token", { ...hello, token: "wrong" }, CloseCode.unauthorized],
    [
      "another version",
      { ...hello, protocolVersion: PROTOCOL_VERSION + 1 },
      CloseCode.versionMismatch,
    ],
    [
      "a request before hello",
      { type: "request", id: 1, method: "daemon.health", params: {} },
      CloseCode.unauthorized,
    ],
  ])("closes the socket on %s", async (_label, message, code) => {
    await start();
    const socket = await client();
    socket.send(message);
    expect((await socket.closed).code).toBe(code);
  });

  it("refuses an origin it doesn't know", async () => {
    await start();
    await expect(connect(server.port, "https://evil.example")).rejects.toThrow(/403/);
  });

  it("replays missed events on resume and asks for a snapshot after a restart", async () => {
    await start();
    server.publish({ type: "daemon.stopping", reason: "restart" });
    server.publish({ type: "daemon.stopping", reason: "shutdown" });

    const resumed = await client();
    resumed.send({ ...hello, resume: { instanceId, afterSeq: 1 } });
    expect(await resumed.next()).toMatchObject({ lastSeq: 2, snapshotRequired: false });
    expect(await resumed.next()).toMatchObject({ type: "event", seq: 2 });

    const stale = await client();
    const otherInstance = DaemonInstanceId.parse(randomUUID());
    stale.send({ ...hello, resume: { instanceId: otherInstance, afterSeq: 1 } });
    expect(await stale.next()).toMatchObject({ snapshotRequired: true });
  });

  it("pushes new events to connected clients", async () => {
    await start();
    const socket = await client();
    socket.send(hello);
    await socket.next();
    server.publish({ type: "daemon.stopping", reason: "shutdown" });
    expect(await socket.next()).toEqual({
      type: "event",
      seq: 1,
      event: { type: "daemon.stopping", reason: "shutdown" },
    });
  });
});
