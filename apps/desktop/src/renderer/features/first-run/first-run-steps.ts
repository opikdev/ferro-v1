import type { Agent } from "@ferro/protocol/agents";

import { agentView } from "../agents/agent-view.ts";

export type FirstRunStep = "accounts" | "projects";

export const FIRST_RUN_STEPS: readonly { id: FirstRunStep; label: string }[] = [
  { id: "accounts", label: "AI accounts" },
  { id: "projects", label: "Projects" },
];

/** Every thread needs an agent, so one has to be usable before going on. */
export function canContinue(agents: readonly Agent[]): boolean {
  return agents.some((agent) => agentView(agent).usable);
}

/** Projects are optional, since a thread can run without one; Start names what it adds. */
export function startLabel(ticked: number): string {
  if (ticked === 0) return "Start";
  return `Add ${ticked} ${ticked === 1 ? "project" : "projects"} and start`;
}
