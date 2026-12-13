import type { FerroBridge } from "../../shared/bridge.ts";

declare global {
  interface Window {
    /** Undefined outside Electron (Storybook, tests); the mock backend stands in there. */
    ferro?: FerroBridge;
  }
}

export const bridge = (): FerroBridge | undefined => window.ferro;
