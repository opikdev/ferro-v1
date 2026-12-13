import { z } from "zod";

import { TerminalId } from "./ids.ts";

export const AgentId = z.enum(["claude", "codex", "antigravity"]);
export type AgentId = z.infer<typeof AgentId>;

/** How the copy in use was installed, which decides how it updates. */
export const InstallKind = z.enum(["native", "homebrew", "npm", "other"]);
export type InstallKind = z.infer<typeof InstallKind>;

export const AgentAction = z.enum(["install", "signIn", "update"]);
export type AgentAction = z.infer<typeof AgentAction>;

const Version = z.string().min(1);

/** What the last check found. A check that timed out is `unknown`, never `signedOut`. */
export const AgentStatus = z.discriminatedUnion("status", [
  z.object({ status: z.literal("checking") }),
  z.object({ status: z.literal("notInstalled") }),
  z.object({ status: z.literal("tooOld"), version: Version, minimum: Version }),
  /** Found, but `--version` failed: usually a broken install or a missing runtime. */
  z.object({ status: z.literal("broken"), detail: z.string() }),
  z.object({ status: z.literal("signedOut"), version: Version }),
  z.object({
    status: z.literal("ready"),
    version: Version,
    account: z.string().optional(),
    /** The subscription, such as Max or Pro, when the agent says. */
    plan: z.string().optional(),
    /** Signed in with an API key: billed by usage rather than a plan. */
    apiKey: z.boolean(),
    signInEndsAt: z.iso.datetime().optional(),
  }),
  z.object({ status: z.literal("unknown"), version: Version, detail: z.string() }),
]);
export type AgentStatus = z.infer<typeof AgentStatus>;

/** An install, sign-in or update the user started; it outlives the sheet that shows it. */
export const AgentTask = z.object({
  action: AgentAction,
  terminalId: TerminalId,
  command: z.string(),
  state: z.enum(["running", "failed", "succeeded"]),
});
export type AgentTask = z.infer<typeof AgentTask>;

export const AgentCopy = z.object({ path: z.string(), kind: InstallKind });
export type AgentCopy = z.infer<typeof AgentCopy>;

export const Agent = z.object({
  id: AgentId,
  status: AgentStatus,
  /** What Install runs, shown before it does. */
  installCommand: z.string(),
  /** The copy Ferro runs, when one is installed. */
  copy: AgentCopy.optional(),
  /** Other installed copies, by real path. */
  otherCopies: z.array(z.string()),
  customPath: z.string().optional(),
  /** The copy is in a folder the user's shell PATH lacks; Ferro uses its full path anyway. */
  outsideShellPath: z.boolean(),
  /** A release newer than the copy in use, when there is one. */
  newerVersion: Version.optional(),
  task: AgentTask.optional(),
  /** Output of the last check, for Details. */
  lastCheck: z.string().optional(),
});
export type Agent = z.infer<typeof Agent>;
