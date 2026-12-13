import { execFile } from "node:child_process";

import type { Logger } from "../log.ts";

const MARKER = "__FERRO_ENV__";
const TIMEOUT_MS = 5_000;
const MAX_OUTPUT_BYTES = 10 * 1024 * 1024;
const FALLBACK_SHELL = "/bin/zsh";

export type Env = Record<string, string>;

const parseEnv = (output: string): Env | undefined => {
  const start = output.indexOf(MARKER);
  const end = output.lastIndexOf(MARKER);
  if (start === -1 || end <= start) return undefined;
  const entries = output
    .slice(start + MARKER.length, end)
    .split("\0")
    .map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)])
    .filter(([key]) => key);
  return Object.fromEntries(entries);
};

/**
 * A Dock launch gets launchd's bare PATH, so claude, codex and git may be missing. Ask the user's
 * login shell for the environment their terminal has. Falls back to our own on any failure.
 */
export async function resolveLoginShellEnv(base: NodeJS.ProcessEnv, log: Logger): Promise<Env> {
  const own = Object.fromEntries(
    Object.entries(base).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  const shell = base["SHELL"] ?? FALLBACK_SHELL;
  const script = `printf '${MARKER}'; command env -0; printf '${MARKER}'`;
  try {
    const output = await new Promise<string>((resolve, reject) => {
      execFile(
        shell,
        ["-ilc", script],
        {
          env: { ...own, DISABLE_AUTO_UPDATE: "true" },
          timeout: TIMEOUT_MS,
          maxBuffer: MAX_OUTPUT_BYTES,
          encoding: "utf8",
        },
        (error, stdout) => (error ? reject(error) : resolve(stdout)),
      );
    });
    const resolved = parseEnv(output);
    if (!resolved) throw new Error("no environment in the shell's output");
    log.info("resolved login shell env", {
      shell,
      pathEntries: resolved["PATH"]?.split(":").length,
    });
    return { ...own, ...resolved };
  } catch (error) {
    log.warn("login shell env failed, using our own", { shell, error });
    return own;
  }
}
