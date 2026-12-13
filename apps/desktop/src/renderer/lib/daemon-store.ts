import type { Agent } from "@ferro/protocol/agents";
import type { Project } from "@ferro/protocol/projects";
import type { SetupState } from "@ferro/protocol/setup";

import type { DaemonClient } from "./daemon-client.ts";

/** What the window shows from the daemon; undefined until the first load answers. */
export interface DaemonState {
  setup?: SetupState;
  agents?: readonly Agent[];
  projects?: readonly Project[];
}

export interface DaemonStore {
  readonly state: DaemonState;
  subscribe(listener: () => void): () => void;
  /** Reloads everything; also runs by itself on connecting and after a missed-events resync. */
  reload(): Promise<void>;
  /** Records first run as finished without waiting for the daemon to say so. */
  setSetup(setup: SetupState): void;
  close(): void;
}

/** Keeps the daemon's setup, agents and projects in step with its events. */
export function createDaemonStore(client: DaemonClient): DaemonStore {
  let state: DaemonState = {};
  const listeners = new Set<() => void>();
  const set = (next: DaemonState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const reload = async () => {
    const [setup, agents, projects] = await Promise.all([
      client.request("setup.state", {}),
      client.request("agents.list", {}),
      client.request("projects.list", {}),
    ]);
    set({ setup, agents, projects });
  };
  const reloadQuietly = () => {
    reload().catch(() => {
      // The next connect or resync loads again.
    });
  };

  const stopEvents = client.onEvent(({ event }) => {
    if (event.type === "agents.changed" && state.agents) {
      set({
        ...state,
        agents: state.agents.map((agent) => (agent.id === event.agent.id ? event.agent : agent)),
      });
    } else if (event.type === "projects.changed") {
      set({ ...state, projects: event.projects });
    }
  });
  const stopResync = client.onResync(reloadQuietly);
  let wasConnected = false;
  const stopStatus = client.onStatus((status) => {
    const connected = status.state === "connected";
    if (connected && !wasConnected) reloadQuietly();
    wasConnected = connected;
  });
  if (client.status.state === "connected") {
    wasConnected = true;
    reloadQuietly();
  }

  return {
    get state() {
      return state;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reload,
    setSetup: (setup) => set({ ...state, setup }),
    close: () => {
      stopEvents();
      stopResync();
      stopStatus();
    },
  };
}
