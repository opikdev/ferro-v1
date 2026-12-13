import type { Agent, AgentId, AgentStatus } from "@ferro/protocol/agents";
import { useState, type ReactNode } from "react";

import { AgentRow } from "./agent-row.tsx";
import type { RowButton } from "./agent-view.ts";
import { useAgentActions } from "./use-agent-actions.ts";

interface AgentsCardProps {
  agents: readonly Agent[];
  /** Extra Details per agent, for Settings. */
  details?: (agent: Agent) => ReactNode;
  /** Setup's rows: what to do next, nothing more. */
  brief?: boolean;
}

const RANKS: Record<AgentStatus["status"], number> = {
  ready: 0,
  unknown: 0,
  signedOut: 1,
  tooOld: 1,
  broken: 1,
  checking: 1,
  notInstalled: 2,
};

/**
 * Setup puts agents that are ready first, then installed, then the rest. The order is settled
 * once, when the first checks are in, so rows never move under the pointer.
 */
function useSettledOrder(agents: readonly Agent[], settle: boolean): readonly Agent[] {
  const [order, setOrder] = useState<readonly AgentId[] | undefined>();
  const checked = agents.length > 0 && agents.every((agent) => agent.status.status !== "checking");
  if (settle && !order && checked) {
    setOrder(
      agents.toSorted((a, b) => RANKS[a.status.status] - RANKS[b.status.status]).map((a) => a.id),
    );
  }
  if (!order) return agents;
  return order.flatMap((id) => agents.find((agent) => agent.id === id) ?? []);
}

/** The three agents as flat cards; each runs its own install or sign-in in place. */
export function AgentsCard({ agents: given, details, brief = false }: AgentsCardProps) {
  const agents = useSettledOrder(given, brief);
  const actions = useAgentActions(agents);
  const press = (id: AgentId) => (button: RowButton) => {
    if (button.kind === "run") actions.run(id, button.action);
    else if (button.kind === "cancel") actions.cancel(id);
    else actions.check(id);
  };

  return (
    <>
      <div className="flex flex-col gap-cards">
        {agents.map((agent) => (
          <AgentRow
            key={agent.id}
            agent={agent}
            onButton={press(agent.id)}
            details={details?.(agent)}
            brief={brief}
          />
        ))}
      </div>
      {actions.failure && (
        <p role="alert" className="text-xs text-destructive">
          {actions.failure}
        </p>
      )}
    </>
  );
}
