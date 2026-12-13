import { realpath, stat } from "node:fs/promises";
import { basename, dirname } from "node:path";

import type { AddedVia, Inspection } from "@ferro/protocol/projects";

import { gitSays, type Git } from "./git.ts";
import type { FolderIdentity } from "./store.ts";

interface Repository {
  root: string;
  name: string;
  via: AddedVia;
  folder: FolderIdentity;
}

/** What a folder is before Ferro's own records are consulted. */
export type Found =
  | { kind: "repository"; repository: Repository }
  | Exclude<Inspection, { kind: "repository" | "existing" }>;

const GIT_DIR_NAME = ".git";

async function folderIdentity(path: string): Promise<FolderIdentity> {
  const info = await stat(path, { bigint: true });
  return { device: info.dev.toString(), inode: info.ino.toString() };
}

const unreadable = (path: string, error: unknown): Found => ({
  kind: "unreadable",
  path,
  detail: error instanceof Error ? error.message : String(error),
});

/**
 * Finds the repository a folder belongs to: the folder itself, the repository it sits inside, or
 * a linked worktree's main checkout. Each answer other than a repository names what to fix.
 */
export async function inspectFolder(path: string, git: Git): Promise<Found> {
  let real: string;
  try {
    real = await realpath(path);
    if (!(await stat(real)).isDirectory()) return unreadable(path, "It isn't a folder.");
  } catch (error) {
    return unreadable(path, error);
  }

  const inside = await git(real, ["rev-parse", "--is-inside-work-tree"]);
  if (inside.exitCode !== 0) {
    if (gitSays(inside, "dubious ownership")) return { kind: "untrusted", path: real };
    if (gitSays(inside, "not a git repository")) return { kind: "notRepository", path: real };
    return { kind: "unreadable", path: real, detail: inside.error ?? inside.stderr.trim() };
  }
  if (inside.stdout.trim() !== "true") {
    if ((await git.line(real, ["rev-parse", "--is-bare-repository"])) === "true") {
      return { kind: "bare", path: real };
    }
    // Inside a checkout's .git folder: the checkout is what was meant.
    const gitDir = await git.line(real, ["rev-parse", "--absolute-git-dir"]);
    return gitDir && basename(gitDir) === GIT_DIR_NAME
      ? inspectFolder(dirname(gitDir), git)
      : { kind: "notRepository", path: real };
  }

  const [top, gitDir, commonDir] = await Promise.all([
    git.line(real, ["rev-parse", "--show-toplevel"]),
    git.line(real, ["rev-parse", "--absolute-git-dir"]),
    git.line(real, ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
  ]);
  if (!top || !gitDir || !commonDir) {
    return { kind: "unreadable", path: real, detail: "Git couldn't read this repository." };
  }

  let root = top;
  let via: AddedVia = top === real ? "folder" : "parent";
  if (gitDir !== commonDir) {
    // Worktrees of a bare repository have no main checkout to add.
    if (basename(commonDir) !== GIT_DIR_NAME) return { kind: "bare", path: commonDir };
    root = dirname(commonDir);
    via = "worktree";
  }

  const hasCommit = await git(root, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
  if (hasCommit.exitCode !== 0) return { kind: "noCommits", root };

  return {
    kind: "repository",
    repository: { root, name: basename(root), via, folder: await folderIdentity(root) },
  };
}

const ORIGIN_PREFIX = "origin/";
const FALLBACK_BRANCH = "main";

/** origin's default branch, else the branch checked out. */
export async function defaultBranch(root: string, git: Git): Promise<string> {
  const remote = await git.line(root, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]);
  if (remote?.startsWith(ORIGIN_PREFIX)) return remote.slice(ORIGIN_PREFIX.length);
  return (await git.line(root, ["branch", "--show-current"])) ?? FALLBACK_BRANCH;
}

/** The repository's first commit, its identity wherever the folder moves; the lowest on a tie. */
export async function rootCommit(root: string, git: Git): Promise<string | undefined> {
  const result = await git(root, ["rev-list", "--max-parents=0", "HEAD"]);
  if (result.exitCode !== 0) return undefined;
  return result.stdout.split("\n").filter(Boolean).toSorted()[0];
}
