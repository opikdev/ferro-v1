import type { Logger } from "@ferro/daemon/log";
import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from "electron";

import { Channel } from "../shared/channels.ts";
import type { DaemonSupervisor } from "./daemon-supervisor.ts";
import { isTrustedSender } from "./security.ts";

export function registerIpc(supervisor: DaemonSupervisor, appOrigin: string, log: Logger) {
  const guard =
    <T>(handler: (event: IpcMainInvokeEvent) => T) =>
    (event: IpcMainInvokeEvent) => {
      if (!isTrustedSender(event.senderFrame?.url, appOrigin)) {
        log.warn("refused ipc from untrusted frame", { url: event.senderFrame?.url });
        throw new Error("untrusted sender");
      }
      return handler(event);
    };

  ipcMain.handle(
    Channel.daemonConnection,
    guard(() => supervisor.connection),
  );
  ipcMain.handle(
    Channel.windowFullScreen,
    guard((event) => BrowserWindow.fromWebContents(event.sender)?.isFullScreen() ?? false),
  );

  supervisor.on("change", (connection) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(Channel.daemonConnectionChanged, connection);
    }
  });
}
