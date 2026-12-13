import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { createGit } from "./git.ts";
import { suggestProjects } from "./suggestions.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-12-13T12:00:00Z");

let home: string;
let env: Record<string, string>;
beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), "ferro-suggest-")));
  env = { PATH: "/usr/bin:/bin:/opt/homebrew/bin", HOME: home, GIT_CONFIG_GLOBAL: "/dev/null" };
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

const repo = (name: string) => {
  const path = join(home, "code", name);
  mkdirSync(path, { recursive: true });
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", path, ...args], { env, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  git(
    "-c",
    "user.name=T",
    "-c",
    "user.email=t@example.com",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    "first",
  );
  return path;
};

let count = 0;
const session = (dir: string, cwd: string, daysAgo: number) => {
  mkdirSync(dir, { recursive: true });
  count += 1;
  const file = join(dir, `s${count}.jsonl`);
  writeFileSync(file, `{"type":"meta"}\n{"cwd":${JSON.stringify(cwd)},"x":1}\n`);
  const time = (NOW - daysAgo * DAY_MS) / 1000;
  utimesSync(file, time, time);
};

const claude = (cwd: string, daysAgo: number) =>
  session(join(home, ".claude", "projects", cwd.replaceAll("/", "-")), cwd, daysAgo);
const codex = (cwd: string, daysAgo: number) => {
  const day = new Date(NOW - daysAgo * DAY_MS);
  const dir = join(
    home,
    ".codex",
    "sessions",
    String(day.getFullYear()),
    String(day.getMonth() + 1).padStart(2, "0"),
    String(day.getDate()).padStart(2, "0"),
  );
  session(dir, cwd, daysAgo);
};

describe("project suggestions", () => {
  it("counts both agents' sessions toward each repository, busiest first", async () => {
    const app = repo("app");
    const site = repo("site");
    mkdirSync(join(app, "src"));
    claude(app, 1);
    claude(join(app, "src"), 2);
    codex(app, 3);
    claude(site, 40);
    claude(site, 100);

    const suggestions = await suggestProjects({
      env,
      home,
      ferroHome: join(home, ".ferro"),
      git: createGit(async () => ({ env })),
      added: new Set(),
      now: NOW,
      tempDirs: [],
    });
    expect(suggestions).toEqual([
      expect.objectContaining({ path: app, name: "app", sessions: 3, recommended: true }),
      expect.objectContaining({ path: site, sessions: 1, recommended: false }),
    ]);
  });

  it("skips the home folder, Ferro's worktrees, plain folders and projects already added", async () => {
    const app = repo("app");
    const added = repo("added");
    const plain = join(home, "notes");
    mkdirSync(plain);
    for (const cwd of [home, plain, added, join(home, ".ferro", "worktrees", "x")]) claude(cwd, 1);
    claude(app, 1);

    const suggestions = await suggestProjects({
      env,
      home,
      ferroHome: join(home, ".ferro"),
      git: createGit(async () => ({ env })),
      added: new Set([added]),
      now: NOW,
      tempDirs: [],
    });
    expect(suggestions.map((suggestion) => suggestion.path)).toEqual([app]);
  });
});
