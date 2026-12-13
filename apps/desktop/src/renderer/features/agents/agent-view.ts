import type { Agent, AgentAction, AgentId } from "@ferro/protocol/agents";

/**
 * Agents go by the account people know, since few know the programs. Setup and pickers are the
 * only places that name them; the rest of the UI says Ask or Agent.
 */
export const AGENT_NAMES: Record<AgentId, string> = {
  claude: "Claude",
  codex: "ChatGPT",
  antigravity: "Gemini",
};

/** The program Ferro runs, beside the name for people who know it. */
export const AGENT_TOOLS: Record<AgentId, string> = {
  claude: "Claude Code",
  codex: "Codex",
  antigravity: "Antigravity",
};

/** Said before setup, so people pick the one they already have. */
const NEEDS: Record<AgentId, string> = {
  claude: "Uses your Claude Pro or Max plan",
  codex: "Uses your ChatGPT plan",
  antigravity: "Uses your Google account",
};

export type Tone = "muted" | "progress" | "attention" | "destructive";

export type RowButton =
  | { kind: "run"; action: AgentAction; label: string; quiet?: boolean }
  | { kind: "cancel"; label: "Cancel" }
  | { kind: "retry"; label: "Retry" };

export interface AgentView {
  line: string;
  tone: Tone;
  /** Shown only after a moment, so fast checks don't flash. */
  revealLate?: boolean;
  button?: RowButton;
  /** In place of a button while a task runs by itself: a spinner and this word. */
  working?: string;
  /** Counts toward Continue: ready, or a check that couldn't finish. */
  usable: boolean;
  ready: boolean;
}

const WORKING = { install: "Installing", update: "Updating" } as const;

/** Under the name while an install or update runs, which the spinner beside it already names. */
const TAKES = "Takes about a minute";

/** Its sign-in page shows a code to paste back, rather than finishing by itself. */
export const PASTES_CODE: ReadonlySet<Agent["id"]> = new Set(["antigravity"]);

const FAILED: Record<AgentAction, string> = {
  install: "Couldn't install",
  signIn: "Couldn't sign in",
  update: "Couldn't update",
};

export const TASK_TITLES: Record<AgentAction, (name: string) => string> = {
  install: (name) => `Install ${name}`,
  signIn: (name) => `Sign in to ${name}`,
  update: (name) => `Update ${name}`,
};

/** An API key in the environment wins over the plan, and bills every request. */
const API_KEY = "Using an API key, billed per use";

const DAY_MS = 24 * 60 * 60 * 1000;

const endsIn = (endsAt: string, now: number) => {
  const days = Math.max(0, Math.ceil((Date.parse(endsAt) - now) / DAY_MS));
  if (days === 0) return "Sign-in ends today";
  return days === 1 ? "Sign-in ends tomorrow" : `Sign-in ends in ${days} days`;
};

const run = (action: AgentAction, label: string, quiet = false): RowButton => ({
  kind: "run",
  action,
  label,
  ...(quiet ? { quiet } : {}),
});

/**
 * Setup says only what to do next: no versions, and no optional update. Settings, which is where
 * people go to look closer, gets the full line.
 */
export function briefView(agent: Agent): AgentView {
  const view = agentView(agent);
  const { status } = agent;
  if (agent.task?.state === "running" || (agent.task?.state === "failed" && !view.ready))
    return view;
  if (status.status === "notInstalled" || status.status === "signedOut")
    return { ...view, line: NEEDS[agent.id], tone: "muted" };
  if (status.status === "tooOld") return { ...view, line: "Needs an update" };
  if (status.status === "ready") {
    if (status.apiKey) return { line: API_KEY, tone: "attention", usable: true, ready: true };
    const line = [status.account, status.plan].filter(Boolean).join(" · ") || "Ready";
    return { line, tone: "muted", usable: true, ready: true };
  }
  return view;
}

/** The one status line and the one button that moves an agent forward. */
export function agentView(agent: Agent, now = Date.now()): AgentView {
  const { status, task } = agent;
  if (task?.state === "running") {
    // Signing in waits on the user in the browser, so it can be called off; installs finish alone.
    if (task.action === "signIn") {
      return {
        line: PASTES_CODE.has(agent.id)
          ? "Sign in on the page, then paste its code"
          : "Finish in your browser",
        tone: "muted",
        button: { kind: "cancel", label: "Cancel" },
        usable: false,
        ready: false,
      };
    }
    return {
      line: TAKES,
      tone: "muted",
      working: WORKING[task.action],
      usable: false,
      ready: false,
    };
  }
  const failedTask = task?.state === "failed" && status.status !== "ready";
  if (failedTask) {
    return {
      line: FAILED[task.action],
      tone: "destructive",
      button: run(task.action, "Try again"),
      usable: false,
      ready: false,
    };
  }

  switch (status.status) {
    case "checking":
      return { line: "Checking…", tone: "muted", revealLate: true, usable: false, ready: false };
    case "notInstalled":
      return {
        line: "Not installed",
        tone: "muted",
        button: run("install", "Install"),
        usable: false,
        ready: false,
      };
    case "tooOld":
      return {
        line: `${status.version} · Ferro needs ${status.minimum} or newer`,
        tone: "attention",
        button: run("update", "Update"),
        usable: false,
        ready: false,
      };
    case "broken":
      return {
        line: "Installed, but it didn't start",
        tone: "destructive",
        button: run("install", "Reinstall"),
        usable: false,
        ready: false,
      };
    case "signedOut":
      return {
        line: "Not signed in",
        tone: "attention",
        button: run("signIn", "Sign in"),
        usable: false,
        ready: false,
      };
    case "unknown":
      return {
        line: "Couldn't check sign-in. It may still work.",
        tone: "attention",
        button: { kind: "retry", label: "Retry" },
        usable: true,
        ready: false,
      };
    case "ready": {
      const who = status.apiKey ? API_KEY : (status.account ?? "Signed in");
      const parts = [status.version, who];
      if (status.signInEndsAt) parts.push(endsIn(status.signInEndsAt, now));
      if (agent.newerVersion) parts.push("Update available");
      return {
        line: parts.join(" · "),
        tone: status.apiKey ? "attention" : "muted",
        ...(agent.newerVersion ? { button: run("update", "Update", true) } : {}),
        usable: true,
        ready: true,
      };
    }
  }
}

const KIND_NAMES = {
  native: "Official installer",
  homebrew: "Homebrew",
  npm: "npm",
  other: "Other",
} as const;

/** What Details shows: where the agent lives and what the last check said. */
export function agentDetails(agent: Agent): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [
    { label: "Runs", value: AGENT_TOOLS[agent.id] },
  ];
  if (agent.copy) {
    rows.push({ label: "Using", value: agent.copy.path });
    rows.push({ label: "Installed with", value: KIND_NAMES[agent.copy.kind] });
  }
  if (agent.otherCopies.length > 0)
    rows.push({ label: "Also found", value: agent.otherCopies.join("\n") });
  if (agent.outsideShellPath && agent.copy) {
    rows.push({
      label: "Note",
      value:
        "This folder isn't on your shell's PATH. Ferro uses the full path, so it still works here.",
    });
  }
  if (agent.status.status === "ready" && agent.status.apiKey) {
    rows.push({
      label: "Billing",
      value:
        "An API key in your environment is used instead of your plan. Remove it to use your plan.",
    });
  }
  if (agent.status.status === "ready" && agent.status.plan)
    rows.push({ label: "Plan", value: agent.status.plan });
  if (agent.id === "antigravity") {
    rows.push({
      label: "Note",
      value: "Google's Gemini CLI isn't used. Antigravity signs in with the same Google account.",
    });
  }
  return rows;
}
