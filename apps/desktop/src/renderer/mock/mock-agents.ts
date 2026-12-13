import { AgentId, type Agent, type AgentAction, type AgentStatus } from "@ferro/protocol/agents";
import type { DaemonEvent } from "@ferro/protocol/events";
import type { TerminalId } from "@ferro/protocol/ids";

import { MOCK_INSTALL_COMMANDS, MOCK_VERSIONS, mockAgent, readyStatus } from "./fixtures.ts";
import { MockRefusal, type MockHandlers } from "./mock-handlers.ts";
import type { MockTerminals } from "./mock-terminals.ts";

export interface MockAgentOptions {
  agents?: Partial<Record<AgentId, Agent>> | undefined;
  /** Installs end on a yes/no question, as some installers do. */
  installAsks?: boolean | undefined;
  /** Installs fail as they do offline. */
  installFails?: boolean | undefined;
}

const OFFLINE_LINES = ["Downloading installer…", "curl: (6) Could not resolve host: claude.ai"];
const OFFLINE_EXIT_CODE = 6;

const SIGN_IN_URL = "https://accounts.example.com/oauth/authorize?client=cli&code_challenge=x7Fq";

const TASK_LINES: Record<AgentAction, (id: AgentId) => string[]> = {
  install: (id) => [
    "Downloading installer…",
    `Installing ${id} ${MOCK_VERSIONS[id]}…`,
    "✔ Installed to ~/.local/bin",
  ],
  signIn: (id) => [
    "Opening your browser to sign in…",
    `If it didn't open, visit: ${SIGN_IN_URL}`,
    ...(id === "codex" ? ["Then enter this one-time code: WXYZ-4821"] : []),
  ],
  update: (id) => ["Checking for updates…", `Updating to ${MOCK_VERSIONS[id]}…`, "✔ Up to date"],
};

const MOCK_COMMANDS: Record<AgentId, Record<AgentAction, string>> = {
  claude: {
    install: MOCK_INSTALL_COMMANDS.claude,
    signIn: "~/.local/bin/claude auth login",
    update: "~/.local/bin/claude update",
  },
  codex: {
    install: MOCK_INSTALL_COMMANDS.codex,
    signIn: "/opt/homebrew/bin/codex login",
    update: "brew upgrade --cask codex",
  },
  antigravity: {
    install: MOCK_INSTALL_COMMANDS.antigravity,
    signIn: "~/.local/bin/agy acp --login",
    update: "~/.local/bin/agy update",
  },
};

const DEFAULT_AGENTS: Record<AgentId, Agent> = {
  claude: mockAgent("claude", readyStatus("claude", { account: "you@example.com", plan: "Max" })),
  codex: mockAgent("codex", { status: "signedOut", version: MOCK_VERSIONS.codex }),
  antigravity: mockAgent("antigravity", { status: "notInstalled" }),
};

type AgentHandlers = Pick<
  MockHandlers,
  "agents.list" | "agents.check" | "agents.run" | "agents.setPath"
>;

/** Agents whose installs and sign-ins play out in fake terminals. */
export function createMockAgents(
  options: MockAgentOptions,
  terminals: MockTerminals,
  emit: (event: DaemonEvent) => void,
): AgentHandlers {
  const agents = new Map(
    AgentId.options.map((id) => [id, options.agents?.[id] ?? DEFAULT_AGENTS[id]]),
  );
  const agent = (id: AgentId) => {
    const found = agents.get(id);
    if (!found) throw new MockRefusal("not_found", "Unknown agent.");
    return found;
  };
  const setAgent = (next: Agent) => {
    agents.set(next.id, next);
    emit({ type: "agents.changed", agent: next });
  };
  const endTask = (terminalId: TerminalId, state: "succeeded" | "failed", status?: AgentStatus) => {
    for (const each of agents.values()) {
      if (each.task?.terminalId !== terminalId) continue;
      const task = { ...each.task, state };
      setAgent(status ? mockAgent(each.id, status, { ...each, status, task }) : { ...each, task });
    }
  };
  terminals.onStop((terminalId) => endTask(terminalId, "failed"));

  const finish = (terminalId: TerminalId, id: AgentId, action: AgentAction) => {
    terminals.exit(terminalId, 0);
    endTask(
      terminalId,
      "succeeded",
      action === "install"
        ? { status: "signedOut", version: MOCK_VERSIONS[id] }
        : readyStatus(id, id === "antigravity" ? {} : { account: "you@example.com" }),
    );
  };

  const play = (terminalId: TerminalId, id: AgentId, action: AgentAction) => {
    if (action === "install" && options.installFails) {
      terminals.play(
        terminalId,
        OFFLINE_LINES.map((line) => `${line}\r\n`),
        () => {
          terminals.exit(terminalId, OFFLINE_EXIT_CODE);
          endTask(terminalId, "failed");
        },
      );
      return;
    }
    const lines = [`$ ${MOCK_COMMANDS[id][action]}`, ...TASK_LINES[action](id)];
    // agy shows a link, then waits for the code the browser gives back.
    const prompt =
      action === "signIn" && id === "antigravity"
        ? "Paste the authorization code here: "
        : action === "install" && options.installAsks
          ? "Add ~/.local/bin to your PATH? [y/N] "
          : undefined;
    terminals.play(
      terminalId,
      lines.map((line) => `${line}\r\n`),
      () =>
        prompt
          ? terminals.ask(terminalId, prompt, () => finish(terminalId, id, action))
          : finish(terminalId, id, action),
    );
  };

  return {
    "agents.list": () => AgentId.options.map(agent),
    "agents.check": ({ agent: id }) => {
      for (const each of id ? [id] : AgentId.options) setAgent(agent(each));
      return { ok: true };
    },
    "agents.run": ({ agent: id, action }) => {
      const terminalId = terminals.start();
      setAgent({
        ...agent(id),
        task: { action, terminalId, command: MOCK_COMMANDS[id][action], state: "running" },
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
  };
}
