import { z } from "zod";

import { Seq, SequencedEvent } from "./events.ts";
import { Health } from "./health.ts";
import { DaemonInstanceId, RequestId } from "./ids.ts";
import { MethodName } from "./methods.ts";

export const ErrorCode = z.enum([
  "bad_message",
  "unauthorized",
  "version_mismatch",
  "unknown_method",
  "invalid_params",
  "not_found",
  "internal",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const RpcError = z.object({ code: ErrorCode, message: z.string() });
export type RpcError = z.infer<typeof RpcError>;

/** First message on every connection; anything else first closes the socket. */
export const Hello = z.object({
  type: z.literal("hello"),
  protocolVersion: z.number().int(),
  token: z.string().min(1),
  /** Where the client left off; the daemon replays from there or asks for a snapshot. */
  resume: z
    .object({ instanceId: DaemonInstanceId, afterSeq: z.number().int().nonnegative() })
    .optional(),
});
export type Hello = z.infer<typeof Hello>;

export const Request = z.object({
  type: z.literal("request"),
  id: RequestId,
  method: MethodName,
  params: z.unknown(),
});
export type Request = z.infer<typeof Request>;

export const ClientMessage = z.discriminatedUnion("type", [Hello, Request]);
export type ClientMessage = z.infer<typeof ClientMessage>;

export const Welcome = z.object({
  type: z.literal("welcome"),
  protocolVersion: z.number().int(),
  health: Health,
  /** Highest sequence number so far; 0 before any event. */
  lastSeq: z.number().int().nonnegative(),
  /** True when the gap since `afterSeq` was too old to replay: refetch state instead. */
  snapshotRequired: z.boolean(),
});
export type Welcome = z.infer<typeof Welcome>;

export const Response = z.discriminatedUnion("ok", [
  z.object({
    type: z.literal("response"),
    id: RequestId,
    ok: z.literal(true),
    result: z.unknown(),
  }),
  z.object({ type: z.literal("response"), id: RequestId, ok: z.literal(false), error: RpcError }),
]);
export type Response = z.infer<typeof Response>;

export const EventMessage = SequencedEvent.extend({ type: z.literal("event"), seq: Seq });
export type EventMessage = z.infer<typeof EventMessage>;

/**
 * A browser WebSocket can't see protocol pings, so the daemon sends this to let the client detect a
 * half-open connection. It is not an event: it has no sequence number and is never replayed.
 */
export const HEARTBEAT_INTERVAL_MS = 10_000;
export const Heartbeat = z.object({ type: z.literal("heartbeat") });

export const ServerMessage = z.union([Welcome, Response, EventMessage, Heartbeat]);
export type ServerMessage = z.infer<typeof ServerMessage>;

/** WebSocket close codes in the private 4000–4999 range. */
export const CloseCode = {
  badMessage: 4000,
  unauthorized: 4001,
  versionMismatch: 4002,
  helloTimeout: 4003,
} as const;
