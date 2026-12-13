import { EventEmitter } from "node:events";
import { constants } from "node:fs";
import { access, realpath } from "node:fs/promises";
import { dirname } from "node:path";

import {
  AgentId,
  type Agent,
  type AgentAction,
  type AgentStatus,
  type InstallKind,
} from "@ferro/protocol/agents";
import type { TerminalId } from "@ferro/protocol/ids";
import { z } from "zod";

import type { Environment } from "../env/environment.ts";
import type { Logger } from "../log.ts";
import { run } from "../process/run.ts";
import { Refused } from "../server/router.ts";
import type { Settings } from "../state/database.ts";
import type { Terminals } from "../terminals/terminals.ts";
import { antigravity } from "./antigravity.ts";
import { claude } from "./claude.ts";
import { codex } from "./codex.ts";
import { MINIMUM_VERSIONS } from "./compat.ts";
import { outputOf, SECURITY_TOOL, VERSION_TIMEOUT_MS, type AgentDriver } from "./driver.ts";
import { findCopies, installKind, type FoundCopy } from "./locate.ts";
import { compareVersions, parseVersion } from "./version.ts";

const DRIVERS: Record<AgentId, AgentDriver> = { claude, codex, antigravity };
const LATEST_TTL_MS = 24 * 60 * 60 * 1000;
/**
 * How often an agent is checked while its installer or sign-in runs, so the row turns ready as
 * soon as the agent is, even if the user leaves the command running.
 */
const TASK_RECHECK_MS = 4_000;
/** Details shows the end of a check's output; the start of a long one rarely helps. */
const DETAIL_CHARS = 4_000;
const PATHS_KEY = "agents.paths";
const CustomPaths = z.partialRecord(AgentId, z.string());

interface Version {
  copy: FoundCopy;
  version: string | undefined;
  output: string;
}

type AgentEvents = { changed: [Agent] };

export interface AgentServiceOptions {
  environment: Promise<Environment>;
  settings: Settings;
  terminals: Terminals;
  log: Logger;
  security?: string;
  /** Looks up the newest release; tests stub it to stay off the network. */
  latestVersion?: (id: AgentId, kind: InstallKind) => Promise<string | undefined>;
}

const tail = (text: string) => text.slice(-DETAIL_CHARS);

const isExecutable = (path: string) =>
  access(path, constants.X_OK).then(
    () => true,
    () => false,
  );

/** Checks the three agents and runs their install, sign-in and update commands. */
export class AgentService extends EventEmitter<AgentEvents> {
  #options: AgentServiceOptions;
  #agents = new Map<AgentId, Agent>();
  #checks = new Map<AgentId, Promise<void>>();
  #latest = new Map<string, { version: string | undefined; at: number }>();
  #rechecks = new Map<AgentId, ReturnType<typeof setInterval>>();

  constructor(options: AgentServiceOptions) {
    super();
    this.#options = options;
    const paths = this.#customPaths();
    for (const id of AgentId.options) {
      this.#agents.set(id, {
        id,
        status: { status: "checking" },
        installCommand: DRIVERS[id].installCommand,
        otherCopies: [],
        outsideShellPath: false,
        ...(paths[id] ? { customPath: paths[id] } : {}),
      });
    }
    options.terminals.on("exit", (terminalId, exitCode) => this.#taskEnded(terminalId, exitCode));
  }

  list(): Agent[] {
    return AgentId.options.map((id) => this.#get(id));
  }

  /** Checks one agent or all; a check already running is joined, not repeated. */
  async check(id?: AgentId): Promise<void> {
    const ids = id ? [id] : AgentId.options;
    await Promise.all(ids.map((agent) => this.#checkOnce(agent)));
  }

  async run(id: AgentId, action: AgentAction): Promise<TerminalId> {
    const agent = this.#get(id);
    const driver = DRIVERS[id];
    const command =
      action === "install"
        ? driver.installCommand
        : agent.copy
          ? action === "signIn"
            ? driver.signInCommand(agent.copy.path)
            : driver.updateCommand(agent.copy)
          : undefined;
    if (!command) throw new Refused("not_found", "Install it first.");
    const { env, home } = await this.#options.environment;
    const terminalId = await this.#options.terminals.start({ command, env, cwd: home });
    this.#options.log.info("agent task started", { agent: id, action });
    this.#update(id, { task: { action, terminalId, command, state: "running" } });
    clearInterval(this.#rechecks.get(id));
    this.#rechecks.set(
      id,
      setInterval(() => void this.check(id), TASK_RECHECK_MS),
    );
    return terminalId;
  }

  close() {
    for (const timer of this.#rechecks.values()) clearInterval(timer);
    this.#rechecks.clear();
  }

  async setPath(id: AgentId, path: string | null): Promise<Agent> {
    const paths = this.#customPaths();
    if (path) paths[id] = path;
    else delete paths[id];
    this.#options.settings.set(PATHS_KEY, paths);
    const { customPath: _dropped, ...rest } = this.#get(id);
    this.#set({ ...rest, ...(path ? { customPath: path } : {}) });
    await this.check(id);
    return this.#get(id);
  }

  #customPaths() {
    return this.#options.settings.get(PATHS_KEY, CustomPaths) ?? {};
  }

  #get(id: AgentId): Agent {
    const agent = this.#agents.get(id);
    if (!agent) throw new Error(`unknown agent ${id}`);
    return agent;
  }

  #set(agent: Agent) {
    this.#agents.set(agent.id, agent);
    this.emit("changed", agent);
  }

  #update(id: AgentId, change: Partial<Agent>) {
    this.#set({ ...this.#get(id), ...change });
  }

  #checkOnce(id: AgentId): Promise<void> {
    const running = this.#checks.get(id);
    if (running) return running;
    const check = this.#check(id)
      .catch((error: unknown) => {
        this.#options.log.error("agent check failed", { agent: id, error });
        const previous = this.#get(id).status;
        const version = "version" in previous ? previous.version : undefined;
        if (version)
          this.#update(id, { status: { status: "unknown", version, detail: String(error) } });
      })
      .finally(() => this.#checks.delete(id));
    this.#checks.set(id, check);
    return check;
  }

  async #copies(id: AgentId, environment: Environment): Promise<FoundCopy[]> {
    const custom = this.#get(id).customPath;
    if (custom) {
      if (!(await isExecutable(custom))) return [];
      const real = await realpath(custom).catch(() => custom);
      return [{ path: custom, realPath: real, dir: dirname(custom) }];
    }
    return findCopies(DRIVERS[id].binary, environment.env["PATH"] ?? "");
  }

  async #check(id: AgentId) {
    const environment = await this.#options.environment;
    const { env, home } = environment;
    const copies = await this.#copies(id, environment);
    if (copies.length === 0) {
      const lastCheck = this.#get(id).customPath ? "No program at this path." : undefined;
      const { copy: _copy, lastCheck: _last, ...rest } = this.#get(id);
      this.#set({
        ...rest,
        status: { status: "notInstalled" },
        otherCopies: [],
        outsideShellPath: false,
        ...(lastCheck ? { lastCheck } : {}),
      });
      return;
    }

    const minimum = MINIMUM_VERSIONS[id] ?? "0.0.0";
    const versions: Version[] = await Promise.all(
      copies.map(async (copy) => {
        const result = await run(copy.path, ["--version"], { env, timeoutMs: VERSION_TIMEOUT_MS });
        return { copy, version: parseVersion(result.stdout), output: outputOf(result) };
      }),
    );
    const fits = versions.find(({ version }) => version && compareVersions(version, minimum) >= 0);
    const chosen = fits ?? versions.find(({ version }) => version) ?? versions[0];
    if (!chosen) return;
    const kind: InstallKind = installKind(chosen.copy.realPath, home);
    const placement = {
      copy: { path: chosen.copy.path, kind },
      otherCopies: copies.filter((copy) => copy !== chosen.copy).map((copy) => copy.realPath),
      outsideShellPath: !environment.shellPath.includes(chosen.copy.dir),
    };

    let status: AgentStatus;
    let lastCheck = chosen.output;
    if (!chosen.version) {
      status = { status: "broken", detail: chosen.output || "It printed no version." };
    } else if (!fits) {
      status = { status: "tooOld", version: chosen.version, minimum };
    } else {
      const security = this.#options.security ?? SECURITY_TOOL;
      const { signIn, output } = await DRIVERS[id].checkSignIn(chosen.copy.path, {
        env,
        home,
        security,
      });
      lastCheck = output;
      status =
        signIn.state === "yes"
          ? {
              status: "ready",
              version: chosen.version,
              apiKey: signIn.apiKey,
              ...(signIn.account ? { account: signIn.account } : {}),
              ...(signIn.plan ? { plan: signIn.plan } : {}),
              ...(signIn.endsAt ? { signInEndsAt: signIn.endsAt } : {}),
            }
          : signIn.state === "no"
            ? { status: "signedOut", version: chosen.version }
            : { status: "unknown", version: chosen.version, detail: signIn.detail };
    }
    this.#update(id, { ...placement, status, lastCheck: tail(lastCheck) });
    void this.#refreshLatest(id, kind);
  }

  async #refreshLatest(id: AgentId, kind: InstallKind) {
    const key = `${id}:${kind}`;
    const cached = this.#latest.get(key);
    let version = cached?.version;
    if (!cached || Date.now() - cached.at > LATEST_TTL_MS) {
      const lookup =
        this.#options.latestVersion ?? ((agent, of) => DRIVERS[agent].latestVersion(of));
      version = await lookup(id, kind);
      this.#latest.set(key, { version, at: Date.now() });
    }
    const { newerVersion: previous, ...agent } = this.#get(id);
    const current = "version" in agent.status ? agent.status.version : undefined;
    const newer = version && current && compareVersions(version, current) > 0 ? version : undefined;
    if (newer !== previous) this.#set({ ...agent, ...(newer ? { newerVersion: newer } : {}) });
  }

  #taskEnded(terminalId: TerminalId, exitCode: number | null) {
    const agent = this.list().find((candidate) => candidate.task?.terminalId === terminalId);
    if (!agent?.task) return;
    clearInterval(this.#rechecks.get(agent.id));
    this.#rechecks.delete(agent.id);
    const state = exitCode === 0 ? "succeeded" : "failed";
    this.#options.log.info("agent task ended", {
      agent: agent.id,
      action: agent.task.action,
      exitCode,
    });
    this.#update(agent.id, { task: { ...agent.task, state } });
    void this.check(agent.id);
  }
}
