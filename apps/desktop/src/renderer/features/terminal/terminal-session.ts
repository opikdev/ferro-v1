import type { TerminalId } from "@ferro/protocol/ids";

import type { DaemonClient } from "../../lib/daemon-client.ts";

export interface TerminalState {
  /** False until the daemon's snapshot arrives. */
  loaded: boolean;
  output: string;
  running: boolean;
  exitCode: number | null;
  /** The terminal is gone, such as after the daemon restarted. */
  lost: boolean;
}

export interface TerminalSession {
  readonly state: TerminalState;
  subscribe(listener: () => void): () => void;
  /** New output as it arrives, after what `state.output` already holds. */
  onChunk(listener: (data: string) => void): () => void;
  input(data: string): void;
  resize(cols: number, rows: number): void;
  stop(): void;
  close(): void;
}

/** Sends without waiting: input to a terminal that has closed has nowhere to go. */
const send = (promise: Promise<unknown>) => {
  promise.catch(() => {});
};

/**
 * A daemon terminal as the window sees it: the snapshot, then live output. Events that arrive
 * before the snapshot are already in it, since the daemon answers in order.
 */
export function openTerminalSession(client: DaemonClient, terminalId: TerminalId): TerminalSession {
  let state: TerminalState = {
    loaded: false,
    output: "",
    running: true,
    exitCode: null,
    lost: false,
  };
  const listeners = new Set<() => void>();
  const chunkListeners = new Set<(data: string) => void>();
  const set = (next: TerminalState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const stopEvents = client.onEvent(({ event }) => {
    if (!state.loaded || !("terminalId" in event) || event.terminalId !== terminalId) return;
    if (event.type === "terminal.output") {
      set({ ...state, output: state.output + event.data });
      chunkListeners.forEach((listener) => listener(event.data));
    } else if (event.type === "terminal.exit") {
      set({ ...state, running: false, exitCode: event.exitCode });
    }
  });

  client.request("terminal.read", { terminalId }).then(
    (snapshot) => {
      set({
        loaded: true,
        output: snapshot.output,
        running: snapshot.running,
        exitCode: snapshot.exitCode,
        lost: false,
      });
      chunkListeners.forEach((listener) => listener(snapshot.output));
    },
    () => set({ ...state, loaded: true, running: false, lost: true }),
  );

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
    onChunk: (listener) => {
      chunkListeners.add(listener);
      return () => {
        chunkListeners.delete(listener);
      };
    },
    input: (data) => send(client.request("terminal.input", { terminalId, data })),
    resize: (cols, rows) =>
      send(client.request("terminal.resize", { terminalId, size: { cols, rows } })),
    stop: () => send(client.request("terminal.stop", { terminalId })),
    close: stopEvents,
  };
}
