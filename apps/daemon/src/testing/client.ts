import type { DaemonEvent } from "@ferro/protocol/events";
import type { ServerMessage } from "@ferro/protocol/wire";
import { ServerMessage as ServerMessageSchema } from "@ferro/protocol/wire";
import { WebSocket } from "ws";

import { rawText } from "../server/raw-text.ts";

export const TEST_ORIGIN = "app://ferro";

export interface TestClient {
  /** Takes anything, so tests can send what a real client never would. */
  send(message: unknown): void;
  next(): Promise<ServerMessage>;
  /** Skips other messages until an event of this type arrives. */
  nextEvent<T extends DaemonEvent["type"]>(type: T): Promise<Extract<DaemonEvent, { type: T }>>;
  closed: Promise<{ code: number; reason: string }>;
  close(): void;
}

const isEventOf = <T extends DaemonEvent["type"]>(
  event: DaemonEvent,
  type: T,
): event is Extract<DaemonEvent, { type: T }> => event.type === type;

/** A WebSocket client that queues server messages so tests can await them in order. */
export async function connect(port: number, origin = TEST_ORIGIN): Promise<TestClient> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/rpc`, { origin });
  const queue: ServerMessage[] = [];
  const waiters: ((message: ServerMessage) => void)[] = [];
  socket.on("message", (data) => {
    const message = ServerMessageSchema.parse(JSON.parse(rawText(data)));
    const waiter = waiters.shift();
    if (waiter) waiter(message);
    else queue.push(message);
  });
  const closed = new Promise<{ code: number; reason: string }>((resolve) => {
    socket.on("close", (code, reason) => resolve({ code, reason: reason.toString() }));
  });
  await new Promise<void>((resolve, reject) => {
    socket.once("open", () => resolve());
    socket.once("error", reject);
  });
  const next = (): Promise<ServerMessage> => {
    const queued = queue.shift();
    return queued ? Promise.resolve(queued) : new Promise((resolve) => waiters.push(resolve));
  };
  const nextEvent = async <T extends DaemonEvent["type"]>(
    type: T,
  ): Promise<Extract<DaemonEvent, { type: T }>> => {
    const message = await next();
    if (message.type === "event" && isEventOf(message.event, type)) return message.event;
    return nextEvent(type);
  };
  return {
    send: (message) => socket.send(JSON.stringify(message)),
    next,
    nextEvent,
    closed,
    close: () => socket.close(),
  };
}
