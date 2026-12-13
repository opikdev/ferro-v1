import type { DaemonMessage } from "@ferro/protocol/control";

/** Electron's utilityProcess port; typed here so the daemon needs no Electron types. */
interface ParentPort {
  on(event: "message", listener: (message: { data: unknown }) => void): void;
  postMessage(message: unknown): void;
}

export interface ParentChannel {
  onMessage(listener: (message: unknown) => void): void;
  /** Called when the parent goes away without a shutdown message. */
  onDisconnect(listener: () => void): void;
  send(message: DaemonMessage): void;
}

const isParentPort = (value: unknown): value is ParentPort =>
  typeof value === "object" &&
  value !== null &&
  "postMessage" in value &&
  typeof value.postMessage === "function";

/**
 * In the app the daemon runs in a utilityProcess (parentPort); in tests it is forked by Node (IPC).
 * Both speak the same control messages.
 */
export function connectParent(): ParentChannel | undefined {
  const parentPort: unknown = Reflect.get(process, "parentPort");
  if (isParentPort(parentPort)) {
    return {
      onMessage: (listener) => parentPort.on("message", ({ data }) => listener(data)),
      // Chromium kills a utility process when its parent dies, so there is nothing to watch.
      onDisconnect: () => {},
      send: (message) => parentPort.postMessage(message),
    };
  }
  if (process.send) {
    return {
      onMessage: (listener) => {
        process.on("message", listener);
      },
      onDisconnect: (listener) => {
        process.on("disconnect", listener);
      },
      send: (message) => {
        process.send?.(message);
      },
    };
  }
  return undefined;
}
