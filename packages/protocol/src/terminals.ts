import { z } from "zod";

import { TerminalId } from "./ids.ts";

export const TerminalSize = z.object({
  cols: z.number().int().min(2).max(1000),
  rows: z.number().int().min(2).max(1000),
});
export type TerminalSize = z.infer<typeof TerminalSize>;

export const TerminalSnapshot = z.object({
  id: TerminalId,
  /** Recent output, so a sheet opened late shows what it missed. */
  output: z.string(),
  exitCode: z.number().int().nullable(),
  running: z.boolean(),
});
export type TerminalSnapshot = z.infer<typeof TerminalSnapshot>;
