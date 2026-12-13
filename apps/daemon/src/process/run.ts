import { spawn } from "node:child_process";

import type { Env } from "../env/login-shell.ts";

/** Enough for any status or version output; more is a runaway program. */
const MAX_OUTPUT_CHARS = 1024 * 1024;

export interface RunOptions {
  env: Env;
  timeoutMs: number;
  cwd?: string;
}

export interface RunResult {
  /** Null when the program never ran, was killed, or timed out. */
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  /** Why it never ran, such as ENOENT. */
  error?: string;
}

const append = (current: string, chunk: Buffer) =>
  current.length >= MAX_OUTPUT_CHARS ? current : current + chunk.toString("utf8");

/**
 * Runs a program to completion with no stdin, so a prompt can't hang it. On timeout the whole
 * process group is killed: a CLI that started helpers must not leave them behind.
 */
export function run(
  file: string,
  args: readonly string[],
  options: RunOptions,
): Promise<RunResult> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const child = spawn(file, args, {
      env: options.env,
      cwd: options.cwd,
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });
    const killGroup = () => {
      if (child.pid === undefined) return;
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // Already gone.
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup();
    }, options.timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => (stdout = append(stdout, chunk)));
    child.stderr.on("data", (chunk: Buffer) => (stderr = append(stderr, chunk)));
    child.once("error", (error) => {
      clearTimeout(timer);
      resolve({ exitCode: null, stdout, stderr, timedOut, error: error.message });
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      resolve({ exitCode: timedOut ? null : code, stdout, stderr, timedOut });
    });
  });
}

/** Single-quotes a value for /bin/sh, so paths with spaces survive a command line. */
export const shellQuote = (value: string) =>
  /^[\w./:=@-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`;
