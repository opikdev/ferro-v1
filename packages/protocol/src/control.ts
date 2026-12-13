import { z } from "zod";

/**
 * The private channel between Electron main and the daemon process (parentPort or Node IPC).
 * The token travels here, never in argv or env, so other processes can't read it.
 */
export const StartDaemon = z.object({
  type: z.literal("start"),
  token: z.string().min(32),
  home: z.string().min(1),
  /** Origins allowed to open the WebSocket: the app protocol, or the dev server in development. */
  allowedOrigins: z.array(z.string()).min(1),
  version: z.string(),
});
export type StartDaemon = z.infer<typeof StartDaemon>;

export const ParentMessage = z.discriminatedUnion("type", [
  StartDaemon,
  z.object({ type: z.literal("shutdown") }),
]);
export type ParentMessage = z.infer<typeof ParentMessage>;

export const DaemonMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("listening"), port: z.number().int().positive() }),
  z.object({
    type: z.literal("fatal"),
    reason: z.enum(["locked", "start_failed"]),
    message: z.string(),
  }),
]);
export type DaemonMessage = z.infer<typeof DaemonMessage>;
