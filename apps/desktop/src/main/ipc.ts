import type { Logger } from "@ferro/daemon/log";
import {
  BrowserWindow,
  dialog,
  ipcMain,
  shell,
  type IpcMainInvokeEvent,
  type OpenDialogOptions,
} from "electron";

import { AbsolutePath, FolderPurpose } from "../shared/bridge.ts";
import { Channel } from "../shared/channels.ts";
import type { DaemonSupervisor } from "./daemon-supervisor.ts";
import { logsDir } from "./paths.ts";
import { isTrustedSender } from "./security.ts";

const PICK_BUTTON: Record<FolderPurpose, string> = {
  add: "Add Project",
  locate: "Choose",
  place: "Choose",
};

interface IpcOptions {
  supervisor: DaemonSupervisor;
  appOrigin: string;
  home: string;
  log: Logger;
}

export function registerIpc({ supervisor, appOrigin, home, log }: IpcOptions) {
  const guard =
    <T>(handler: (event: IpcMainInvokeEvent, ...args: unknown[]) => T) =>
    (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      if (!isTrustedSender(event.senderFrame?.url, appOrigin)) {
        log.warn("refused ipc from untrusted frame", { url: event.senderFrame?.url });
        throw new Error("untrusted sender");
      }
      return handler(event, ...args);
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
    Channel.appShowInFinder,
    guard((_event, path) => shell.showItemInFolder(AbsolutePath.parse(path))),
  );
  ipcMain.handle(
    Channel.filesPickFolder,
    guard(async (event, purpose) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      const options: OpenDialogOptions = {
        properties: ["openDirectory", "createDirectory"],
        buttonLabel: PICK_BUTTON[FolderPurpose.parse(purpose)],
      };
      const picked = window
        ? await dialog.showOpenDialog(window, options)
        : await dialog.showOpenDialog(options);
      return picked.canceled ? null : (picked.filePaths[0] ?? null);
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
