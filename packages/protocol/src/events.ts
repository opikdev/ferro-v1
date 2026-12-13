import { z } from "zod";

/**
 * A browser WebSocket can't see protocol pings, so the daemon sends this one to let the client
 * detect a half-open connection.
 */
export const HEARTBEAT_INTERVAL_MS = 10_000;

export const DaemonEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("daemon.heartbeat"), at: z.iso.datetime() }),
]);
export type DaemonEvent = z.infer<typeof DaemonEvent>;

export const Seq = z.number().int().positive();

export const SequencedEvent = z.object({ seq: Seq, event: DaemonEvent });
export type SequencedEvent = z.infer<typeof SequencedEvent>;
