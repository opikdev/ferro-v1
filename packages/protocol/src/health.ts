import { z } from "zod";

import { DaemonInstanceId } from "./ids.ts";

export const Health = z.object({
  instanceId: DaemonInstanceId,
  daemonVersion: z.string(),
  pid: z.number().int().positive(),
  startedAt: z.iso.datetime(),
  uptimeMs: z.number().nonnegative(),
  /** Whether a pty could be spawned: the first proof that native modules load in this build. */
  terminals: z.enum(["checking", "ready", "failed"]),
});
export type Health = z.infer<typeof Health>;
