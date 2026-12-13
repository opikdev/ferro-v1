import type { AgentId, InstallKind } from "@ferro/protocol/agents";
import type { z } from "zod";

import type { Env } from "../env/login-shell.ts";

/** What a sign-in check found. A check that couldn't finish is `unknown`, never `no`. */
export type SignIn =
  | { state: "yes"; account?: string; plan?: string; apiKey: boolean; endsAt?: string }
  | { state: "no" }
  | { state: "unknown"; detail: string };

export interface CheckContext {
  env: Env;
  home: string;
  /** macOS's `security` tool, which can say whether a Keychain item exists without reading it. */
  security: string;
}

export const SECURITY_TOOL = "/usr/bin/security";

export interface SignInCheck {
  signIn: SignIn;
  /** What the agent printed, for Details. */
  output: string;
}

interface Copy {
  path: string;
  kind: InstallKind;
}

/** Everything Ferro knows about one agent CLI: how to check it and its official commands. */
export interface AgentDriver {
  id: AgentId;
  binary: string;
  checkSignIn(path: string, context: CheckContext): Promise<SignInCheck>;
  installCommand: string;
  signInCommand(path: string): string;
  updateCommand(copy: Copy): string;
  latestVersion(kind: InstallKind): Promise<string | undefined>;
}

export const VERSION_TIMEOUT_MS = 5_000;
export const SIGN_IN_TIMEOUT_MS = 8_000;
const LATEST_TIMEOUT_MS = 5_000;

/** What a CLI says when it needs signing in; Antigravity names no single message. */
const SIGN_IN_WORDS = ["not logged in", "sign in", "log in", "login", "authenticat", "credential"];

export const asksToSignIn = (output: string) => {
  const text = output.toLowerCase();
  return SIGN_IN_WORDS.some((words) => text.includes(words));
};

/** Fetches and validates JSON; any failure is no answer, since the latest version is a hint. */
export async function fetchJson<T>(url: string, schema: z.ZodType<T>): Promise<T | undefined> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(LATEST_TIMEOUT_MS) });
    if (!response.ok) return undefined;
    const parsed = schema.safeParse(await response.json());
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export const outputOf = (result: { stdout: string; stderr: string }) =>
  [result.stdout, result.stderr].filter(Boolean).join("\n").trim();
