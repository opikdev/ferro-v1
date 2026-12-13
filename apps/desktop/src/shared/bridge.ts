import { z } from "zod";

export const DaemonConnection = z.discriminatedUnion("status", [
  z.object({ status: z.literal("starting") }),
  z.object({ status: z.literal("ready"), url: z.string(), token: z.string() }),
  z.object({ status: z.literal("restarting"), attempt: z.number().int().positive() }),
  z.object({ status: z.literal("failed"), reason: z.string() }),
]);
export type DaemonConnection = z.infer<typeof DaemonConnection>;

/** What the preload exposes on `window.ferro`; nothing else from Node or Electron leaks. */
export interface FerroBridge {
  daemon: {
    connection(): Promise<DaemonConnection>;
    onConnectionChange(listener: (connection: DaemonConnection) => void): () => void;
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
  "window:full-screen": boolean;
}

/** What main pushes on each event channel. */
export interface PushPayloads {
  "daemon:connection-changed": DaemonConnection;
  "window:full-screen-changed": boolean;
}
