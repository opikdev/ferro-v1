import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

import type { DaemonEvent } from "@ferro/protocol/events";
import type { Health } from "@ferro/protocol/health";
import type { DaemonInstanceId } from "@ferro/protocol/ids";
import { PROTOCOL_VERSION } from "@ferro/protocol/version";
import {
  ClientMessage,
  CloseCode,
  HEARTBEAT_INTERVAL_MS,
  type Hello,
  type Request,
  type ServerMessage,
} from "@ferro/protocol/wire";
import { WebSocketServer, type RawData, type WebSocket } from "ws";

import type { Logger } from "../log.ts";
import type { EventLog } from "./event-log.ts";
import { rawText } from "./raw-text.ts";
import type { Router } from "./router.ts";

const LOOPBACK = "127.0.0.1";
const RPC_PATH = "/rpc";
const HELLO_TIMEOUT_MS = 3_000;
const MAX_PAYLOAD_BYTES = 8 * 1024 * 1024;
const GOING_AWAY = 1001;

export interface ServerOptions {
  token: string;
  allowedOrigins: readonly string[];
  instanceId: DaemonInstanceId;
  router: Router;
  events: EventLog;
  health: () => Health;
  log: Logger;
  /** 0 picks a free port, so a restarted daemon never collides with the one before it. */
  port?: number;
}

export interface RpcServer {
  port: number;
  publish(event: DaemonEvent): void;
  close(): Promise<void>;
}

const digest = (value: string) => createHash("sha256").update(value).digest();
const tokensMatch = (expected: string, actual: string) =>
  timingSafeEqual(digest(expected), digest(actual));

const send = (socket: WebSocket, message: ServerMessage) => socket.send(JSON.stringify(message));

const parseClientMessage = (data: RawData): ClientMessage | undefined => {
  try {
    const parsed = ClientMessage.safeParse(JSON.parse(rawText(data)));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};

const rejectUpgrade = (stream: Duplex, status: number) => {
  stream.end(`HTTP/1.1 ${status} ${status === 403 ? "Forbidden" : "Not Found"}\r\n\r\n`);
};

export async function startServer(options: ServerOptions): Promise<RpcServer> {
  const { events, log } = options;
  const clients = new Set<WebSocket>();
  const http = createServer((_request, response) => response.writeHead(404).end());
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });

  http.on("upgrade", (request: IncomingMessage, stream: Duplex, head: Buffer) => {
    const origin = request.headers.origin ?? "";
    if (request.url !== RPC_PATH) {
      rejectUpgrade(stream, 404);
    } else if (options.allowedOrigins.includes(origin)) {
      wss.handleUpgrade(request, stream, head, (socket) => accept(socket));
    } else {
      log.warn("rejected websocket origin", { origin });
      rejectUpgrade(stream, 403);
    }
  });

  const welcome = (socket: WebSocket, hello: Hello) => {
    const resume = hello.resume;
    const replay =
      resume && resume.instanceId === options.instanceId
        ? events.since(resume.afterSeq)
        : undefined;
    send(socket, {
      type: "welcome",
      protocolVersion: PROTOCOL_VERSION,
      health: options.health(),
      lastSeq: events.lastSeq,
      snapshotRequired: resume !== undefined && replay === undefined,
    });
    for (const entry of replay ?? []) send(socket, { type: "event", ...entry });
    clients.add(socket);
  };

  const answer = async (socket: WebSocket, request: Request) => {
    try {
      const outcome = await options.router[request.method](request.params);
      send(socket, { type: "response", id: request.id, ...outcome });
    } catch (error) {
      log.error("request failed", { method: request.method, error });
      send(socket, {
        type: "response",
        id: request.id,
        ok: false,
        error: { code: "internal", message: "The daemon could not complete this request." },
      });
    }
  };

  const accept = (socket: WebSocket) => {
    let authed = false;
    const helloTimer = setTimeout(
      () => socket.close(CloseCode.helloTimeout, "hello timeout"),
      HELLO_TIMEOUT_MS,
    );

    const authenticate = (message: ClientMessage) => {
      if (message.type !== "hello") {
        socket.close(CloseCode.unauthorized, "hello first");
      } else if (!tokensMatch(options.token, message.token)) {
        log.warn("rejected websocket token");
        socket.close(CloseCode.unauthorized, "unauthorized");
      } else if (message.protocolVersion !== PROTOCOL_VERSION) {
        log.warn("rejected protocol version", { version: message.protocolVersion });
        socket.close(CloseCode.versionMismatch, `daemon speaks v${PROTOCOL_VERSION}`);
      } else {
        authed = true;
        clearTimeout(helloTimer);
        welcome(socket, message);
        log.info("client connected", { resumed: Boolean(message.resume), clients: clients.size });
      }
    };

    socket.on("message", (data: RawData, isBinary: boolean) => {
      const message = isBinary ? undefined : parseClientMessage(data);
      if (!message) {
        socket.close(CloseCode.badMessage, "bad message");
      } else if (!authed) {
        authenticate(message);
      } else if (message.type === "request") {
        void answer(socket, message);
      }
    });

    socket.on("close", (code: number) => {
      clearTimeout(helloTimer);
      if (clients.delete(socket)) log.info("client disconnected", { code, clients: clients.size });
    });
    socket.on("error", (error) => log.warn("websocket error", { error }));
  };

  const heartbeat = setInterval(() => {
    for (const socket of clients) send(socket, { type: "heartbeat" });
  }, HEARTBEAT_INTERVAL_MS);

  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(options.port ?? 0, LOOPBACK, () => resolve());
  });
  const address = http.address();
  if (address === null || typeof address === "string") throw new Error("expected a TCP address");
  const { port } = address;
  log.info("listening", { host: LOOPBACK, port });

  const publish = (event: DaemonEvent) => {
    const entry = events.append(event);
    for (const socket of clients) send(socket, { type: "event", ...entry });
  };

  const close = async () => {
    clearInterval(heartbeat);
    for (const socket of wss.clients) socket.close(GOING_AWAY, "daemon stopping");
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  };

  return { port, publish, close };
}
