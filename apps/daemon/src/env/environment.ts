import { homedir } from "node:os";
import { delimiter, join } from "node:path";

import type { Logger } from "../log.ts";
import { resolveLoginShellEnv, type Env } from "./login-shell.ts";

/**
 * Where the agents' official installers and package managers put programs. A shell whose rc
 * files skip one of these still gets its programs found.
 */
const knownBinDirs = (home: string) => [
  join(home, ".local", "bin"),
  "/opt/homebrew/bin",
  "/usr/local/bin",
  join(home, ".npm-global", "bin"),
  join(home, ".claude", "local"),
  join(home, ".volta", "bin"),
  join(home, ".bun", "bin"),
];

export interface Environment {
  /** The login shell's environment, PATH extended with the known folders. */
  env: Env;
  /** PATH as the user's shell has it, to tell them when a program sits outside it. */
  shellPath: readonly string[];
  home: string;
}

export function extendPath(env: Env, home: string): Environment {
  const shellPath = (env["PATH"] ?? "").split(delimiter).filter(Boolean);
  const extra = knownBinDirs(home).filter((dir) => !shellPath.includes(dir));
  return {
    env: { ...env, PATH: [...shellPath, ...extra].join(delimiter) },
    shellPath,
    home,
  };
}

/** Resolved once per daemon: the login shell is slow, and its answer doesn't change meanwhile. */
export async function loadEnvironment(base: NodeJS.ProcessEnv, log: Logger): Promise<Environment> {
  const env = await resolveLoginShellEnv(base, log);
  return extendPath(env, env["HOME"] ?? homedir());
}
