import type { Env } from "./login-shell.ts";

const PROBE_TIMEOUT_MS = 5_000;

/**
 * Spawns one throwaway pty, proving the native module loads in this build and architecture.
 * Loaded lazily so a broken binary can't take the daemon down with it.
 */
export async function probeTerminals(env: Env): Promise<boolean> {
  const pty = await import("node-pty");
  return new Promise((resolve) => {
    const child = pty.spawn("/bin/sh", ["-c", "exit 0"], { env, cols: 80, rows: 24 });
    const timer = setTimeout(() => {
      child.kill();
      resolve(false);
    }, PROBE_TIMEOUT_MS);
    child.onExit(({ exitCode }) => {
      clearTimeout(timer);
      resolve(exitCode === 0);
    });
  });
}
