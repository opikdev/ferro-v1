import type { DaemonEvent } from "@ferro/protocol/events";
import { ProjectId } from "@ferro/protocol/ids";
import { folderNameProblem, parseCloneSource } from "@ferro/protocol/new-project";
import type {
  AddFix,
  AddResult,
  Inspection,
  Project,
  ProjectConfig,
  Suggestion,
  TileColour,
} from "@ferro/protocol/projects";
import { TILE_COLOURS, tileLetters } from "@ferro/protocol/projects";

import { MOCK_HOME, mockProject } from "./fixtures.ts";
import { MockRefusal, type MockHandlers } from "./mock-handlers.ts";
import type { MockTerminals } from "./mock-terminals.ts";

export interface MockProjectOptions {
  projects?: Project[] | undefined;
  suggestions?: Suggestion[] | undefined;
  /** What adding a path finds, before any fix; anything unlisted is a repository. */
  inspections?: Record<string, Inspection> | undefined;
  config?: ProjectConfig | undefined;
}

const MOCK_CODE_FOLDER = `${MOCK_HOME}/code`;
/** A clone of an address with this in it fails as a private repository would. */
const PRIVATE_MARK = "private";
const GIT_FAILED_EXIT_CODE = 128;
const PROGRESS_STEPS = [0, 18, 45, 73, 100];

const basename = (path: string) => path.replace(/\/+$/, "").split("/").at(-1) || path;

const cloneOutput = (name: string) => [
  `Cloning into '${name}'...\r\n`,
  ...PROGRESS_STEPS.map(
    (percent) => `\rReceiving objects: ${String(percent).padStart(3)}% (${percent}/100)`,
  ),
  ", done.\r\n",
  "Resolving deltas: 100% (40/40), done.\r\n",
];

const privateOutput = (source: string) => [
  `Cloning into '${parseCloneSource(source)?.name}'...\r\n`,
  "remote: Repository not found.\r\n",
  `fatal: repository 'https://github.com/${source}/' not found\r\n`,
];

/** Projects in memory: adding with its checks, clones in fake terminals, and settings. */
export function createMockProjects(
  options: MockProjectOptions,
  terminals: MockTerminals,
  emit: (event: DaemonEvent) => void,
) {
  const projects: Project[] = [...(options.projects ?? [])];
  const removed: Project[] = [];
  const inspections = new Map(Object.entries(options.inspections ?? {}));
  let config: ProjectConfig = options.config ?? { copy: [], ignoredFiles: [".env", ".env.local"] };

  const project = (id: ProjectId) => {
    const found = projects.find((each) => each.id === id);
    if (!found) throw new MockRefusal("not_found", "That project isn't in Ferro.");
    return found;
  };
  const changed = () => emit({ type: "projects.changed", projects: [...projects] });
  const taken = (path: string) =>
    projects.some((each) => each.path === path) || inspections.has(path);

  const inspect = (path: string): Inspection => {
    const listed = inspections.get(path);
    if (listed) return listed;
    const existing = projects.find((each) => each.path === path);
    if (existing) return { kind: "existing", projectId: existing.id, name: existing.name };
    const restores = removed.find((each) => each.path === path);
    return {
      kind: "repository",
      root: path,
      name: basename(path),
      via: "folder",
      ...(restores ? { restores: restores.id } : {}),
    };
  };

  const leastUsedColour = (): TileColour =>
    TILE_COLOURS.find((colour) => !projects.some((each) => each.colour === colour)) ??
    TILE_COLOURS[0];

  const add = ({ path, fix }: { path: string; fix?: AddFix | undefined }): AddResult => {
    if (fix) inspections.delete(path);
    const inspection = inspect(path);
    if (inspection.kind !== "repository") return { ok: false, inspection };
    const back = removed.findIndex((each) => each.id === inspection.restores);
    const [restored] = back >= 0 ? removed.splice(back, 1) : [];
    const added =
      restored ??
      mockProject(inspection.name, {
        id: ProjectId.parse(`project-${inspection.name}-${projects.length + removed.length}`),
        path: inspection.root,
        colour: leastUsedColour(),
        letters: tileLetters(inspection.name),
        addedAt: new Date().toISOString(),
      });
    projects.unshift(added);
    changed();
    return { ok: true, project: added, via: inspection.via };
  };

  const handlers: Pick<MockHandlers, Extract<keyof MockHandlers, `projects.${string}`>> = {
    "projects.list": () => [...projects],
    "projects.suggest": () =>
      (options.suggestions ?? []).filter(
        (each) => !projects.some((added) => added.path === each.path),
      ),
    "projects.inspect": ({ path }) => inspect(path),
    "projects.add": add,
    "projects.location": () => ({ parent: MOCK_CODE_FOLDER }),
    "projects.clone": ({ source, parent }) => {
      const name = parseCloneSource(source)?.name;
      if (!name) return { ok: false, problem: "badSource" };
      const path = `${parent}/${name}`;
      if (taken(path)) return { ok: false, problem: "exists", detail: path };
      const terminalId = terminals.start();
      const fails = source.includes(PRIVATE_MARK);
      terminals.play(terminalId, fails ? privateOutput(source) : cloneOutput(name), () =>
        terminals.exit(terminalId, fails ? GIT_FAILED_EXIT_CODE : 0),
      );
      return { ok: true, terminalId, path, name };
    },
    "projects.create": ({ name, parent }) => {
      if (folderNameProblem(name)) return { ok: false, problem: "badName" };
      const path = `${parent}/${name}`;
      if (taken(path)) return { ok: false, problem: "exists", detail: path };
      const added = add({ path });
      return added.ok ? { ok: true, project: added.project } : { ok: false, problem: "gitFailed" };
    },
    "projects.installGit": () => ({ ok: true }),
    "projects.update": ({ projectId, name, colour, letters }) => {
      const current = project(projectId);
      const next: Project = {
        ...current,
        ...(name ? { name } : {}),
        ...(colour ? { colour } : {}),
        ...(letters ? { letters: letters.toUpperCase() } : {}),
      };
      projects[projects.indexOf(current)] = next;
      changed();
      return next;
    },
    "projects.remove": ({ projectId }) => {
      const current = project(projectId);
      projects.splice(projects.indexOf(current), 1);
      removed.push(current);
      changed();
      return { ok: true };
    },
    "projects.locate": ({ projectId, path }) => {
      const current = project(projectId);
      if (inspections.get(path)?.kind === "notRepository")
        return { ok: false, reason: "notRepository" };
      if (basename(path) !== basename(current.path) && !path.includes(current.name)) {
        return { ok: false, reason: "differentRepository" };
      }
      const next = { ...current, path, missing: false };
      projects[projects.indexOf(current)] = next;
      changed();
      return { ok: true, project: next };
    },
    "projects.config.read": ({ projectId }) => {
      project(projectId);
      return config;
    },
    "projects.config.write": ({ projectId, setup, dev, copy }) => {
      project(projectId);
      const { setup: oldSetup, dev: oldDev, ...rest } = config;
      const nextSetup =
        setup === null
          ? undefined
          : setup
            ? { command: setup, origin: "ferro" as const }
            : oldSetup;
      const nextDev =
        dev === null ? undefined : dev ? { command: dev, origin: "ferro" as const } : oldDev;
      config = {
        ...rest,
        ...(nextSetup ? { setup: nextSetup } : {}),
        ...(nextDev ? { dev: nextDev } : {}),
        ...(copy ? { copy } : {}),
      };
      return config;
    },
  };
  return handlers;
}
