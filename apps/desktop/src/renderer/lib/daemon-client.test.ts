import { PROTOCOL_VERSION } from "@ferro/protocol/version";
import { HEARTBEAT_INTERVAL_MS } from "@ferro/protocol/wire";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { DaemonConnection } from "../../shared/bridge.ts";
import {
  createDaemonClient,
  DaemonRequestError,
  DaemonUnavailableError,
  type DaemonClient,
  type SocketHandlers,
} from "./daemon-client.ts";

const health = {
  instanceId: "7b0f5c1e-8f2a-4d3b-9c6e-1a2b3c4d5e6f",
  daemonVersion: "0.0.0",
  pid: 7,
  startedAt: "2026-12-13T10:00:00.000Z",
  uptimeMs: 1,
  terminals: "ready",
};
const READY: DaemonConnection = { status: "ready", url: "ws://127.0.0.1:1/rpc", token: "secret" };

interface FakeSocket {
  url: string;
  /** A frozen daemon: closing never completes, so no close event arrives. */
  frozen: boolean;
  handlers: SocketHandlers;
  sent: unknown[];
  closed: boolean;
  receive(message: unknown): void;
  /** The daemon side going away. */
  drop(): void;
}

let sockets: FakeSocket[];
let changeListener: ((connection: DaemonConnection) => void) | undefined;
let client: DaemonClient;

function start(initial: DaemonConnection = READY) {
  client = createDaemonClient(
    {
      connection: () => Promise.resolve(initial),
      onConnectionChange: (listener) => {
        changeListener = listener;
        return () => {};
      },
      restart: () => Promise.resolve(),
    },
    (url, handlers) => {
      const socket: FakeSocket = {
        url,
        handlers,
        sent: [],
        closed: false,
        frozen: false,
        receive: (message) => handlers.onMessage(JSON.stringify(message)),
        drop: () => handlers.onClose(),
      };
      sockets.push(socket);
      queueMicrotask(() => handlers.onOpen());
      return {
        send: (data) => socket.sent.push(JSON.parse(data)),
        close: () => {
          socket.closed = true;
          if (!socket.frozen) handlers.onClose();
        },
      };
    },
  );
}

const lastSocket = () => {
  const socket = sockets.at(-1);
  if (!socket) throw new Error("no socket opened");
  return socket;
};

async function connected(lastSeq = 0) {
  await vi.advanceTimersByTimeAsync(0);
  lastSocket().receive({
    type: "welcome",
    protocolVersion: PROTOCOL_VERSION,
    health,
    lastSeq,
    snapshotRequired: false,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
});
afterEach(() => {
  client.close();
  vi.useRealTimers();
});

describe("daemon client", () => {
  it("says hello with the token and reports connected after the welcome", async () => {
    start();
    await connected();
    expect(lastSocket().sent[0]).toEqual({
      type: "hello",
      protocolVersion: PROTOCOL_VERSION,
      token: "secret",
    });
    expect(client.status).toEqual({ state: "connected", health });
  });

  it("keeps the status's health current from pushed health events", async () => {
    start();
    await connected();
    const statuses: unknown[] = [];
    client.onStatus((status) => statuses.push(status));
    const failed = { ...health, terminals: "failed" as const };
    lastSocket().receive({
      type: "event",
      seq: 1,
      event: { type: "daemon.health", health: failed },
    });
    expect(client.status).toEqual({ state: "connected", health: failed });
    expect(statuses).toEqual([{ state: "connected", health: failed }]);
  });

  it("resolves a request with its validated result and rejects an invalid one", async () => {
    start();
    await connected();
    const good = client.request("daemon.health", {});
    lastSocket().receive({ type: "response", id: 1, ok: true, result: health });
    await expect(good).resolves.toEqual(health);

    const bad = client.request("daemon.health", {});
    lastSocket().receive({ type: "response", id: 2, ok: true, result: { pid: "x" } });
    await expect(bad).rejects.toBeInstanceOf(DaemonRequestError);
  });

  it("fails pending requests when the socket drops, then reconnects and resumes", async () => {
    start();
    await connected(4);
    lastSocket().receive({
      type: "event",
      seq: 5,
      event: { type: "daemon.stopping", reason: "restart" },
    });
    const request = client.request("daemon.health", {});
    lastSocket().drop();
    await expect(request).rejects.toBeInstanceOf(DaemonUnavailableError);
    expect(client.status).toEqual({ state: "reconnecting", attempt: 1 });

    await vi.advanceTimersByTimeAsync(250);
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(2);
    expect(lastSocket().sent[0]).toMatchObject({
      resume: { instanceId: health.instanceId, afterSeq: 5 },
    });
  });

  it("follows the daemon to its new address after a restart", async () => {
    start();
    await connected();
    changeListener?.({ status: "restarting", attempt: 1 });
    expect(client.status).toEqual({ state: "reconnecting", attempt: 1 });
    expect(sockets[0]?.closed).toBe(true);

    changeListener?.({ ...READY, url: "ws://127.0.0.1:2/rpc" });
    await connected();
    expect(lastSocket().url).toBe("ws://127.0.0.1:2/rpc");
    expect(client.status.state).toBe("connected");
  });

  it("drops a socket that stops sending heartbeats, even if it never finishes closing", async () => {
    start();
    await connected();
    lastSocket().frozen = true;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 3);
    expect(sockets[0]?.closed).toBe(true);
    expect(client.status).toEqual({ state: "reconnecting", attempt: 1 });
  });

  it("shows why the daemon is unavailable", async () => {
    start({ status: "failed", reason: "locked" });
    await vi.advanceTimersByTimeAsync(0);
    expect(client.status).toEqual({ state: "unavailable", reason: "locked" });
    await expect(client.request("daemon.health", {})).rejects.toBeInstanceOf(
      DaemonUnavailableError,
    );
  });
});
