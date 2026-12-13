import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { extendPath } from "../env/environment.ts";
import { createLogger } from "../log.ts";
import { openDatabase } from "../state/database.ts";
import { createGit } from "./git.ts";
import { ProjectService } from "./projects.ts";
import { ProjectStore } from "./store.ts";

const identity = {
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
};

let root: string;
let service: ProjectService;
let db: ReturnType<typeof openDatabase>;

const make = (env: Record<string, string>) => {
  const environment = Promise.resolve({ ...extendPath(env, root), env });
  return new ProjectService({
    store: new ProjectStore(db),
    git: createGit(() => environment),
    environment,
    ferroHome: join(root, ".ferro"),
    log: createLogger(() => {}),
  });
};

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "ferro-projects-")));
  db = openDatabase(":memory:");
  service = make({
    PATH: "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin",
    HOME: root,
    GIT_CONFIG_GLOBAL: join(root, ".gitconfig"),
    ...identity,
  });
});
afterEach(() => {
  db.close();
  rmSync(root, { recursive: true, force: true });
});

const folder = (name: string) => {
  const path = join(root, name);
  mkdirSync(path, { recursive: true });
  return path;
};
const sh = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-C", cwd, ...args], {
    env: { PATH: "/usr/bin:/bin:/opt/homebrew/bin", GIT_CONFIG_GLOBAL: "/dev/null", ...identity },
    stdio: "pipe",
  })
    .toString()
    .trim();
const repo = (name: string) => {
  const path = folder(name);
  sh(path, "init", "-q", "-b", "main");
  sh(path, "commit", "-q", "--allow-empty", "-m", `start ${name}`);
  return path;
};

describe("adding projects", () => {
  it("adds a repository with its name, branch, colour and letters", async () => {
    const path = repo("my-app");
    const result = await service.add(path);
    expect(result).toMatchObject({
      ok: true,
      via: "folder",
      project: {
        name: "my-app",
        path,
        defaultBranch: "main",
        letters: "MA",
        colour: "lime",
        missing: false,
      },
    });
    const second = await service.add(repo("site"));
    expect(second).toMatchObject({ ok: true, project: { colour: "amber", letters: "S" } });
  });

  it("sets up git in a plain folder with one empty commit, staging nothing", async () => {
    const path = folder("notes");
    expect(await service.inspect(path)).toEqual({ kind: "notRepository", path });
    const result = await service.add(path, "initGit");
    expect(result).toMatchObject({ ok: true, project: { path } });
    expect(sh(path, "rev-list", "--count", "HEAD")).toBe("1");
    expect(sh(path, "ls-tree", "-r", "HEAD")).toBe("");
  });

  it("explains a failed fix in git's terms", async () => {
    const noIdentity = make({
      PATH: "/usr/bin:/bin:/opt/homebrew/bin",
      HOME: root,
      GIT_CONFIG_GLOBAL: join(root, ".gitconfig"),
      GIT_CONFIG_NOSYSTEM: "1",
      // Stops git inventing a name and email from the hostname.
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "user.useConfigOnly",
      GIT_CONFIG_VALUE_0: "true",
    });
    const path = folder("empty");
    sh(path, "init", "-q");
    expect(await noIdentity.add(path, "firstCommit")).toMatchObject({
      ok: false,
      inspection: { kind: "gitFailed", detail: expect.stringContaining("name and email") },
    });
  });

  it("recognises a project already added, by any path to it", async () => {
    const path = repo("app");
    const link = join(root, "link-to-app");
    symlinkSync(path, link);
    const added = await service.add(path);
    if (!added.ok) throw new Error("not added");
    expect(await service.add(link)).toEqual({
      ok: false,
      inspection: { kind: "existing", projectId: added.project.id, name: "app" },
    });
  });

  it("brings a removed project back with the same id", async () => {
    const path = repo("app");
    const added = await service.add(path);
    if (!added.ok) throw new Error("not added");
    await service.remove(added.project.id);
    expect(await service.list()).toEqual([]);
    expect(await service.inspect(path)).toMatchObject({
      kind: "repository",
      restores: added.project.id,
    });
    expect(await service.add(path)).toMatchObject({ ok: true, project: { id: added.project.id } });
  });
});

describe("moving and editing projects", () => {
  it("notices a missing folder and relinks it only to the same repository", async () => {
    const path = repo("app");
    const added = await service.add(path);
    if (!added.ok) throw new Error("not added");
    const moved = join(root, "moved-app");
    renameSync(path, moved);
    expect((await service.list())[0]?.missing).toBe(true);

    const other = repo("other");
    expect(await service.locate(added.project.id, other)).toEqual({
      ok: false,
      reason: "differentRepository",
    });
    expect(await service.locate(added.project.id, moved)).toMatchObject({
      ok: true,
      project: { path: moved, missing: false },
    });
  });

  it("renames and recolours, publishing the new list", async () => {
    const added = await service.add(repo("app"));
    if (!added.ok) throw new Error("not added");
    const published: string[] = [];
    service.on("changed", (list) => published.push(list[0]?.name ?? ""));
    const project = await service.update(added.project.id, { name: " Ferro ", colour: "violet" });
    expect(project).toMatchObject({ name: "Ferro", colour: "violet" });
    expect(published).toEqual(["Ferro"]);
  });
});
