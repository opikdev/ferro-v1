import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { createFileSink } from "@ferro/daemon/file-sink";
import { createLogger, stderrSink } from "@ferro/daemon/log";
import { app, type BrowserWindow } from "electron";

import { DaemonSupervisor } from "./daemon-supervisor.ts";
import { registerIpc } from "./ipc.ts";
import { installMenu } from "./menu.ts";
import { electronDataDir, logsDir, resolveHome } from "./paths.ts";
import { registerAppScheme, serveRenderer } from "./protocol.ts";
import { devServerUrl, rendererEntry, rendererOrigin } from "./renderer-origin.ts";
import { hardenWebContents } from "./security.ts";
import { createMainWindow } from "./window.ts";

const DEV_APP_NAME = "Ferro Dev";

const home = resolveHome();
// Before anything reads it: the single-instance lock and Chromium's data live here.
app.setPath("userData", electronDataDir(home));
if (!app.isPackaged) app.setName(DEV_APP_NAME);
registerAppScheme();

if (app.requestSingleInstanceLock()) {
  run();
} else {
  app.quit();
}

function run() {
  mkdirSync(logsDir(home), { recursive: true, mode: 0o700 });
  const fileSink = createFileSink(join(logsDir(home), "main.log"));
  const log = createLogger(
    (line) => {
      stderrSink(line);
      fileSink(line);
    },
    { process: "main", pid: process.pid },
  );
  const origin = rendererOrigin(app.isPackaged);
  const supervisor = new DaemonSupervisor({
    daemonPath: join(import.meta.dirname, "daemon.mjs"),
    home,
    allowedOrigins: [origin],
    version: app.getVersion(),
    log,
    watch: !app.isPackaged,
  });

  let window: BrowserWindow | undefined;
  const openWindow = () => {
    window = createMainWindow({
      home,
      preloadPath: join(import.meta.dirname, "preload.cjs"),
      entryUrl: rendererEntry(app.isPackaged),
    });
    window.on("closed", () => {
      window = undefined;
    });
  };

  app.on("second-instance", () => {
    if (!window) {
      openWindow();
    } else {
      if (window.isMinimized()) window.restore();
      window.focus();
    }
  });
  // Closing the window keeps the app, and every agent in the daemon, running.
  app.on("window-all-closed", () => {});
  app.on("activate", () => {
    if (!window) openWindow();
  });

  let quitting = false;
  app.on("before-quit", (event) => {
    if (quitting) return;
    event.preventDefault();
    quitting = true;
    log.info("quitting");
    void supervisor.stop().finally(() => app.quit());
  });
  process.on("SIGTERM", () => app.quit());
  process.on("SIGINT", () => app.quit());

  void app.whenReady().then(() => {
    hardenWebContents(origin, log);
    if (!devServerUrl(app.isPackaged)) {
      serveRenderer(join(import.meta.dirname, "..", "dist", "renderer"));
    }
    installMenu();
    registerIpc({ supervisor, appOrigin: origin, home, log });
    supervisor.start();
    openWindow();
    log.info("ready", { home, version: app.getVersion(), packaged: app.isPackaged });
  });
}
