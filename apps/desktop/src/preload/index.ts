import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from "electron";

import type { FerroBridge, InvokeResults, PushPayloads } from "../shared/bridge.ts";
import { Channel } from "../shared/channels.ts";

// Main builds every value sent here, so they are trusted as typed; checks run on the way in to
// main, never on the way out. Keeping zod out also keeps this per-window script small.
const subscribe = <C extends keyof PushPayloads>(
  channel: C,
  listener: (value: PushPayloads[C]) => void,
) => {
  const handler = (_event: IpcRendererEvent, value: PushPayloads[C]) => listener(value);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.off(channel, handler);
  };
};

const invoke = <C extends keyof InvokeResults>(
  channel: C,
  ...args: unknown[]
): Promise<InvokeResults[C]> => ipcRenderer.invoke(channel, ...args);

const bridge: FerroBridge = {
  daemon: {
    connection: () => invoke(Channel.daemonConnection),
    onConnectionChange: (listener) => subscribe(Channel.daemonConnectionChanged, listener),
    restart: () => invoke(Channel.daemonRestart),
  },
  app: {
    showLogs: () => invoke(Channel.appShowLogs),
    showInFinder: (path) => invoke(Channel.appShowInFinder, path),
    onOpenSettings: (listener) => subscribe(Channel.appOpenSettings, () => listener()),
  },
  files: {
    pickFolder: (purpose) => invoke(Channel.filesPickFolder, purpose),
    pathOf: (file) => webUtils.getPathForFile(file),
  },
  window: {
    isFullScreen: () => invoke(Channel.windowFullScreen),
    onFullScreenChange: (listener) => subscribe(Channel.windowFullScreenChanged, listener),
  },
};

contextBridge.exposeInMainWorld("ferro", bridge);
