import { findCopies } from "../agents/locate.ts";
import type { Env } from "../env/login-shell.ts";
import { run, type RunResult } from "../process/run.ts";

const GIT_TIMEOUT_MS = 15_000;
const XCODE_SELECT = "/usr/bin/xcode-select";
/** macOS ships a stub here that opens an installer dialog when the developer tools are missing. */
const APPLE_GIT_STUB = "/usr/bin/git";

export interface Git {
  (cwd: string, args: readonly string[]): Promise<RunResult>;
  /** The first line of output, or undefined when git failed. */
  line(cwd: string, args: readonly string[]): Promise<string | undefined>;
}

/**
 * Git with prompts off and messages in English, so its answers can be read. The env is resolved
 * per call because the login shell arrives after the daemon starts.
 */
export function createGit(environment: () => Promise<{ env: Env }>): Git {
  const git = async (cwd: string, args: readonly string[]) => {
    const { env } = await environment();
    return run("git", ["-C", cwd, ...args], {
      env: { ...env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C", GIT_OPTIONAL_LOCKS: "0" },
      timeoutMs: GIT_TIMEOUT_MS,
    });
  };
  return Object.assign(git, {
    line: async (cwd: string, args: readonly string[]) => {
      const result = await git(cwd, args);
      return result.exitCode === 0 ? result.stdout.split("\n")[0]?.trim() || undefined : undefined;
    },
  });
}

/** Whether git can run without raising Apple's installer, which a status check must never do. */
export async function hasGit(env: Env): Promise<boolean> {
  const [first] = await findCopies("git", env["PATH"] ?? "");
  if (!first) return false;
  if (first.realPath !== APPLE_GIT_STUB) return true;
  const tools = await run(XCODE_SELECT, ["-p"], { env, timeoutMs: GIT_TIMEOUT_MS });
  return tools.exitCode === 0;
}

/** Opens Apple's developer tools installer; it runs on its own after that. */
export const installDeveloperTools = (env: Env) =>
  run(XCODE_SELECT, ["--install"], { env, timeoutMs: GIT_TIMEOUT_MS });

export const gitSays = (result: RunResult, words: string) =>
  `${result.stderr}\n${result.stdout}`.toLowerCase().includes(words);
