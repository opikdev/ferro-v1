import type { FolderPurpose } from "../../shared/bridge.ts";
import { bridge } from "./bridge.ts";

/** Outside Electron there is no folder picker; these stand in, as the mock daemon does. */
const STAND_IN_FOLDERS = ["/Users/you/code/new-app", "/Users/you/code/api", "/Users/you/code/docs"];
let standIns = 0;

/** The macOS folder picker; null when the user cancels. */
export async function pickFolder(purpose: FolderPurpose): Promise<string | null> {
  const ferro = bridge();
  if (ferro) return ferro.files.pickFolder(purpose);
  const folder = STAND_IN_FOLDERS[standIns % STAND_IN_FOLDERS.length] ?? null;
  standIns += 1;
  return folder;
}

/** Where a dropped item lives on disk; undefined outside Electron. */
export const droppedPath = (file: File): string | undefined =>
  bridge()?.files.pathOf(file) || undefined;

export const showInFinder = (path: string) => void bridge()?.app.showInFinder(path);
