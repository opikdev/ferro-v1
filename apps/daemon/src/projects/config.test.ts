import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { readProjectConfig, writeProjectConfig } from "./config.ts";
import { createGit } from "./git.ts";

const env = { PATH: "/usr/bin:/bin:/opt/homebrew/bin", GIT_CONFIG_GLOBAL: "/dev/null" };
const git = createGit(async () => ({ env }));

let root: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "ferro-config-")));
  execFileSync("git", ["-C", root, "init", "-q"], { env });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const file = (name: string, text: string) => {
  mkdirSync(dirname(join(root, name)), { recursive: true });
  writeFileSync(join(root, name), text);
};

describe("project setup settings", () => {
  it("guesses setup from the lockfile when nothing names it", async () => {
    file("pnpm-lock.yaml", "lockfileVersion: 9\n");
    expect(await readProjectConfig(root, git)).toMatchObject({
      setup: { command: "pnpm install", origin: "guessed", file: "pnpm-lock.yaml" },
      copy: [],
    });
  });

  it.each([
    ["conductor.json", JSON.stringify({ scripts: { setup: "bun i", run: "bun dev" } })],
    [
      "t3.json",
      JSON.stringify({
        scripts: [
          { name: "Dev", command: "bun dev", icon: "play" },
          { name: "Setup", command: "bun i", runOnWorktreeCreate: true },
        ],
      }),
    ],
    ["orca.yaml", "scripts:\n  setup: |\n    bun i\n  run: bun dev\n"],
    [".superset/config.json", JSON.stringify({ setup: ["bun i"], run: ["bun dev"] })],
    [
      ".codex/environments/environment.toml",
      '[setup]\nscript = "bun i"\n\n[[actions]]\nname = "Dev"\ncommand = "bun dev"\n',
    ],
    [
      "paseo.json",
      JSON.stringify({ worktree: { setup: ["bun i"] }, scripts: { dev: { command: "bun dev" } } }),
    ],
  ])("imports setup and dev from %s", async (name, text) => {
    file(name, text);
    file("pnpm-lock.yaml", "");
    expect(await readProjectConfig(root, git)).toMatchObject({
      setup: { command: "bun i", origin: "imported", file: name },
      dev: { command: "bun dev", origin: "imported", file: name },
    });
  });

  it("prefers ours, with the local file winning per machine, and skips broken files", async () => {
    file("conductor.json", "{ not json");
    file(".ferro/project.json", JSON.stringify({ setup: "pnpm i", dev: "pnpm dev" }));
    file(".ferro/project.local.json", JSON.stringify({ dev: "pnpm dev --port 4000" }));
    expect(await readProjectConfig(root, git)).toMatchObject({
      setup: { command: "pnpm i", origin: "ferro" },
      dev: { command: "pnpm dev --port 4000", origin: "local" },
    });
  });

  it("offers gitignored files to copy and saves the choices", async () => {
    file(".gitignore", ".env\nnode_modules/\n");
    file(".env", "KEY=1\n");
    file("node_modules/x/index.js", "");
    file(".ferro/project.json", JSON.stringify({ setup: "old", future: true }));
    expect((await readProjectConfig(root, git)).ignoredFiles).toEqual([".env"]);

    await writeProjectConfig(root, { setup: null, dev: "pnpm dev", copy: [".env"] });
    expect(JSON.parse(readFileSync(join(root, ".ferro/project.json"), "utf8"))).toEqual({
      future: true,
      dev: "pnpm dev",
    });
    expect(await readProjectConfig(root, git)).toMatchObject({
      dev: { command: "pnpm dev", origin: "ferro" },
      copy: [".env"],
    });
  });
});
