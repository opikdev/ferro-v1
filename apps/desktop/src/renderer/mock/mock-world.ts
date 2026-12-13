import { AgentId, type Agent, type AgentAction, type AgentStatus } from "@ferro/protocol/agents";
import type { DaemonEvent } from "@ferro/protocol/events";
import { ProjectId, TerminalId } from "@ferro/protocol/ids";
import type { MethodName, MethodParams, MethodResult } from "@ferro/protocol/methods";
import type {
  Inspection,
  Project,
  ProjectConfig,
  Suggestion,
  TileColour,
} from "@ferro/protocol/projects";
import { TILE_COLOURS } from "@ferro/protocol/projects";
import type { TerminalSnapshot } from "@ferro/protocol/terminals";
import type { ErrorCode } from "@ferro/protocol/wire";

import { MOCK_VERSIONS, mockAgent, mockProject, readyStatus } from "./fixtures.ts";

/** The words of a refusal, as the daemon sends them. */
export class MockRefusal extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface MockWorldOptions {
  firstRunFinished?: boolean;
  agents?: Partial<Record<AgentId, Agent>>;
  projects?: Project[];
  suggestions?: Suggestion[];
  /** What adding a path finds, before any fix; anything unlisted is a repository. */
  inspections?: Record<string, Inspection>;
  config?: ProjectConfig;
  /** How long between lines of a task's output. */
  lineMs?: number;
}

export type MockHandlers = {
  [M in MethodName]: (params: MethodParams<M>) => MethodResult<M> | Promise<MethodResult<M>>;
};

interface MockTerminal {
  output: string;
  exitCode: number | null;
  /** A sign-in that waits for a pasted code before it finishes. */
  waitingForInput?: () => void;
}

const DEFAULT_LINE_MS = 350;
const SIGN_IN_URL = "https://accounts.example.com/oauth/authorize?client=cli&code_challenge=x7Fq";

const TASK_LINES: Record<AgentAction, (id: AgentId) => string[]> = {
  install: (id) => [
    "Downloading installer…",
    `Installing ${id} ${MOCK_VERSIONS[id]}…`,
    "✔ Installed to ~/.local/bin",
  ],
  signIn: () => ["Opening your browser to sign in…", `If it didn't open, visit: ${SIGN_IN_URL}`],
  update: (id) => ["Checking for updates…", `Updating to ${MOCK_VERSIONS[id]}…`, "✔ Up to date"],
};

const COMMANDS: Record<AgentId, Record<AgentAction, string>> = {
  claude: {
    install: "curl -fsSL https://claude.ai/install.sh | bash",
    signIn: "~/.local/bin/claude auth login",
    update: "~/.local/bin/claude update",
  },
  codex: {
    install: "curl -fsSL https://chatgpt.com/codex/install.sh | sh",
    signIn: "/opt/homebrew/bin/codex login",
    update: "brew upgrade --cask codex",
  },
  antigravity: {
    install: "curl -fsSL https://antigravity.google/cli/install.sh | bash",
    signIn: "~/.local/bin/agy acp --login",
    update: "~/.local/bin/agy update",
  },
};

const DEFAULT_AGENTS: Record<AgentId, Agent> = {
  claude: mockAgent("claude", readyStatus("claude", { account: "you@example.com", plan: "Max" })),
  codex: mockAgent("codex", { status: "signedOut", version: MOCK_VERSIONS.codex }),
  antigravity: mockAgent("antigravity", { status: "notInstalled" }),
};

const basename = (path: string) => path.replace(/\/+$/, "").split("/").at(-1) || path;

/** An in-memory daemon state: agents whose tasks play out in fake terminals, and projects. */
export function createMockWorld(options: MockWorldOptions, emit: (event: DaemonEvent) => void) {
  const lineMs = options.lineMs ?? DEFAULT_LINE_MS;
  let firstRunFinished = options.firstRunFinished ?? false;
  const agents = new Map(
    AgentId.options.map((id) => [id, options.agents?.[id] ?? DEFAULT_AGENTS[id]]),
  );
  const projects: Project[] = [...(options.projects ?? [])];
  const removed: Project[] = [];
  const inspections = new Map(Object.entries(options.inspections ?? {}));
  const terminals = new Map<TerminalId, MockTerminal>();
  let config: ProjectConfig = options.config ?? { copy: [], ignoredFiles: [".env", ".env.local"] };
  let nextId = 0;

  const agent = (id: AgentId) => {
    const found = agents.get(id);
    if (!found) throw new MockRefusal("not_found", "Unknown agent.");
    return found;
  };
  const setAgent = (next: Agent) => {
    agents.set(next.id, next);
    emit({ type: "agents.changed", agent: next });
  };
  const project = (id: ProjectId) => {
    const found = projects.find((each) => each.id === id);
    if (!found) throw new MockRefusal("not_found", "That project isn't in Ferro.");
    return found;
  };
  const changedProjects = () => emit({ type: "projects.changed", projects: [...projects] });

  const write = (terminalId: TerminalId, data: string) => {
    const terminal = terminals.get(terminalId);
    if (!terminal) return;
    terminal.output += data;
    emit({ type: "terminal.output", terminalId, data });
  };
  const finish = (terminalId: TerminalId, id: AgentId, action: AgentAction) => {
    const terminal = terminals.get(terminalId);
    if (!terminal) return;
    terminal.exitCode = 0;
    emit({ type: "terminal.exit", terminalId, exitCode: 0 });
    const current = agent(id);
    const status: AgentStatus =
      action === "install"
        ? { status: "signedOut", version: MOCK_VERSIONS[id] }
        : readyStatus(id, id === "antigravity" ? {} : { account: "you@example.com" });
    const { task, ...rest } = current;
    setAgent(
      mockAgent(id, status, {
        ...rest,
        status,
        ...(task ? { task: { ...task, state: "succeeded" } } : {}),
      }),
    );
  };

  const play = (terminalId: TerminalId, id: AgentId, action: AgentAction) => {
    const lines = [`$ ${COMMANDS[id][action]}`, ...TASK_LINES[action](id)];
    lines.forEach((line, index) =>
      setTimeout(() => write(terminalId, `${line}\r\n`), index * lineMs),
    );
    const afterLines = lines.length * lineMs;
    if (action === "signIn" && id === "antigravity") {
      // agy shows a link, then waits for the code the browser gives back.
      setTimeout(() => {
        write(terminalId, "Paste the authorization code here: ");
        const terminal = terminals.get(terminalId);
        if (terminal) terminal.waitingForInput = () => finish(terminalId, id, action);
      }, afterLines);
      return;
    }
    setTimeout(() => finish(terminalId, id, action), afterLines + lineMs);
  };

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

  const handlers: MockHandlers = {
    "daemon.health": () => {
      throw new Error("served by the mock daemon");
    },
    "setup.state": () => ({ firstRunFinished }),
    "setup.finish": () => {
      firstRunFinished = true;
      return { firstRunFinished };
    },

    "agents.list": () => AgentId.options.map(agent),
    "agents.check": ({ agent: id }) => {
      for (const each of id ? [id] : AgentId.options) setAgent(agent(each));
      return { ok: true };
    },
    "agents.run": ({ agent: id, action }) => {
      nextId += 1;
      const terminalId = TerminalId.parse(`terminal-${nextId}`);
      terminals.set(terminalId, { output: "", exitCode: null });
      setAgent({
        ...agent(id),
        task: { action, terminalId, command: COMMANDS[id][action], state: "running" },
      });
      play(terminalId, id, action);
      return { terminalId };
    },
    "agents.setPath": ({ agent: id, path }) => {
      const { customPath: _old, ...rest } = agent(id);
      const next: Agent = { ...rest, ...(path ? { customPath: path } : {}) };
      setAgent(next);
      return next;
    },

    "terminal.read": ({ terminalId }): TerminalSnapshot => {
      const terminal = terminals.get(terminalId);
      if (!terminal) throw new MockRefusal("not_found", "That terminal has closed.");
      return {
        id: terminalId,
        output: terminal.output,
        exitCode: terminal.exitCode,
        running: terminal.exitCode === null,
      };
    },
    "terminal.input": ({ terminalId, data }) => {
      const terminal = terminals.get(terminalId);
      write(terminalId, data.replaceAll("\r", "\r\n"));
      if (terminal?.waitingForInput && data.includes("\r")) {
        const done = terminal.waitingForInput;
        delete terminal.waitingForInput;
        setTimeout(done, lineMs);
      }
      return { ok: true };
    },
    "terminal.resize": () => ({ ok: true }),
    "terminal.stop": ({ terminalId }) => {
      const terminal = terminals.get(terminalId);
      if (terminal && terminal.exitCode === null) {
        terminal.exitCode = 130;
        emit({ type: "terminal.exit", terminalId, exitCode: 130 });
        for (const each of agents.values()) {
          if (each.task?.terminalId === terminalId) {
            setAgent({ ...each, task: { ...each.task, state: "failed" } });
          }
        }
      }
      return { ok: true };
    },

    "projects.list": () => [...projects],
    "projects.suggest": () =>
      (options.suggestions ?? []).filter(
        (each) => !projects.some((added) => added.path === each.path),
      ),
    "projects.inspect": ({ path }) => inspect(path),
    "projects.add": ({ path, fix }) => {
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
          letters: inspection.name.slice(0, 1).toUpperCase(),
          addedAt: new Date().toISOString(),
        });
      projects.unshift(added);
      changedProjects();
      return { ok: true, project: added, via: inspection.via };
    },
    "projects.installGit": () => ({ ok: true }),
    "projects.update": ({ projectId, name, colour, letters }) => {
      const index = projects.indexOf(project(projectId));
      const current = project(projectId);
      const next: Project = {
        ...current,
        ...(name ? { name } : {}),
        ...(colour ? { colour } : {}),
        ...(letters ? { letters: letters.toUpperCase() } : {}),
      };
      projects[index] = next;
      changedProjects();
      return next;
    },
    "projects.remove": ({ projectId }) => {
      const current = project(projectId);
      projects.splice(projects.indexOf(current), 1);
      removed.push(current);
      changedProjects();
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
      changedProjects();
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
