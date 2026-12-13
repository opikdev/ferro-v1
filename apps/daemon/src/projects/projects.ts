import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { access } from "node:fs/promises";

import { ProjectId } from "@ferro/protocol/ids";
import type {
  AddFix,
  AddResult,
  Inspection,
  Project,
  ProjectConfig,
  ProjectConfigChange,
  Suggestion,
  TileColour,
} from "@ferro/protocol/projects";

import type { Environment } from "../env/environment.ts";
import type { Logger } from "../log.ts";
import { Refused } from "../server/router.ts";
import { readProjectConfig, writeProjectConfig } from "./config.ts";
import { gitSays, hasGit, installDeveloperTools, type Git } from "./git.ts";
import { defaultBranch, inspectFolder, rootCommit, type Found } from "./inspect.ts";
import type { ProjectStore, StoredProject } from "./store.ts";
import { suggestProjects } from "./suggestions.ts";
import { leastUsedColour, tileLetters } from "./tiles.ts";

const FIRST_COMMIT_MESSAGE = "Initial commit";

export interface ProjectServiceOptions {
  store: ProjectStore;
  git: Git;
  environment: Promise<Environment>;
  ferroHome: string;
  log: Logger;
}

export type LocateResult =
  | { ok: true; project: Project }
  | { ok: false; reason: "differentRepository" | "notRepository" };

export interface ProjectChange {
  name?: string | undefined;
  colour?: TileColour | undefined;
  letters?: string | undefined;
}

type ProjectEvents = { changed: [Project[]] };

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

const failed = (path: string, detail: string): Inspection => ({ kind: "gitFailed", path, detail });

/** The user's projects: adding with every fix git needs, setup settings, and moves. */
export class ProjectService extends EventEmitter<ProjectEvents> {
  #options: ProjectServiceOptions;

  constructor(options: ProjectServiceOptions) {
    super();
    this.#options = options;
  }

  /** Projects in use, each checked for a folder that went missing. */
  async list(): Promise<Project[]> {
    return Promise.all(this.#options.store.active().map((stored) => this.#toProject(stored)));
  }

  async suggest(): Promise<Suggestion[]> {
    const { env, home } = await this.#options.environment;
    const added = new Set(this.#options.store.active().map((project) => project.path));
    return suggestProjects({
      env,
      home,
      ferroHome: this.#options.ferroHome,
      git: this.#options.git,
      added,
    });
  }

  async inspect(path: string): Promise<Inspection> {
    return this.#describe(await this.#find(path));
  }

  async add(path: string, fix?: AddFix): Promise<AddResult> {
    if (fix) {
      const problem = await this.#fix(path, fix);
      if (problem) return { ok: false, inspection: problem };
    }
    const found = await this.#find(path);
    if (found.kind !== "repository") return { ok: false, inspection: this.#describe(found) };
    const { repository } = found;
    const { store } = this.#options;
    const known = store.find(repository.root, repository.folder);
    if (known && !known.removedAt) {
      return { ok: false, inspection: { kind: "existing", projectId: known.id, name: known.name } };
    }

    const now = new Date().toISOString();
    if (known) {
      store.update(known.id, { removedAt: null, path: repository.root, ...repository.folder });
      store.touch(known.id, now);
      this.#options.log.info("project restored", { projectId: known.id });
    } else {
      const commit = await rootCommit(repository.root, this.#options.git);
      if (!commit) {
        return { ok: false, inspection: { kind: "noCommits", root: repository.root } };
      }
      store.insert({
        id: ProjectId.parse(randomUUID()),
        name: repository.name,
        path: repository.root,
        ...repository.folder,
        defaultBranch: await defaultBranch(repository.root, this.#options.git),
        rootCommit: commit,
        colour: leastUsedColour(store.active().map((project) => project.colour)),
        letters: tileLetters(repository.name),
        addedAt: now,
      });
      this.#options.log.info("project added", { via: repository.via });
    }
    const added = store.find(repository.root, repository.folder);
    if (!added) throw new Error("the project wasn't saved");
    await this.#changed();
    return { ok: true, project: await this.#toProject(added), via: repository.via };
  }

  async installGit(): Promise<void> {
    const { env } = await this.#options.environment;
    await installDeveloperTools(env);
  }

  async update(id: ProjectId, change: ProjectChange): Promise<Project> {
    const project = this.#get(id);
    const name = change.name?.trim();
    this.#options.store.update(id, {
      ...(name ? { name } : {}),
      ...(change.colour ? { colour: change.colour } : {}),
      ...(change.letters ? { letters: change.letters.toUpperCase() } : {}),
    });
    await this.#changed();
    return this.#toProject(this.#get(project.id));
  }

  /** Archives rather than deletes, so adding the folder again brings everything back. */
  async remove(id: ProjectId): Promise<void> {
    this.#get(id);
    this.#options.store.update(id, { removedAt: new Date().toISOString() });
    await this.#changed();
  }

  /** Points a project at the folder it moved to, if that folder is the same repository. */
  async locate(id: ProjectId, path: string): Promise<LocateResult> {
    const project = this.#get(id);
    const found = await this.#find(path);
    if (found.kind !== "repository") return { ok: false, reason: "notRepository" };
    const { root, folder } = found.repository;
    if ((await rootCommit(root, this.#options.git)) !== project.rootCommit) {
      return { ok: false, reason: "differentRepository" };
    }
    this.#options.store.update(id, { path: root, ...folder });
    // Worktrees record their main checkout's path; repair points them at the new one.
    await this.#options.git(root, ["worktree", "repair"]);
    this.#options.log.info("project located", { projectId: id });
    await this.#changed();
    return { ok: true, project: await this.#toProject(this.#get(id)) };
  }

  readConfig(id: ProjectId): Promise<ProjectConfig> {
    return readProjectConfig(this.#get(id).path, this.#options.git);
  }

  async writeConfig({ projectId, ...change }: ProjectConfigChange): Promise<ProjectConfig> {
    const { path } = this.#get(projectId);
    await writeProjectConfig(path, {
      ...(change.setup !== undefined ? { setup: change.setup } : {}),
      ...(change.dev !== undefined ? { dev: change.dev } : {}),
      ...(change.copy !== undefined ? { copy: change.copy } : {}),
    });
    return readProjectConfig(path, this.#options.git);
  }

  #get(id: ProjectId): StoredProject {
    const project = this.#options.store.get(id);
    if (!project || project.removedAt)
      throw new Refused("not_found", "That project isn't in Ferro.");
    return project;
  }

  async #toProject(stored: StoredProject): Promise<Project> {
    return {
      id: stored.id,
      name: stored.name,
      path: stored.path,
      defaultBranch: stored.defaultBranch,
      rootCommit: stored.rootCommit,
      colour: stored.colour,
      letters: stored.letters,
      addedAt: stored.addedAt,
      missing: !(await exists(stored.path)),
    };
  }

  async #changed() {
    this.emit("changed", await this.list());
  }

  async #find(path: string): Promise<Found> {
    const { env } = await this.#options.environment;
    if (!(await hasGit(env))) return { kind: "gitMissing" };
    return inspectFolder(path, this.#options.git);
  }

  #describe(found: Found): Inspection {
    if (found.kind !== "repository") return found;
    const { root, name, via, folder } = found.repository;
    const known = this.#options.store.find(root, folder);
    if (known && !known.removedAt)
      return { kind: "existing", projectId: known.id, name: known.name };
    return { kind: "repository", root, name, via, ...(known ? { restores: known.id } : {}) };
  }

  /** Applies the fix the user pressed; returns what went wrong, if anything did. */
  async #fix(path: string, fix: AddFix): Promise<Inspection | undefined> {
    const { git } = this.#options;
    if (fix === "trust") {
      const result = await git(path, ["config", "--global", "--add", "safe.directory", path]);
      return result.exitCode === 0 ? undefined : failed(path, result.stderr.trim());
    }
    if (fix === "initGit") {
      const init = await git(path, ["init"]);
      if (init.exitCode !== 0) return failed(path, init.stderr.trim());
    }
    // Worktrees need a commit to branch from; an empty one adds nothing of the user's.
    const commit = await git(path, ["commit", "--allow-empty", "--message", FIRST_COMMIT_MESSAGE]);
    if (commit.exitCode === 0) return undefined;
    const detail = gitSays(commit, "tell me who you are")
      ? "Git needs your name and email before it can commit. Set them with git config --global user.name and user.email."
      : commit.stderr.trim();
    return failed(path, detail);
  }
}
