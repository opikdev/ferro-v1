import type { DaemonEvent } from "@ferro/protocol/events";

import { createMockAgents, type MockAgentOptions } from "./mock-agents.ts";
import type { MockHandlers } from "./mock-handlers.ts";
import { createMockProjects, type MockProjectOptions } from "./mock-projects.ts";
import { createMockTerminals } from "./mock-terminals.ts";

export interface MockWorldOptions extends MockAgentOptions, MockProjectOptions {
  firstRunFinished?: boolean | undefined;
  /** How long between lines of a task's output. */
  lineMs?: number | undefined;
}

const DEFAULT_LINE_MS = 350;

/** An in-memory daemon state: agents and clones that play out in fake terminals, and projects. */
export function createMockWorld(
  options: MockWorldOptions,
  emit: (event: DaemonEvent) => void,
): MockHandlers {
  let firstRunFinished = options.firstRunFinished ?? false;
  const terminals = createMockTerminals(emit, options.lineMs ?? DEFAULT_LINE_MS);
  return {
    "daemon.health": () => {
      throw new Error("served by the mock daemon");
    },
    "setup.state": () => ({ firstRunFinished }),
    "setup.finish": () => {
      firstRunFinished = true;
      return { firstRunFinished };
    },
    ...createMockAgents(options, terminals, emit),
    ...terminals.handlers,
    ...createMockProjects(options, terminals, emit),
  };
}
