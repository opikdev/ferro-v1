import { z } from "zod";

import { Agent } from "./agents.ts";
import { Health } from "./health.ts";
import { TerminalId } from "./ids.ts";
import { Project } from "./projects.ts";

export const DaemonEvent = z.discriminatedUnion("type", [
  /** Sent before the daemon closes connections, so the UI shows a restart, not a failure. */
  z.object({ type: z.literal("daemon.stopping"), reason: z.enum(["shutdown", "restart"]) }),
  /** Sent when a check finishes after the welcome, such as the terminal probe. */
  z.object({ type: z.literal("daemon.health"), health: Health }),
  z.object({ type: z.literal("agents.changed"), agent: Agent }),
  z.object({ type: z.literal("projects.changed"), projects: z.array(Project) }),
  z.object({ type: z.literal("terminal.output"), terminalId: TerminalId, data: z.string() }),
  z.object({
    type: z.literal("terminal.exit"),
    terminalId: TerminalId,
    exitCode: z.number().int().nullable(),
  }),
]);
export type DaemonEvent = z.infer<typeof DaemonEvent>;

export const Seq = z.number().int().positive();

export const SequencedEvent = z.object({ seq: Seq, event: DaemonEvent });
export type SequencedEvent = z.infer<typeof SequencedEvent>;
