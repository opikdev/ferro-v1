import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import type { ConfiguredCommand, ProjectConfig } from "@ferro/protocol/projects";
import { z } from "zod";

import { guessSetup, importFromOtherApps } from "./config-imports.ts";
import type { Git } from "./git.ts";

const PROJECT_FILE = ".ferro/project.json";
const LOCAL_FILE = ".ferro/project.local.json";
const INCLUDE_FILE = ".worktreeinclude";
/** Config files are small; a bigger one is not what it claims to be. */
const MAX_CONFIG_BYTES = 256 * 1024;
/** Enough ignored files to tick from; a repo with more has build output, not secrets. */
const MAX_IGNORED_FILES = 200;
const JSON_INDENT = 2;

const Commands = z.looseObject({ setup: z.string().optional(), dev: z.string().optional() });
type Commands = z.infer<typeof Commands>;

export interface CommandsChange {
  setup?: string | null;
  dev?: string | null;
  copy?: string[];
}

const reader = (root: string) => async (file: string) => {
  try {
    const path = join(root, file);
    const info = await lstat(path);
    if (!info.isFile() || info.size > MAX_CONFIG_BYTES) return undefined;
    return await readFile(path, "utf8");
  } catch {
    return undefined;
  }
};

const commandsIn = (text: string | undefined): Commands => {
  if (text === undefined) return {};
  try {
    return Commands.parse(JSON.parse(text));
  } catch {
    return {};
  }
};

const includeLines = (text: string | undefined) =>
  (text ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));

const configured = (
  command: string | undefined,
  origin: ConfiguredCommand["origin"],
  file?: string,
): ConfiguredCommand | undefined =>
  command?.trim() ? { command: command.trim(), origin, ...(file ? { file } : {}) } : undefined;

async function ignoredFiles(root: string, git: Git): Promise<string[]> {
  const result = await git(root, [
    "ls-files",
    "--others",
    "--ignored",
    "--exclude-standard",
    "--directory",
  ]);
  if (result.exitCode !== 0) return [];
  return result.stdout
    .split("\n")
    .filter((line) => line && !line.endsWith("/"))
    .slice(0, MAX_IGNORED_FILES);
}

/**
 * The project's setup settings: ours, overridden per machine by the local file; failing those,
 * another app's file; failing that, a guess from the lockfile. Nothing is written by reading.
 */
export async function readProjectConfig(root: string, git: Git): Promise<ProjectConfig> {
  const read = reader(root);
  const [shared, local, include, ignored] = await Promise.all([
    read(PROJECT_FILE).then(commandsIn),
    read(LOCAL_FILE).then(commandsIn),
    read(INCLUDE_FILE),
    ignoredFiles(root, git),
  ]);
  let setup = configured(local.setup, "local") ?? configured(shared.setup, "ferro");
  let dev = configured(local.dev, "local") ?? configured(shared.dev, "ferro");
  if (!setup && !dev) {
    const imported = await importFromOtherApps(read);
    setup = configured(imported?.setup, "imported", imported?.file);
    dev = configured(imported?.dev, "imported", imported?.file);
  }
  if (!setup) {
    const guess = await guessSetup(read);
    setup = configured(guess?.setup, "guessed", guess?.file);
  }
  return {
    ...(setup ? { setup } : {}),
    ...(dev ? { dev } : {}),
    copy: includeLines(include),
    ignoredFiles: ignored,
  };
}

const writeText = async (path: string, text: string) => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
};

/** Saves to the shared files, keeping keys other versions of Ferro may have added. */
export async function writeProjectConfig(root: string, change: CommandsChange) {
  const read = reader(root);
  if (change.setup !== undefined || change.dev !== undefined) {
    const current = commandsIn(await read(PROJECT_FILE));
    const next: Record<string, unknown> = { ...current };
    for (const key of ["setup", "dev"] as const) {
      const value = change[key];
      if (value === null) delete next[key];
      else if (value !== undefined) next[key] = value;
    }
    await writeText(join(root, PROJECT_FILE), `${JSON.stringify(next, null, JSON_INDENT)}\n`);
  }
  if (change.copy !== undefined) {
    const text = change.copy.length > 0 ? `${change.copy.join("\n")}\n` : "";
    await writeText(join(root, INCLUDE_FILE), text);
  }
}
