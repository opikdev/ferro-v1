/** IPC channel names; main and preload must agree on them. */
export const Channel = {
  daemonConnection: "daemon:connection",
  daemonConnectionChanged: "daemon:connection-changed",
  daemonRestart: "daemon:restart",
  appShowLogs: "app:show-logs",
  windowFullScreen: "window:full-screen",
  windowFullScreenChanged: "window:full-screen-changed",
} as const;
