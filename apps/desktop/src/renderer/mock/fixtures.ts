import { Agent, AgentStatus, type AgentId } from "@ferro/protocol/agents";
import { Health } from "@ferro/protocol/health";
import { Project, Suggestion } from "@ferro/protocol/projects";

const MOCK_STARTED_AT = "2026-12-13T09:00:00.000Z";

/** Parsed, not just typed: a fixture that drifts from the protocol fails at load and in tests. */
export const mockHealth = (overrides: Partial<Health> = {}): Health =>
  Health.parse({
    instanceId: "00000000-0000-4000-8000-000000000001",
    daemonVersion: "0.1.0-mock",
    pid: 4242,
    startedAt: MOCK_STARTED_AT,
    uptimeMs: 0,
    terminals: "ready",
    ...overrides,
  });

const MOCK_HOME = "/Users/you";

const AGENT_DEFAULTS: Record<AgentId, Omit<Agent, "status">> = {
  claude: {
    id: "claude",
    copy: { path: `${MOCK_HOME}/.local/bin/claude`, kind: "native" },
    otherCopies: [],
    outsideShellPath: false,
  },
  codex: {
    id: "codex",
    copy: { path: "/opt/homebrew/bin/codex", kind: "homebrew" },
    otherCopies: [],
    outsideShellPath: false,
  },
  antigravity: {
    id: "antigravity",
    copy: { path: `${MOCK_HOME}/.local/bin/agy`, kind: "native" },
    otherCopies: [],
    outsideShellPath: false,
  },
};

export const MOCK_VERSIONS: Record<AgentId, string> = {
  claude: "2.1.346",
  codex: "0.177.4",
  antigravity: "1.5.30",
};

export const mockAgent = (
  id: AgentId,
  status: AgentStatus,
  overrides: Partial<Agent> = {},
): Agent => {
  const { copy, ...rest } = AGENT_DEFAULTS[id];
  return Agent.parse({
    ...rest,
    ...(status.status === "notInstalled" ? {} : { copy }),
    status,
    ...overrides,
  });
};

export const readyStatus = (
  id: AgentId,
  extra: Partial<Extract<AgentStatus, { status: "ready" }>> = {},
) => AgentStatus.parse({ status: "ready", version: MOCK_VERSIONS[id], apiKey: false, ...extra });

export const mockProject = (name: string, overrides: Partial<Project> = {}): Project =>
  Project.parse({
    id: `project-${name}`,
    name,
    path: `${MOCK_HOME}/code/${name}`,
    defaultBranch: "main",
    rootCommit: `root-${name}`,
    colour: "lime",
    letters: name.slice(0, 1).toUpperCase(),
    addedAt: MOCK_STARTED_AT,
    missing: false,
    ...overrides,
  });

export const mockSuggestion = (
  name: string,
  sessions: number,
  recommended = sessions >= 3,
): Suggestion =>
  Suggestion.parse({
    path: `${MOCK_HOME}/code/${name}`,
    name,
    sessions,
    lastUsedAt: MOCK_STARTED_AT,
    recommended,
  });
