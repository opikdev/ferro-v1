import type { ServerMessage } from "@ferro/protocol/wire";
import { ServerMessage as ServerMessageSchema } from "@ferro/protocol/wire";
import { WebSocket } from "ws";

import { rawText } from "../server/raw-text.ts";

export const TEST_ORIGIN = "app://ferro";

export interface TestClient {
  /** Takes anything, so tests can send what a real client never would. */
  send(message: unknown): void;
  next(): Promise<ServerMessage>;
  closed: Promise<{ code: number; reason: string }>;
  close(): void;
}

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
  return {
    send: (message) => socket.send(JSON.stringify(message)),
    next: () => {
      const queued = queue.shift();
      return queued ? Promise.resolve(queued) : new Promise((resolve) => waiters.push(resolve));
    },
    closed,
    close: () => socket.close(),
  };
}
