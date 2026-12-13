import type { DaemonEvent } from "@ferro/protocol/events";
import type { Health } from "@ferro/protocol/health";
import { SetupState } from "@ferro/protocol/setup";

import { AgentService, type AgentServiceOptions } from "./agents/agents.ts";
import type { Environment } from "./env/environment.ts";
import type { HandlerContext } from "./handlers.ts";
import type { Logger } from "./log.ts";
import { createGit } from "./projects/git.ts";
import { ProjectService } from "./projects/projects.ts";
import { ProjectStore } from "./projects/store.ts";
import { openDatabase, Settings } from "./state/database.ts";
import { Terminals } from "./terminals/terminals.ts";

const SETUP_KEY = "setup";

export interface ServiceOptions {
  /** A file path, or `:memory:` for tests. */
  database: string;
  environment: Promise<Environment>;
  ferroHome: string;
  health: () => Health;
  publish: (event: DaemonEvent) => void;
  log: Logger;
  /** macOS's Keychain tool; tests point it at a fake. */
  security?: string;
  latestVersion?: AgentServiceOptions["latestVersion"];
}

export interface Services extends HandlerContext {
  close(): Promise<void>;
}

/** Everything the daemon serves, wired to publish its changes as events. */
export function createServices(options: ServiceOptions): Services {
  const { environment, publish, log } = options;
  const db = openDatabase(options.database);
  const settings = new Settings(db);
  const terminals = new Terminals();
  const agents = new AgentService({
    environment,
    settings,
    terminals,
    log: log.child({ service: "agents" }),
    ...(options.security ? { security: options.security } : {}),
    ...(options.latestVersion ? { latestVersion: options.latestVersion } : {}),
  });
  const projects = new ProjectService({
    store: new ProjectStore(db),
    git: createGit(() => environment),
    terminals,
    environment,
    ferroHome: options.ferroHome,
    log: log.child({ service: "projects" }),
  });

  terminals.on("output", (terminalId, data) =>
    publish({ type: "terminal.output", terminalId, data }),
  );
  terminals.on("exit", (terminalId, exitCode) =>
    publish({ type: "terminal.exit", terminalId, exitCode }),
  );
  agents.on("changed", (agent) => publish({ type: "agents.changed", agent }));
  projects.on("changed", (list) => publish({ type: "projects.changed", projects: list }));

  const setupState = async (): Promise<SetupState> =>
    settings.get(SETUP_KEY, SetupState) ?? { firstRunFinished: false };

  return {
    health: options.health,
    setup: {
      state: setupState,
      finish: async () => {
        const state = { firstRunFinished: true };
        settings.set(SETUP_KEY, state);
        return state;
      },
    },
    agents,
    projects,
    terminals,
    close: async () => {
      agents.close();
      await terminals.close();
      db.close();
    },
  };
}
