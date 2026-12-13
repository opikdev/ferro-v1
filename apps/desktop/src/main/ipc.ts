import type { Logger } from "@ferro/daemon/log";
import { BrowserWindow, ipcMain, shell, type IpcMainInvokeEvent } from "electron";

import { Channel } from "../shared/channels.ts";
import type { DaemonSupervisor } from "./daemon-supervisor.ts";
import { logsDir } from "./paths.ts";
import { isTrustedSender } from "./security.ts";

interface IpcOptions {
  supervisor: DaemonSupervisor;
  appOrigin: string;
  home: string;
  log: Logger;
}

export function registerIpc({ supervisor, appOrigin, home, log }: IpcOptions) {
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
    Channel.daemonRestart,
    guard(() => supervisor.restart()),
  );
  ipcMain.handle(
    Channel.appShowLogs,
    guard(async () => {
      const error = await shell.openPath(logsDir(home));
      if (error) log.warn("could not open the logs folder", { error });
    }),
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
