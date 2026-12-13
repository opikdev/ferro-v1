import type { SequencedEvent } from "@ferro/protocol/events";
import type { Health } from "@ferro/protocol/health";
import type { DaemonInstanceId } from "@ferro/protocol/ids";
import {
  METHODS,
  type MethodName,
  type MethodParams,
  type MethodResult,
} from "@ferro/protocol/methods";
import { PROTOCOL_VERSION } from "@ferro/protocol/version";
import { HEARTBEAT_INTERVAL_MS, ServerMessage, type Welcome } from "@ferro/protocol/wire";

import type { DaemonConnection, DaemonFailure } from "../../shared/bridge.ts";

/** Missing three heartbeats in a row means the socket is dead even if it looks open. */
const STALL_AFTER_MS = HEARTBEAT_INTERVAL_MS * 3;
const REQUEST_TIMEOUT_MS = 30_000;
const FIRST_RETRY_MS = 250;
const MAX_RETRY_MS = 5_000;

export type ClientStatus =
  | { state: "connecting" }
  | { state: "connected"; health: Health }
  | { state: "reconnecting"; attempt: number }
  | { state: "unavailable"; reason: DaemonFailure };

/** What the client needs from a WebSocket, so the mock backend can stand in for one. */
interface SocketLike {
  send(data: string): void;
  close(): void;
}

export interface SocketHandlers {
  onOpen(): void;
  onMessage(data: unknown): void;
  onClose(): void;
}

export type OpenSocket = (url: string, handlers: SocketHandlers) => SocketLike;

export interface ConnectionSource {
  connection(): Promise<DaemonConnection>;
  onConnectionChange(listener: (connection: DaemonConnection) => void): () => void;
  restart(): Promise<void>;
}

export interface DaemonClient {
  readonly status: ClientStatus;
  request<M extends MethodName>(method: M, params: MethodParams<M>): Promise<MethodResult<M>>;
  /** Asks for a fresh daemon after it gave up. */
  restart(): Promise<void>;
  onStatus(listener: (status: ClientStatus) => void): () => void;
  onEvent(listener: (event: SequencedEvent) => void): () => void;
  /** Fired when the daemon could not replay what was missed: refetch everything. */
  onResync(listener: () => void): () => void;
  close(): void;
}

export class DaemonUnavailableError extends Error {
  override name = "DaemonUnavailableError";
}

export class DaemonRequestError extends Error {
  override name = "DaemonRequestError";
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

interface Pending {
  /** Validates the result against its method's schema, then resolves or rejects. */
  settle: (result: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const openWebSocket: OpenSocket = (url, handlers) => {
  const socket = new WebSocket(url);
  socket.addEventListener("open", () => handlers.onOpen());
  socket.addEventListener("message", (event) => handlers.onMessage(event.data));
  socket.addEventListener("close", () => handlers.onClose());
  return socket;
};

function emitter<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    emit: (value: T) => listeners.forEach((listener) => listener(value)),
    on: (listener: (value: T) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * One connection to the daemon for the whole renderer: follows the daemon across restarts,
 * reconnects with backoff, resumes from the last event it saw, and validates every message.
 */
export function createDaemonClient(
  source: ConnectionSource,
  open: OpenSocket = openWebSocket,
): DaemonClient {
  let status: ClientStatus = { state: "connecting" };
  let socket: SocketLike | undefined;
  let connection: DaemonConnection = { status: "starting" };
  let resume: { instanceId: DaemonInstanceId; afterSeq: number } | undefined;
  let attempt = 0;
  let nextId = 0;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  const pending = new Map<number, Pending>();
  const statusEvents = emitter<ClientStatus>();
  const daemonEvents = emitter<SequencedEvent>();
  const resyncEvents = emitter<undefined>();

  const setStatus = (next: ClientStatus) => {
    status = next;
    statusEvents.emit(next);
  };

  const failPending = () => {
    for (const [id, request] of pending) {
      clearTimeout(request.timer);
      request.reject(new DaemonUnavailableError("The connection to the daemon was lost."));
      pending.delete(id);
    }
  };

  const armStallTimer = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      if (socket) abandon(socket);
    }, STALL_AFTER_MS);
  };

  const onWelcome = (welcome: Welcome) => {
    attempt = 0;
    if (welcome.snapshotRequired) resyncEvents.emit(undefined);
    resume = { instanceId: welcome.health.instanceId, afterSeq: welcome.lastSeq };
    setStatus({ state: "connected", health: welcome.health });
  };

  const onMessage = (data: unknown) => {
    armStallTimer();
    if (typeof data !== "string") return;
    const parsed = ServerMessage.safeParse(JSON.parse(data));
    if (!parsed.success) return;
    const message = parsed.data;
    switch (message.type) {
      case "welcome":
        onWelcome(message);
        break;
      case "event":
        if (resume) resume.afterSeq = message.seq;
        // Health belongs to the connection, so the status carries the latest.
        if (message.event.type === "daemon.health" && status.state === "connected") {
          setStatus({ state: "connected", health: message.event.health });
        }
        daemonEvents.emit({ seq: message.seq, event: message.event });
        break;
      case "response": {
        const request = pending.get(message.id);
        if (!request) break;
        pending.delete(message.id);
        clearTimeout(request.timer);
        if (message.ok) {
          request.settle(message.result);
        } else {
          request.reject(new DaemonRequestError(message.error.code, message.error.message));
        }
        break;
      }
      case "heartbeat":
        break;
    }
  };

  const scheduleReconnect = () => {
    if (closed || connection.status !== "ready") return;
    attempt += 1;
    setStatus({ state: "reconnecting", attempt });
    const delay = Math.min(FIRST_RETRY_MS * 2 ** (attempt - 1), MAX_RETRY_MS);
    retryTimer = setTimeout(connect, delay);
  };

  /**
   * Drops a socket now rather than on its close event: closing waits for the daemon to answer,
   * and a frozen daemon never does.
   */
  function abandon(current: SocketLike) {
    if (socket !== current) return;
    socket = undefined;
    clearTimeout(stallTimer);
    failPending();
    current.close();
    scheduleReconnect();
  }

  function connect() {
    clearTimeout(retryTimer);
    if (closed || connection.status !== "ready") return;
    const { url, token } = connection;
    const current = open(url, {
      onOpen: () => {
        armStallTimer();
        current.send(
          JSON.stringify({
            type: "hello",
            protocolVersion: PROTOCOL_VERSION,
            token,
            ...(resume ? { resume } : {}),
          }),
        );
      },
      onMessage,
      onClose: () => abandon(current),
    });
    socket = current;
  }

  const follow = (next: DaemonConnection) => {
    connection = next;
    const previous = socket;
    socket = undefined;
    previous?.close();
    failPending();
    switch (next.status) {
      case "ready":
        if (status.state !== "connected") setStatus({ state: "connecting" });
        connect();
        break;
      case "starting":
        setStatus({ state: "connecting" });
        break;
      case "restarting":
        setStatus({ state: "reconnecting", attempt: next.attempt });
        break;
      case "failed":
        setStatus({ state: "unavailable", reason: next.reason });
        break;
    }
  };

  const unsubscribe = source.onConnectionChange(follow);
  void source.connection().then((initial) => {
    if (!closed && connection.status === "starting") follow(initial);
  });

  return {
    get status() {
      return status;
    },
    request(method, params) {
      const current = socket;
      if (!current || status.state !== "connected") {
        return Promise.reject(new DaemonUnavailableError("The daemon is not connected."));
      }
      nextId += 1;
      const id = nextId;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new DaemonRequestError("timeout", `${method} took too long.`));
        }, REQUEST_TIMEOUT_MS);
        const schema = METHODS[method].result;
        const settle = (raw: unknown) => {
          const result = schema.safeParse(raw);
          if (result.success) resolve(result.data);
          else reject(new DaemonRequestError("bad_result", "The daemon sent an invalid result."));
        };
        pending.set(id, { settle, reject, timer });
        current.send(JSON.stringify({ type: "request", id, method, params }));
      });
    },
    restart: () => source.restart(),
    onStatus: statusEvents.on,
    onEvent: daemonEvents.on,
    onResync: (listener) => resyncEvents.on(() => listener()),
    close() {
      closed = true;
      unsubscribe();
      clearTimeout(retryTimer);
      clearTimeout(stallTimer);
      socket?.close();
      failPending();
    },
  };
}
