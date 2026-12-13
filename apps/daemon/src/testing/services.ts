import { tmpdir } from "node:os";

import type { AgentId } from "@ferro/protocol/agents";
import type { DaemonEvent } from "@ferro/protocol/events";
import type { Health } from "@ferro/protocol/health";

import { extendPath } from "../env/environment.ts";
import type { Env } from "../env/login-shell.ts";
import { createLogger } from "../log.ts";
import { createServices, type Services } from "../services.ts";

export interface TestServiceOptions {
  health: () => Health;
  env?: Env;
  home?: string;
  publish?: (event: DaemonEvent) => void;
  security?: string;
  latestVersion?: (id: AgentId) => Promise<string | undefined>;
}

/** Real services on an in-memory database and a plain environment, so no test reads ~/.ferro. */
export function testServices(options: TestServiceOptions): Services {
  const home = options.home ?? tmpdir();
  const env = options.env ?? { PATH: "/usr/bin:/bin", HOME: home };
  return createServices({
    database: ":memory:",
    environment: Promise.resolve({ ...extendPath(env, home), env }),
    ferroHome: home,
    health: options.health,
    publish: options.publish ?? (() => {}),
    log: createLogger(() => {}),
    ...(options.security ? { security: options.security } : {}),
    latestVersion: options.latestVersion ?? (async () => undefined),
  });
}
