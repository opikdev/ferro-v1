import type { FerroBridge } from "../../shared/bridge.ts";

const applyFullScreen = (fullScreen: boolean) => {
  document.documentElement.toggleAttribute("data-full-screen", fullScreen);
};

/** Lets CSS drop the traffic lights' inset in full screen, where macOS hides them. */
export function trackFullScreen(window: FerroBridge["window"]) {
  void window.isFullScreen().then(applyFullScreen);
  window.onFullScreenChange(applyFullScreen);
}
