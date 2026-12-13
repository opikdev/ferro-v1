import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { createGit } from "./git.ts";
import { defaultBranch, inspectFolder, rootCommit } from "./inspect.ts";

const env = {
  PATH: "/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin",
  HOME: tmpdir(),
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
};
const git = createGit(async () => ({ env }));
const sh = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-C", cwd, ...args], { env, stdio: "pipe" })
    .toString()
    .trim();

let root: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "ferro-inspect-")));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const repo = (name: string, { commit = true } = {}) => {
  const path = join(root, name);
  mkdirSync(path, { recursive: true });
  sh(path, "init", "-q", "-b", "main");
  if (commit) sh(path, "commit", "-q", "--allow-empty", "-m", "first");
  return path;
};

describe("inspecting a folder", () => {
  it("finds a repository at the folder", async () => {
    const path = repo("app");
    expect(await inspectFolder(path, git)).toMatchObject({
      kind: "repository",
      repository: { root: path, name: "app", via: "folder" },
    });
    expect(await defaultBranch(path, git)).toBe("main");
    expect(await rootCommit(path, git)).toMatch(/^[0-9a-f]{40}$/);
  });

  it("adds the repository a subfolder sits in", async () => {
    const path = repo("app");
    mkdirSync(join(path, "src", "deep"), { recursive: true });
    expect(await inspectFolder(join(path, "src", "deep"), git)).toMatchObject({
      kind: "repository",
      repository: { root: path, via: "parent" },
    });
  });

  it("adds a linked worktree's main checkout", async () => {
    const path = repo("app");
    const worktree = join(root, "app-feature");
    sh(path, "worktree", "add", "-q", "-b", "feature", worktree);
    expect(await inspectFolder(worktree, git)).toMatchObject({
      kind: "repository",
      repository: { root: path, via: "worktree" },
    });
  });

  it("names every case that needs the user", async () => {
    const plain = join(root, "plain");
    mkdirSync(plain);
    expect(await inspectFolder(plain, git)).toEqual({ kind: "notRepository", path: plain });

    const empty = repo("empty", { commit: false });
    expect(await inspectFolder(empty, git)).toEqual({ kind: "noCommits", root: empty });

    const bare = join(root, "bare.git");
    sh(root, "init", "-q", "--bare", bare);
    expect(await inspectFolder(bare, git)).toEqual({ kind: "bare", path: bare });

    expect(await inspectFolder(join(root, "nowhere"), git)).toMatchObject({ kind: "unreadable" });
  });

  it("treats a checkout's .git folder as the checkout", async () => {
    const path = repo("app");
    expect(await inspectFolder(join(path, ".git"), git)).toMatchObject({
      kind: "repository",
      repository: { root: path },
    });
  });
});
