import { z } from "zod";

export const ProjectId = z.string().min(1).brand<"ProjectId">();
export type ProjectId = z.infer<typeof ProjectId>;

export const ThreadId = z.string().min(1).brand<"ThreadId">();
export type ThreadId = z.infer<typeof ThreadId>;

export const TerminalId = z.string().min(1).brand<"TerminalId">();
export type TerminalId = z.infer<typeof TerminalId>;

export const RequestId = z.number().int().nonnegative().brand<"RequestId">();
export type RequestId = z.infer<typeof RequestId>;

/** Changes on every daemon start, so a client can tell a restart from a reconnect. */
export const DaemonInstanceId = z.uuid().brand<"DaemonInstanceId">();
export type DaemonInstanceId = z.infer<typeof DaemonInstanceId>;
