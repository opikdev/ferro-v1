import { homedir } from "node:os";
import { join } from "node:path";

import { app } from "electron";

/**
 * One state folder per install flavour, so a dev build never touches the real app's threads.
 * FERRO_HOME overrides it, which also isolates Electron's own data (tests, a second dev copy).
 */
export function resolveHome(): string {
  const override = process.env["FERRO_HOME"];
  if (override) return override;
  return join(homedir(), app.isPackaged ? ".ferro" : ".ferro-dev");
}

export const electronDataDir = (home: string) => join(home, "electron");
export const logsDir = (home: string) => join(home, "logs");
