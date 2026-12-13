import type { Health } from "@ferro/protocol/health";
import { METHODS } from "@ferro/protocol/methods";
import type { SetupState } from "@ferro/protocol/setup";

import type { AgentService } from "./agents/agents.ts";
import type { ProjectService } from "./projects/projects.ts";
import { Refused, route, type Router } from "./server/router.ts";
import type { Terminals } from "./terminals/terminals.ts";

export interface HandlerContext {
  health: () => Health;
  setup: { state: () => Promise<SetupState>; finish: () => Promise<SetupState> };
  agents: AgentService;
  projects: ProjectService;
  terminals: Terminals;
}

const done = { ok: true } as const;

export const createRouter = ({
  health,
  setup,
  agents,
  projects,
  terminals,
}: HandlerContext): Router => ({
  "daemon.health": route(METHODS["daemon.health"], () => health()),

  "setup.state": route(METHODS["setup.state"], () => setup.state()),
  "setup.finish": route(METHODS["setup.finish"], () => setup.finish()),

  "agents.list": route(METHODS["agents.list"], () => agents.list()),
  "agents.check": route(METHODS["agents.check"], async ({ agent }) => {
    await agents.check(agent);
    return done;
  }),
  "agents.run": route(METHODS["agents.run"], async ({ agent, action }) => ({
    terminalId: await agents.run(agent, action),
  })),
  "agents.setPath": route(METHODS["agents.setPath"], ({ agent, path }) =>
    agents.setPath(agent, path),
  ),

  "terminal.read": route(METHODS["terminal.read"], ({ terminalId }) => {
    const snapshot = terminals.read(terminalId);
    if (!snapshot) throw new Refused("not_found", "That terminal has closed.");
    return snapshot;
  }),
  "terminal.input": route(METHODS["terminal.input"], ({ terminalId, data }) => {
    terminals.input(terminalId, data);
    return done;
  }),
  "terminal.resize": route(METHODS["terminal.resize"], ({ terminalId, size }) => {
    terminals.resize(terminalId, size);
    return done;
  }),
  "terminal.stop": route(METHODS["terminal.stop"], ({ terminalId }) => {
    terminals.stop(terminalId);
    return done;
  }),

  "projects.list": route(METHODS["projects.list"], () => projects.list()),
  "projects.suggest": route(METHODS["projects.suggest"], () => projects.suggest()),
  "projects.inspect": route(METHODS["projects.inspect"], ({ path }) => projects.inspect(path)),
  "projects.add": route(METHODS["projects.add"], ({ path, fix }) => projects.add(path, fix)),
  "projects.location": route(METHODS["projects.location"], async () => ({
    parent: await projects.location(),
  })),
  "projects.clone": route(METHODS["projects.clone"], ({ source, parent }) =>
    projects.clone(source, parent),
  ),
  "projects.create": route(METHODS["projects.create"], ({ name, parent }) =>
    projects.create(name, parent),
  ),
  "projects.installGit": route(METHODS["projects.installGit"], async () => {
    await projects.installGit();
    return done;
  }),
  "projects.update": route(METHODS["projects.update"], ({ projectId, ...change }) =>
    projects.update(projectId, change),
  ),
  "projects.remove": route(METHODS["projects.remove"], async ({ projectId }) => {
    await projects.remove(projectId);
    return done;
  }),
  "projects.locate": route(METHODS["projects.locate"], ({ projectId, path }) =>
    projects.locate(projectId, path),
  ),
  "projects.config.read": route(METHODS["projects.config.read"], ({ projectId }) =>
    projects.readConfig(projectId),
  ),
  "projects.config.write": route(METHODS["projects.config.write"], (change) =>
    projects.writeConfig(change),
  ),
});
