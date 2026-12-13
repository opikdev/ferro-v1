import { BrowserWindow, nativeTheme } from "electron";

import { Channel } from "../shared/channels.ts";
import { loadWindowState, trackWindowState } from "./window-state.ts";

const MIN_SIZE = { width: 720, height: 480 };
/** Lines the traffic lights up with the title bar row in the design. */
const TRAFFIC_LIGHTS = { x: 16, y: 16 };
/** Matches the theme's background, so the window never flashes the wrong colour on open. */
const BACKGROUND = { dark: "#0c0c0b", light: "#fbfbf9" };

interface WindowOptions {
  home: string;
  preloadPath: string;
  entryUrl: string;
}

export function createMainWindow({ home, preloadPath, entryUrl }: WindowOptions) {
  const state = loadWindowState(home);
  const window = new BrowserWindow({
    ...state,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: TRAFFIC_LIGHTS,
    backgroundColor: nativeTheme.shouldUseDarkColors ? BACKGROUND.dark : BACKGROUND.light,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
    },
  });
  if (state.maximized) window.maximize();
  trackWindowState(window, home);

  const notifyFullScreen = () =>
    window.webContents.send(Channel.windowFullScreenChanged, window.isFullScreen());
  window.on("enter-full-screen", notifyFullScreen);
  window.on("leave-full-screen", notifyFullScreen);

  window.once("ready-to-show", () => window.show());
  void window.loadURL(entryUrl);
  return window;
}
