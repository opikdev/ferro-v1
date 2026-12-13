import { open, readdir, realpath, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, join, sep } from "node:path";

import type { Suggestion } from "@ferro/protocol/projects";

import type { Env } from "../env/login-shell.ts";
import type { Git } from "./git.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 90;
const BUSY_DAYS = 30;
/** Sessions in the last BUSY_DAYS that make a folder worth ticking for the user. */
const BUSY_SESSIONS = 3;
const MAX_SUGGESTIONS = 12;
/** A session names its folder in its first lines; Codex's first line alone can pass 20 KB. */
const HEADER_BYTES = 64 * 1024;
/** Folding folders runs git once each; a few at a time keeps the machine responsive. */
const GIT_CONCURRENCY = 8;
const SYSTEM_TEMP_DIRS = [tmpdir(), "/tmp", "/private/tmp", "/var/folders", "/private/var/folders"];
const CWD_PATTERN = /"cwd":("(?:[^"\\]|\\.)*")/;

interface Session {
  cwd: string;
  usedAt: number;
}

export interface SuggestionSources {
  env: Env;
  home: string;
  ferroHome: string;
  git: Git;
  /** Paths already added, which aren't suggested again. */
  added: ReadonlySet<string>;
  now?: number;
  /** Scratch folders, never projects; tests swap them to work inside the system's. */
  tempDirs?: readonly string[];
}

async function readCwd(file: string): Promise<string | undefined> {
  const handle = await open(file, "r").catch(() => undefined);
  if (!handle) return undefined;
  try {
    const buffer = Buffer.alloc(HEADER_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEADER_BYTES, 0);
    const match = CWD_PATTERN.exec(buffer.toString("utf8", 0, bytesRead));
    return match?.[1] ? String(JSON.parse(match[1])) : undefined;
  } catch {
    return undefined;
  } finally {
    await handle.close();
  }
}

async function sessionsIn(files: readonly string[], since: number): Promise<Session[]> {
  const found = await Promise.all(
    files.map(async (file) => {
      const info = await stat(file).catch(() => undefined);
      if (!info || info.mtimeMs < since) return undefined;
      const cwd = await readCwd(file);
      return cwd ? { cwd, usedAt: info.mtimeMs } : undefined;
    }),
  );
  return found.filter((session) => session !== undefined);
}

const list = (dir: string) => readdir(dir).catch((): string[] => []);

/** Claude Code keeps one folder per project, one JSONL file per session. */
async function claudeSessions(root: string, since: number): Promise<Session[]> {
  const projects = join(root, "projects");
  const dirs = await list(projects);
  const files = await Promise.all(
    dirs.map(async (dir) =>
      (await list(join(projects, dir)))
        .filter((name) => name.endsWith(".jsonl"))
        .map((name) => join(projects, dir, name)),
    ),
  );
  return sessionsIn(files.flat(), since);
}

/** Codex files sessions by day, so only the recent days' folders are read. */
async function codexSessions(root: string, since: number, now: number): Promise<Session[]> {
  const days = Array.from({ length: Math.ceil((now - since) / DAY_MS) + 1 }, (_, index) => {
    const day = new Date(now - index * DAY_MS);
    return join(
      root,
      "sessions",
      String(day.getFullYear()),
      String(day.getMonth() + 1).padStart(2, "0"),
      String(day.getDate()).padStart(2, "0"),
    );
  });
  const files = await Promise.all(
    days.map(async (dir) =>
      (await list(dir)).filter((name) => name.endsWith(".jsonl")).map((name) => join(dir, name)),
    ),
  );
  return sessionsIn(files.flat(), since);
}

async function inBatches<T, R>(items: readonly T[], size: number, task: (item: T) => Promise<R>) {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += size) {
    // oxlint-disable-next-line no-await-in-loop -- batches bound how many git processes run at once
    results.push(...(await Promise.all(items.slice(start, start + size).map(task))));
  }
  return results;
}

/** The main checkout a session's folder belongs to, so worktrees and subfolders count for it. */
async function mainCheckout(cwd: string, git: Git): Promise<string | undefined> {
  const real = await realpath(cwd).catch(() => undefined);
  if (!real) return undefined;
  const common = await git.line(real, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  if (!common) return undefined;
  if (basename(common) === ".git") return join(common, "..");
  return (await git.line(real, ["rev-parse", "--is-bare-repository"])) === "true"
    ? undefined
    : git.line(real, ["rev-parse", "--show-toplevel"]);
}

const isInside = (path: string, dir: string) => path === dir || path.startsWith(dir + sep);

/** Folders the user's agents worked in lately, busiest first, as projects to add. */
export async function suggestProjects(sources: SuggestionSources): Promise<Suggestion[]> {
  const { env, home, ferroHome, git, added } = sources;
  const now = sources.now ?? Date.now();
  const since = now - HISTORY_DAYS * DAY_MS;
  const claudeRoot = env["CLAUDE_CONFIG_DIR"] ?? join(home, ".claude");
  const codexRoot = env["CODEX_HOME"] ?? join(home, ".codex");
  const sessions = (
    await Promise.all([claudeSessions(claudeRoot, since), codexSessions(codexRoot, since, now)])
  ).flat();

  const tempDirs = sources.tempDirs ?? SYSTEM_TEMP_DIRS;
  const excludedInside = [...tempDirs, join(home, "Downloads"), ferroHome];
  const cwds = [...new Set(sessions.map((session) => session.cwd))].filter(
    (cwd) => cwd !== home && cwd !== homedir() && !excludedInside.some((dir) => isInside(cwd, dir)),
  );
  const roots = new Map(
    await inBatches(
      cwds,
      GIT_CONCURRENCY,
      async (cwd) => [cwd, await mainCheckout(cwd, git)] as const,
    ),
  );

  const busySince = now - BUSY_DAYS * DAY_MS;
  const byRoot = new Map<string, { sessions: number; busy: number; lastUsed: number }>();
  for (const session of sessions) {
    const root = roots.get(session.cwd);
    if (!root || added.has(root) || root === home) continue;
    if (excludedInside.some((dir) => isInside(root, dir))) continue;
    const entry = byRoot.get(root) ?? { sessions: 0, busy: 0, lastUsed: 0 };
    entry.sessions += 1;
    if (session.usedAt >= busySince) entry.busy += 1;
    entry.lastUsed = Math.max(entry.lastUsed, session.usedAt);
    byRoot.set(root, entry);
  }

  return [...byRoot.entries()]
    .toSorted(([, a], [, b]) => b.sessions - a.sessions || b.lastUsed - a.lastUsed)
    .slice(0, MAX_SUGGESTIONS)
    .map(([path, entry]) => ({
      path,
      name: basename(path),
      sessions: entry.sessions,
      lastUsedAt: new Date(entry.lastUsed).toISOString(),
      recommended: entry.busy >= BUSY_SESSIONS,
    }));
}
