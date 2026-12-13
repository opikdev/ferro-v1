import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { screen, type BrowserWindow, type Rectangle } from "electron";
import { z } from "zod";

const DEFAULT_SIZE = { width: 1280, height: 820 };
const SAVE_DEBOUNCE_MS = 400;

const WindowState = z.object({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  maximized: z.boolean(),
});
type WindowState = z.infer<typeof WindowState>;

const stateFile = (home: string) => join(home, "window-state.json");

/** A saved position on a display that is gone would open the window off screen. */
const isVisible = (bounds: Rectangle) =>
  screen.getAllDisplays().some(({ workArea }) => {
    const overlapX =
      Math.min(bounds.x + bounds.width, workArea.x + workArea.width) -
      Math.max(bounds.x, workArea.x);
    const overlapY =
      Math.min(bounds.y + bounds.height, workArea.y + workArea.height) -
      Math.max(bounds.y, workArea.y);
    return overlapX > 0 && overlapY > 0;
  });

export function loadWindowState(home: string): Partial<WindowState> & typeof DEFAULT_SIZE {
  try {
    const saved = WindowState.parse(JSON.parse(readFileSync(stateFile(home), "utf8")));
    return isVisible(saved) ? saved : { ...DEFAULT_SIZE, maximized: saved.maximized };
  } catch {
    return DEFAULT_SIZE;
  }
}

export function trackWindowState(window: BrowserWindow, home: string) {
  let timer: NodeJS.Timeout | undefined;
  const save = () => {
    const bounds = window.getNormalBounds();
    const state: WindowState = { ...bounds, maximized: window.isMaximized() };
    try {
      writeFileSync(stateFile(home), JSON.stringify(state), { mode: 0o600 });
    } catch {
      // Losing the window position is not worth failing for.
    }
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DEBOUNCE_MS);
  };
  window.on("resize", schedule);
  window.on("move", schedule);
  window.on("maximize", schedule);
  window.on("unmaximize", schedule);
  window.on("close", () => {
    clearTimeout(timer);
    save();
  });
}
