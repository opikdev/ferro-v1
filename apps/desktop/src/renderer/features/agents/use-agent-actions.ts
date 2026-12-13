import type { Agent, AgentAction, AgentId } from "@ferro/protocol/agents";
import { useState } from "react";

import { useDaemon } from "../../app/daemon-context.tsx";

/** Runs an agent's install, sign-in or update; each shows in its own row as it goes. */
export function useAgentActions(agents: readonly Agent[]) {
  const client = useDaemon();
  const [failure, setFailure] = useState<string | undefined>();

  const run = async (agent: AgentId, action: AgentAction) => {
    setFailure(undefined);
    try {
      await client.request("agents.run", { agent, action });
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error));
    }
  };

  const check = (agent: AgentId) => {
    client.request("agents.check", { agent }).catch(() => {
      // The row keeps its last state; the next focus checks again.
    });
  };

  /** Calls off a sign-in waiting on the browser by stopping its terminal. */
  const cancel = (agent: AgentId) => {
    const terminalId = agents.find((each) => each.id === agent)?.task?.terminalId;
    if (!terminalId) return;
    client.request("terminal.stop", { terminalId }).catch(() => {
      // Already finished: the row follows the task's own end.
    });
  };

  return {
    /** Why the last run didn't start, such as a lost daemon connection. */
    failure,
    run: (agent: AgentId, action: AgentAction) => void run(agent, action),
    check,
    cancel,
  };
}
