import { z } from "zod";

/** Why the daemon gave up; the renderer owns the words for each. */
export const DaemonFailure = z.enum(["locked", "keeps_stopping"]);
export type DaemonFailure = z.infer<typeof DaemonFailure>;

export const DaemonConnection = z.discriminatedUnion("status", [
  z.object({ status: z.literal("starting") }),
  z.object({ status: z.literal("ready"), url: z.string(), token: z.string() }),
  z.object({ status: z.literal("restarting"), attempt: z.number().int().positive() }),
  z.object({ status: z.literal("failed"), reason: DaemonFailure }),
]);
export type DaemonConnection = z.infer<typeof DaemonConnection>;

/** What the preload exposes on `window.ferro`; nothing else from Node or Electron leaks. */
export interface FerroBridge {
  daemon: {
    connection(): Promise<DaemonConnection>;
    onConnectionChange(listener: (connection: DaemonConnection) => void): () => void;
    /** Starts a daemon that gave up; does nothing while one is running. */
    restart(): Promise<void>;
  };
  app: {
    /** Opens the logs folder in Finder. */
    showLogs(): Promise<void>;
  };
  window: {
    /** Full screen hides the traffic lights, so the title bar reclaims their space. */
    isFullScreen(): Promise<boolean>;
    onFullScreenChange(listener: (fullScreen: boolean) => void): () => void;
  };
}

/** What each invoke channel answers with. */
export interface InvokeResults {
  "daemon:connection": DaemonConnection;
  "daemon:restart": undefined;
  "app:show-logs": undefined;
  "window:full-screen": boolean;
}

/** What main pushes on each event channel. */
export interface PushPayloads {
  "daemon:connection-changed": DaemonConnection;
  "window:full-screen-changed": boolean;
}
