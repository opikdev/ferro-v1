import type { DaemonEvent } from "@ferro/protocol/events";
import type { Health } from "@ferro/protocol/health";
import { METHODS, type MethodName } from "@ferro/protocol/methods";
import { PROTOCOL_VERSION } from "@ferro/protocol/version";
import {
  ClientMessage,
  HEARTBEAT_INTERVAL_MS,
  type Request,
  type ServerMessage,
} from "@ferro/protocol/wire";

import type { DaemonConnection, DaemonFailure } from "../../shared/bridge.ts";
import type { ConnectionSource, OpenSocket } from "../lib/daemon-client.ts";
import { mockHealth } from "./fixtures.ts";
import { MockRefusal, type MockHandlers } from "./mock-handlers.ts";
import { createMockWorld, type MockWorldOptions } from "./mock-world.ts";

const MOCK_URL = "mock://daemon/rpc";
const MOCK_TOKEN = "mock-token";

export interface MockDaemonOptions extends MockWorldOptions {
  /** Round trip for every message, so loading states show as they would for real. */
  latencyMs?: number;
  /** How long the terminal probe "runs" after start. */
  terminalsReadyAfterMs?: number;
  /** Starts as a daemon that gave up, until Try again. */
  failure?: DaemonFailure | undefined;
}

/**
 * The daemon's wire protocol, served in the renderer: same hello, same validation, same
 * messages. Screens and the real client can't tell it apart from the daemon.
 */
export function createMockDaemon({
  latencyMs = 40,
  terminalsReadyAfterMs = 800,
  failure,
  ...world
}: MockDaemonOptions = {}) {
  const startedAt = Date.now();
  const health = (): Health =>
    mockHealth({
      uptimeMs: Date.now() - startedAt,
      terminals: Date.now() - startedAt < terminalsReadyAfterMs ? "checking" : "ready",
    });
  const later = (run: () => void) => setTimeout(run, latencyMs);
  let seq = 0;
  const sockets = new Set<(message: ServerMessage) => void>();
  const emit = (event: DaemonEvent) => {
    seq += 1;
    const message: ServerMessage = { type: "event", seq, event };
    sockets.forEach((send) => send(message));
  };
  const handlers: MockHandlers = { ...createMockWorld(world, emit), "daemon.health": health };
  const call = async <M extends MethodName>(method: M, params: unknown) => {
    const schema = METHODS[method];
    const parsed = schema.params.safeParse(params);
    if (!parsed.success) return { ok: false as const, message: parsed.error.message };
    return { ok: true as const, result: schema.result.parse(await handlers[method](parsed.data)) };
  };

  const ready: DaemonConnection = { status: "ready", url: MOCK_URL, token: MOCK_TOKEN };
  let connection: DaemonConnection = failure ? { status: "failed", reason: failure } : ready;
  const connectionListeners = new Set<(next: DaemonConnection) => void>();
  const setConnection = (next: DaemonConnection) => {
    connection = next;
    connectionListeners.forEach((listener) => listener(next));
  };

  const source: ConnectionSource = {
    connection: () => Promise.resolve(connection),
    onConnectionChange: (listener) => {
      connectionListeners.add(listener);
      return () => {
        connectionListeners.delete(listener);
      };
    },
    restart: () => {
      if (connection.status === "failed") {
        setConnection({ status: "starting" });
        later(() => setConnection(ready));
      }
      return Promise.resolve();
    },
  };

  const open: OpenSocket = (_url, socketHandlers) => {
    let authed = false;
    let live = true;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let probe: ReturnType<typeof setTimeout> | undefined;
    const reply = (message: ServerMessage) =>
      later(() => {
        if (live) socketHandlers.onMessage(JSON.stringify(message));
      });

    const answer = async (request: Request) => {
      try {
        const outcome = await call(request.method, request.params);
        reply(
          outcome.ok
            ? { type: "response", id: request.id, ok: true, result: outcome.result }
            : {
                type: "response",
                id: request.id,
                ok: false,
                error: { code: "invalid_params", message: outcome.message },
              },
        );
      } catch (error) {
        if (!(error instanceof MockRefusal)) throw error;
        reply({
          type: "response",
          id: request.id,
          ok: false,
          error: { code: error.code, message: error.message },
        });
      }
    };

    const close = () => {
      if (!live) return;
      live = false;
      sockets.delete(reply);
      clearInterval(heartbeat);
      clearTimeout(probe);
      later(() => socketHandlers.onClose());
    };

    later(() => socketHandlers.onOpen());
    return {
      send(data) {
        const parsed = ClientMessage.safeParse(JSON.parse(data));
        if (!parsed.success) return close();
        const message = parsed.data;
        if (!authed) {
          if (
            message.type !== "hello" ||
            message.token !== MOCK_TOKEN ||
            message.protocolVersion !== PROTOCOL_VERSION
          ) {
            return close();
          }
          authed = true;
          sockets.add(reply);
          heartbeat = setInterval(() => reply({ type: "heartbeat" }), HEARTBEAT_INTERVAL_MS);
          // Like the daemon: the probe's result arrives as an event after the welcome.
          const probeLeftMs = terminalsReadyAfterMs - (Date.now() - startedAt);
          if (probeLeftMs > 0) {
            probe = setTimeout(() => {
              seq += 1;
              reply({ type: "event", seq, event: { type: "daemon.health", health: health() } });
            }, probeLeftMs);
          }
          return reply({
            type: "welcome",
            protocolVersion: PROTOCOL_VERSION,
            health: health(),
            lastSeq: seq,
            snapshotRequired: false,
          });
        }
        if (message.type === "request") void answer(message);
      },
      close,
    };
  };

  return { source, open };
}
